import { Backpack, ToyBrick } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type ChildAccount, PROFILE_COLORS, type ProfileColor, createChild, uploadProfilePhoto } from '../../api.ts'
import { refreshProfiles } from '../../lib/profiles.ts'
import { RequestError } from '../../api/http.ts'
import Button from '../../ui/Button.tsx'
import Dialog from '../../ui/Dialog.tsx'
import DialogActions from '../../ui/DialogActions.tsx'
import FormStatus from '../../ui/FormStatus.tsx'
import NewPasswordFields from '../../ui/NewPasswordFields.tsx'
import RadioCards from '../../ui/RadioCards.tsx'
import { passwordStrength } from '../../lib/password-strength.ts'
import householdStyles from '../household/Household.module.css'
import ProfileForm, { type ProfileDraft } from './ProfileForm.tsx'

interface CreateChildProps {
  open: boolean
  // The colours its brothers and sisters have: a new one starts with another.
  taken: ProfileColor[]
  onClose: () => void
  onCreated: (child: ChildAccount) => void
}

// The account's type first, on its own: Ado, and Enfant shown but not ready while its interface is redone.
const KindStep = ({ onCancel, onNext }: { onCancel: () => void; onNext: () => void }) => {
  const { t } = useTranslation()
  const [kind, setKind] = useState<string | null>('teen')
  const cards = [
    {
      id: 'teen',
      label: t('profileForm.kinds.teen'),
      hint: t('profileForm.kindHints.teen'),
      icon: <Backpack size={18} />
    },
    {
      id: 'child',
      label: t('profileForm.kinds.child'),
      hint: t('profileForm.kindHints.child'),
      icon: <ToyBrick size={18} />,
      soon: t('children.create.soon')
    }
  ]
  return (
    <div className={householdStyles.form}>
      <RadioCards label={t('profileForm.type')} cards={cards} value={kind} onChange={setKind} />
      <DialogActions>
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button look="primary" disabled={kind === null} onClick={onNext}>
          {t('common.continue')}
        </Button>
      </DialogActions>
    </div>
  )
}

// Mon compte › Mes enfants › « Créer un compte »: its type, then who it is (photo, name, @identifier, colour), then
// the password its parent chooses. Its sources and hours are set on its card afterwards.
const CreateChildDialog = ({ open, taken, onClose, onCreated }: CreateChildProps) => {
  const { t } = useTranslation()
  const [typed, setTyped] = useState(false)
  const [draft, setDraft] = useState<ProfileDraft | null>(null)
  const close = () => {
    setTyped(false)
    setDraft(null)
    onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={draft ? t('children.create.passwordTitle', { name: draft.name }) : t('children.create.title')}
    >
      {open && !typed && <KindStep onCancel={close} onNext={() => setTyped(true)} />}
      {open && typed && !draft && (
        <ProfileForm
          defaultColor={PROFILE_COLORS.find(color => !taken.includes(color))}
          withHandle={{}}
          submitLabel={t('common.continue')}
          cancelLabel={t('common.back')}
          onCancel={() => setTyped(false)}
          onSave={async next => setDraft({ ...next, kind: 'teen' })}
        />
      )}
      {open && draft && (
        <PasswordStep
          draft={draft}
          onBack={() => setDraft(null)}
          onCreated={child => {
            setTyped(false)
            setDraft(null)
            onCreated(child)
          }}
        />
      )}
    </Dialog>
  )
}

interface PasswordStepProps {
  draft: ProfileDraft
  onBack: () => void
  onCreated: (child: ChildAccount) => void
}

const PasswordStep = ({ draft, onBack, onCreated }: PasswordStepProps) => {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (password !== again || passwordStrength(password).score === 0) return
    setBusy(true)
    setError(null)
    try {
      const child = await createChild({
        kind: draft.kind === 'child' ? 'child' : 'teen',
        name: draft.name,
        color: draft.color,
        avatar: draft.avatar,
        handle: draft.handle,
        password
      })
      if (draft.photo && child.kind !== 'child') await uploadProfilePhoto(child.profileId, draft.photo).catch(() => {})
      void refreshProfiles().catch(() => {})
      onCreated(child)
    } catch (failure) {
      const taken = failure instanceof RequestError && failure.code === 'handle_taken'
      setError(t(taken ? 'children.create.handleTaken' : 'children.create.failed'))
      setBusy(false)
    }
  }

  return (
    <form className={householdStyles.form} onSubmit={submit}>
      <NewPasswordFields password={password} confirm={again} onPassword={setPassword} onConfirm={setAgain} autoFocus />
      {error && <FormStatus tone="error">{error}</FormStatus>}
      <DialogActions>
        <Button onClick={onBack}>{t('common.back')}</Button>
        <Button
          type="submit"
          look="primary"
          busy={busy}
          // Off until the password is long enough, as the server would refuse it.
          disabled={passwordStrength(password).score === 0 || password !== again}
        >
          {t('children.create.button')}
        </Button>
      </DialogActions>
    </form>
  )
}

export default CreateChildDialog
