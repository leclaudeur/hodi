import { Check, Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type BugReportView, getServerBugReports, markBugReport } from '../../../api/support.ts'
import { githubIssueUrl, mailUrl, SUPPORT_EMAIL } from '../../../lib/bug-report.ts'
import { showError, showSaved } from '../../../lib/toast.ts'
import Button from '../../../ui/Button.tsx'
import SettingRow from '../../settings/SettingRow.tsx'
import settingsStyles from '../../settings/Settings.module.css'
import BugDetailsCard from '../../settings/sections/BugDetailsCard.tsx'
import { GithubIcon } from '../../../ui/github-icon.ts'
import styles from './Inbox.module.css'
import { inboxChanged } from './use-inbox.ts'

// A problem someone reported: the message and the details as they sent them, then, if it is Hodi's and not this
// server's, the ways to pass it on to Hodi's team, both filled in, and Traité.
const BugReportPanel = ({ id }: { id: number }) => {
  const { t } = useTranslation()
  const [report, setReport] = useState<BugReportView | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void getServerBugReports().then(({ reports }) => setReport(reports.find(entry => entry.id === id) ?? null))
    // Its sender sees « Lu » once it is on screen; a failure only leaves it at « Envoyé ».
    markBugReport(id, 'read').catch(() => undefined)
  }, [id])
  if (!report) return null
  const handle = () => {
    setBusy(true)
    markBugReport(id, 'handled')
      .then(() => {
        showSaved(t('server.inbox.bug.handled'))
        inboxChanged()
      })
      .catch(() => showError(t('server.inbox.bug.failed')))
      .finally(() => setBusy(false))
  }
  return (
    <>
      <h2 className={settingsStyles.label}>{t('server.inbox.bug.message')}</h2>
      <p className={styles.quote}>{report.message}</p>
      {report.details && (
        <>
          <h2 className={settingsStyles.label}>{t('server.inbox.bug.details')}</h2>
          <div className={settingsStyles.card}>
            <BugDetailsCard details={report.details} />
          </div>
        </>
      )}
      <h2 className={settingsStyles.label}>{t('server.inbox.bug.forward')}</h2>
      <div className={settingsStyles.card}>
        <SettingRow
          label={t('server.inbox.bug.github')}
          hint={t('server.inbox.bug.githubHint')}
          action={{
            label: t('server.inbox.bug.githubButton'),
            icon: GithubIcon,
            href: githubIssueUrl(report.message, report.details),
            external: true
          }}
        />
        <SettingRow
          label={t('server.inbox.bug.mail')}
          hint={t('server.inbox.bug.mailHint', { email: SUPPORT_EMAIL })}
          action={{
            label: t('server.inbox.bug.mailButton'),
            icon: Mail,
            href: mailUrl(report.message, report.details),
            external: true
          }}
        />
      </div>
      <div className={styles.decision}>
        <span />
        <Button look="primary" icon={Check} busy={busy} onClick={handle}>
          {t('server.inbox.bug.done')}
        </Button>
      </div>
    </>
  )
}

export default BugReportPanel
