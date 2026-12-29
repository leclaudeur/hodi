import type { TFunction } from 'i18next'
import { ArrowLeft, ArrowRight, Mail } from 'lucide-react'
import { type FormEvent, type ReactNode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { type CodeUse, SIGN_IN_CODE_CHARACTERS, SIGN_IN_CODE_LENGTH } from '../api.ts'
import AgeCheckbox from '../plugins/AgeCheckbox.tsx'
import Button from '../ui/Button.tsx'
import NewPasswordFields from '../ui/NewPasswordFields.tsx'
import PinField from '../ui/PinField.tsx'
import ProfileAvatar from '../ui/ProfileAvatar.tsx'
import RichText from '../ui/RichText.tsx'
import FormStatus from '../ui/FormStatus.tsx'
import StatusLine from '../ui/StatusLine.tsx'
import { rich } from '../ui/rich.tsx'
import TextField from '../ui/TextField.tsx'
import householdStyles from '../views/household/Household.module.css'
import { EMAIL_PATTERN } from '../lib/email.ts'
import { showAccent } from '../lib/theme.ts'
import ProfileForm from '../views/profiles/ProfileForm.tsx'
import { Actions, StepHeader } from './SetupParts.tsx'
import styles from './SetupPage.module.css'
import type { Join } from './use-join.ts'

type Profiled = Extract<CodeUse, { profile: unknown }>

const Next = ({ busy, disabled, children }: { busy: boolean; disabled?: boolean; children: ReactNode }) => (
  <Button type="submit" look="primary" busy={busy} disabled={disabled}>
    {children}
    {!busy && <ArrowRight size={16} aria-hidden="true" />}
  </Button>
)

const MemberRow = ({ use }: { use: Profiled }) => (
  <div className={styles.memberRow}>
    <ProfileAvatar profile={{ ...use.profile, photoVersion: null }} size={44} plain />
    <span className={styles.memberName}>{use.profile.name}</span>
  </div>
)

const ErrorLine = ({ error }: { error: string | null }) => error && <StatusLine tone="error">{rich(error)}</StatusLine>

// The whole step failed (a refusal, a throttle): a box above its button, not under one field.
const FormError = ({ error }: { error: string | null }) => error && <FormStatus tone="error">{rich(error)}</FormStatus>

const NewPassword = ({ join }: { join: Join }) => (
  <NewPasswordFields
    password={join.fields.password}
    confirm={join.fields.confirm}
    onPassword={join.fields.setPassword}
    onConfirm={join.fields.setConfirm}
    autoFocus={join.use?.kind === 'reset' || (join.use?.kind === 'invite' && join.use.emailLocked)}
  />
)

// The code an adult of the household gave.
export const CodeStep = ({ join, onBack }: { join: Join; onBack: () => void }) => {
  const { t } = useTranslation()
  const { code, busy } = join
  return (
    <form
      className={styles.form}
      onSubmit={event => {
        event.preventDefault()
        if (code.length === SIGN_IN_CODE_LENGTH) void join.check(code)
      }}
    >
      <StepHeader
        title={t('join.code.title')}
        intro={t('join.code.intro')}
        help={{
          id: 'join-code',
          title: t('join.code.helpTitle'),
          body: (
            <p>
              <RichText i18nKey="join.code.help" />
            </p>
          )
        }}
      />
      <div className={householdStyles.field}>
        <PinField
          label={t('join.code.label')}
          labelHidden
          length={SIGN_IN_CODE_LENGTH}
          characters={SIGN_IN_CODE_CHARACTERS}
          masked={false}
          align="start"
          autoFocus
          disabled={busy}
          state={join.codeWrong ? 'wrong' : 'idle'}
          value={code}
          onChange={typed => {
            join.setCode(typed)
            join.setCodeWrong(false)
            join.setError(null)
          }}
          onComplete={typed => void join.check(typed)}
        />
        <FormError error={join.error} />
      </div>
      <Actions onBack={onBack}>
        <Next busy={busy} disabled={code.length !== SIGN_IN_CODE_LENGTH}>
          {t('common.continue')}
        </Next>
      </Actions>
    </form>
  )
}

// The admin's code for an adult who forgot their password: "Nouveau mot de passe".
export const ResetStep = ({ join, use }: { join: Join; use: Profiled }) => {
  const { t } = useTranslation()
  const ready = join.fields.passwordReady
  return (
    <form
      className={styles.form}
      onSubmit={event => {
        event.preventDefault()
        if (ready) void join.reset()
      }}
    >
      <StepHeader
        title={t('join.reset.title')}
        intro={<RichText i18nKey="join.reset.intro" values={{ name: use.profile.name }} />}
      />
      <MemberRow use={use} />
      <NewPassword join={join} />
      <FormError error={join.error} />
      <Actions onBack={join.back}>
        <Next busy={join.busy} disabled={!ready}>
          {t('join.reset.button')}
        </Next>
      </Actions>
    </form>
  )
}

export type AccountUse = Extract<CodeUse, { kind: 'invite' | 'profile' }>

// As the first install: the account, the profile for an invitation, the AI, then the recap.
export const joinSteps = (use: AccountUse) => (use.kind === 'invite' ? 4 : 3)

// The new account's e-mail and password, with the age to confirm.
const AccountFields = ({ join }: { join: Join }) => {
  const { t } = useTranslation()
  const { fields } = join
  // The public site's invitation went to this address, which it checked: it is the account's.
  const locked = join.use?.kind === 'invite' && join.use.emailLocked
  return (
    <>
      <label className={householdStyles.field}>
        <span className={householdStyles.fieldLabel}>{t('setup.account.email')}</span>
        <TextField
          icon={Mail}
          type="email"
          autoComplete="username"
          aria-label={t('setup.account.email')}
          placeholder={t('setup.account.emailPlaceholder')}
          autoFocus={!locked}
          readOnly={locked}
          required
          value={fields.email}
          aria-invalid={fields.emailError !== null}
          onChange={event => {
            fields.setEmail(event.target.value)
            fields.setEmailError(null)
            join.setError(null)
          }}
          onBlur={() => {
            if (EMAIL_PATTERN.test(fields.email.trim())) void join.checkEmail()
          }}
        />
        <ErrorLine error={fields.emailError} />
      </label>
      <NewPassword join={join} />
      <AgeCheckbox checked={fields.age} onChange={fields.setAge} />
    </>
  )
}

const accountTexts = (use: AccountUse, t: TFunction) => {
  if (use.kind === 'profile') {
    return { title: t('join.profile.title'), intro: t('join.profile.intro') }
  }
  return {
    title: t('join.invite.title'),
    intro: use.invitedBy ? t('join.invite.intro', { name: use.invitedBy.name }) : t('join.invite.introNoName')
  }
}

// The person's new account. An invitation goes on to "Et toi, c'est qui ?", a profile's code to the AI.
export const AccountStep = ({ join, use }: { join: Join; use: AccountUse }) => {
  const { t } = useTranslation()
  const { accountReady } = join.fields
  const texts = accountTexts(use, t)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!accountReady) return
    void join.checkEmail(() => join.setStep(use.kind === 'invite' ? 'who' : 'ai'))
  }
  return (
    <form className={styles.form} onSubmit={submit}>
      <StepHeader
        step={1}
        total={joinSteps(use)}
        title={texts.title}
        intro={texts.intro}
        help={{ id: 'join-account', title: t('setup.account.helpTitle'), body: <p>{t('setup.account.help')}</p> }}
      />
      {use.kind === 'profile' && <MemberRow use={use} />}
      <AccountFields join={join} />
      <FormError error={join.error} />
      <Actions onBack={join.back}>
        <Next busy={join.busy} disabled={!accountReady || join.fields.emailError !== null || join.waiting}>
          {t('common.continue')}
        </Next>
      </Actions>
    </form>
  )
}

