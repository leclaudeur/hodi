import { useTranslation } from 'react-i18next'
import type { BugDetails } from '../../../lib/bug-report.ts'
import SettingRow from '../SettingRow.tsx'

// Every technical detail a report carries, shown in full before it leaves, and to whoever reads it.
const BugDetailsCard = ({ details }: { details: BugDetails }) => {
  const { t } = useTranslation()
  return (
    <>
      <SettingRow label={t('settings.report.details.version')} value={details.version} />
      <SettingRow label={t('settings.report.details.browser')} value={details.browser} />
      <SettingRow label={t('settings.report.details.screen')} value={`${details.screen} · ${details.language}`} />
      <SettingRow
        label={t('settings.report.details.errors')}
        value={details.errors.length === 0 ? t('settings.report.details.noErrors') : details.errors.join(' · ')}
      />
    </>
  )
}

export default BugDetailsCard
