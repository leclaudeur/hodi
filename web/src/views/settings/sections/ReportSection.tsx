import { Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RequestError } from '../../../api/http.ts'
import { type MyBugReport, getBugReports, sendBugReport } from '../../../api/support.ts'
import { bugDetails } from '../../../lib/bug-report.ts'
import { CONFIG } from '../../../lib/config.ts'
import { showError, showSaved } from '../../../lib/toast.ts'
import Button from '../../../ui/Button.tsx'
import RichText from '../../../ui/RichText.tsx'
import Toggle from '../../../ui/Toggle.tsx'
import SectionPage from '../SectionPage.tsx'
import SettingRow from '../SettingRow.tsx'
import styles from '../Settings.module.css'
import BugDetailsCard from './BugDetailsCard.tsx'
import MyBugReports from './MyBugReports.tsx'
import own from './ReportSection.module.css'
import TeamReportButtons from './TeamReportButtons.tsx'

const MAX_LENGTH = CONFIG.bugReports.messageMaxLength

// Réglages › Signaler un problème: a message and, if the person joins them, the technical details, shown in full.
// It goes to the server's admin; the admin's own goes to Hodi's team, on GitHub or by e-mail.
const ReportSection = ({ layout }: { layout: 'desktop' | 'phone' }) => {
  const { t } = useTranslation()
  const [message, setMessage] = useState('')
  const [joined, setJoined] = useState(true)
  const [sending, setSending] = useState(false)
  const [data, setData] = useState<{ admin: string | null; reports: MyBugReport[] } | null>(null)
  useEffect(() => void getBugReports().then(setData), [])
  const details = bugDetails()
  const attached = joined ? details : null
  const admin = data?.admin ?? null
  const text = message.trim()
  const ready = text.length > 0 && text.length <= MAX_LENGTH
  const send = () => {
    setSending(true)
    sendBugReport(text, attached)
      .then(() => {
        showSaved(t('settings.report.sent', { admin }))
        setMessage('')
        return getBugReports().then(setData)
      })
      .catch((error: unknown) =>
        showError(
          t(
            error instanceof RequestError && error.status === 429 ? 'settings.report.tooMany' : 'settings.report.failed'
          )
        )
      )
      .finally(() => setSending(false))
  }
  const intro = admin ? (
    <RichText i18nKey="settings.report.intro" values={{ admin }} />
  ) : (
    t('settings.report.introAdmin')
  )
  return (
    <SectionPage title={t('settings.titles.report')} intro={data && intro} layout={layout}>
      <h2 className={styles.label}>{t('settings.report.message')}</h2>
      <textarea
        className={own.message}
        value={message}
        rows={5}
        maxLength={MAX_LENGTH}
        placeholder={t('settings.report.placeholder')}
        aria-label={t('settings.report.message')}
        onChange={event => setMessage(event.target.value)}
      />

      <h2 className={styles.label}>{t('settings.report.detailsLabel')}</h2>
      <div className={styles.card}>
        <SettingRow label={t('settings.report.join')} hint={t('settings.report.joinHint')}>
          <Toggle label={t('settings.report.join')} checked={joined} onChange={setJoined} />
        </SettingRow>
        {joined && <BugDetailsCard details={details} />}
      </div>

      {data && admin === null && <TeamReportButtons message={ready ? text : null} details={attached} />}
      {admin !== null && (
        <Button look="primary" icon={Send} wide disabled={!ready} busy={sending} onClick={send}>
          {t('settings.report.send')}
        </Button>
      )}

      {data && <MyBugReports reports={data.reports} />}
    </SectionPage>
  )
}

export default ReportSection
