import { CirclePause, CirclePlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { type ServerAccount, suspendServerAccount } from '../../api.ts'
import { askToConfirm } from '../../lib/confirm.ts'
import RichText from '../../ui/RichText.tsx'
import SettingRow from '../settings/SettingRow.tsx'
import { load } from './server-people.ts'

// « Suspendre »: signed out everywhere and kept out, nothing erased; « Réactiver » gives it all back. Both with the
// admin's own password, as every change here.
const SuspendRow = ({ account }: { account: ServerAccount }) => {
  const { t } = useTranslation()
  const resuming = account.suspended
  const key = resuming ? 'confirmResume' : 'confirmSuspend'
  const confirm = () =>
    askToConfirm({
      title: t(`server.people.account.${key}.title`),
      message: <RichText i18nKey={`server.people.account.${key}.message`} values={{ email: account.email }} />,
      label: t(resuming ? 'server.people.account.resumeButton' : 'server.people.account.suspendButton'),
      proof: {},
      onConfirm: async proof => {
        await suspendServerAccount(account.id, !resuming, proof)
        void load()
      }
    })
  return (
    <SettingRow
      label={t(resuming ? 'server.people.account.suspended' : 'server.people.account.suspend')}
      hint={t(resuming ? 'server.people.account.suspendedHint' : 'server.people.account.suspendHint')}
      action={{
        label: t(resuming ? 'server.people.account.resumeButton' : 'server.people.account.suspendButton'),
        look: 'danger',
        icon: resuming ? CirclePlay : CirclePause,
        onClick: confirm
      }}
    />
  )
}

export default SuspendRow
