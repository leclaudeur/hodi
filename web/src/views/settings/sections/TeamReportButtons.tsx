import { Globe, Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { type BugDetails, githubIssueUrl, mailUrl } from '../../../lib/bug-report.ts'
import Button from '../../../ui/Button.tsx'
import { GithubIcon } from '../../../ui/github-icon.ts'
import Notice from '../../../ui/Notice.tsx'
import own from './ReportSection.module.css'

// The server's admin has no one above them on the server: their report goes to Hodi's team, by e-mail or as a public
// GitHub issue, both filled in from the message and the details.
const TeamReportButtons = ({ message, details }: { message: string | null; details: BugDetails | null }) => {
  const { t } = useTranslation()
  return (
    <div className={own.team}>
      <Notice icon={Globe} title={t('settings.report.publicTitle')}>
        {t('settings.report.publicNote')}
      </Notice>
      <div className={own.buttons}>
        <Button
          icon={Mail}
          disabled={message === null}
          href={message === null ? undefined : mailUrl(message, details)}
          external
        >
          {t('settings.report.mail')}
        </Button>
        <Button
          look="primary"
          icon={GithubIcon}
          disabled={message === null}
          href={message === null ? undefined : githubIssueUrl(message, details)}
          external
        >
          {t('settings.report.github')}
        </Button>
      </div>
    </div>
  )
}

export default TeamReportButtons