// An invitation's second step: the new adult's profile.
export const WhoStep = ({ join }: { join: Join }) => {
  const { t } = useTranslation()
  const { answers } = join
  // The colour being picked is the app's at once; leaving without saving it puts back the one saved, or none.
  const saved = answers.profile?.color ?? null
  useEffect(() => () => showAccent(saved), [saved])
  return (
    <div className={styles.form}>
      <StepHeader step={2} total={4} title={t('setup.profile.title')} intro={t('join.who.intro')} />
      <ProfileForm
        className={styles.profileForm}
        withHandle={{ code: join.code }}
        initial={answers.profile ?? undefined}
        submitLabel={
          <>
            {t('common.continue')}
            <ArrowRight size={16} aria-hidden="true" />
          </>
        }
        cancelLabel={
          <>
            <ArrowLeft size={16} aria-hidden="true" />
            {t('common.back')}
          </>
        }
        onCancel={() => join.setStep('account')}
        onSave={async draft => {
          // A photo left unchanged keeps the one already chosen.
          const photo = draft.photo === undefined ? (answers.profile?.photo ?? null) : draft.photo
          answers.setProfile({ ...draft, photo })
          join.setError(null)
          join.setStep('ai')
        }}
        onColor={showAccent}
      />
      <FormError error={join.error} />
    </div>
  )
}
