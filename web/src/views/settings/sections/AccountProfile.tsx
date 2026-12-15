import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type AccountView, changeHandle } from '../../../api.ts'
import { editProfile, isYoung, useProfiles } from '../../../lib/profiles.ts'
import { showSaved } from '../../../lib/toast.ts'
import Dialog from '../../../ui/Dialog.tsx'
import ProfileAvatar from '../../../ui/ProfileAvatar.tsx'
import ProfileForm from '../../profiles/ProfileForm.tsx'
import SettingRow from '../SettingRow.tsx'
import styles from '../Settings.module.css'
import PersonalRows from './PersonalRows.tsx'

interface AccountProfileProps {
  account: AccountView
  onAccount: (account: AccountView) => void
}

// Mon compte › Profil: who the account is, the same in every screen (its name, @identifier, photo and colour), and its
// language. One account reads in one household, as one profile: that profile is the account's face. A teen changes its
// photo and colour; its name and @identifier are its parents', shown greyed.
const AccountProfile = ({ account, onAccount }: AccountProfileProps) => {
  const { t } = useTranslation()
  const value = useProfiles()
  const [editing, setEditing] = useState(false)
  // The identifier's lock as the dialog opened: a new identifier saved locks it, said only once it opens again, not
  // while it closes.
  const [lockedUntil, setLockedUntil] = useState<number | null>(null)
  const own = value?.profiles.find(profile => profile.id === value.current)
  if (!own) return null
  const young = isYoung(own)
  return (
    <>
      <div className={styles.card}>
        <SettingRow
          lead={<ProfileAvatar profile={own} size={44} plain />}
          label={own.name}
          value={account.handle ? `@${account.handle}` : undefined}
          action={{
            label: t('settings.edit'),
            ariaLabel: t('settings.editName', { name: own.name }),
            icon: Pencil,
            onClick: () => {
              setLockedUntil(account.handleChangeableFrom)
              setEditing(true)
            }
          }}
        />
        <PersonalRows />
      </div>
      <Dialog open={editing} onClose={() => setEditing(false)} title={t('settings.editProfileTitle')}>
        {editing && (
          <ProfileForm
            profile={own}
            nameFixed={young}
            withHandle={{
              value: account.handle ?? undefined,
              lockedUntil: young ? null : lockedUntil,
              fixed: young
            }}
            onCancel={() => setEditing(false)}
            onSave={async ({ name, color, photo, handle, avatar }) => {
              if (young) {
                await editProfile(own.id, { color, avatar }, photo)
                setEditing(false)
                showSaved(t('settings.profileSaved'))
                return
              }
              if (handle && handle !== account.handle) {
                const changed = await changeHandle(handle)
                onAccount({ ...account, handle: changed.handle, handleChangeableFrom: changed.changeableFrom })
              }
              await editProfile(own.id, { name, color }, photo)
              setEditing(false)
              showSaved(t('settings.profileSaved'))
            }}
          />
        )}
      </Dialog>
    </>
  )
}

export default AccountProfile
