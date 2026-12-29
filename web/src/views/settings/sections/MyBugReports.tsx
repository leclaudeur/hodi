import { useTranslation } from 'react-i18next'
import type { MyBugReport } from '../../../api/support.ts'
import { numericDate } from '../../../lib/format.ts'
import Chip from '../../../ui/Chip.tsx'
import SettingRow from '../SettingRow.tsx'
import styles from '../Settings.module.css'

const TONES = { sent: undefined, read: 'accent', handled: 'success' } as const

// « Mes signalements »: what this account sent, and whether the admin read it or handled it.
const MyBugReports = ({ reports }: { reports: MyBugReport[] }) => {
  const { t } = useTranslation()
  if (reports.length === 0) return null
  return (
    <>
      <h2 className={styles.label}>{t('settings.report.mine')}</h2>
      <ul className={styles.card}>
        {reports.map(report => (
          <SettingRow
            key={report.id}
            as="li"
            label={report.message}
            hint={numericDate(new Date(report.createdAt).toISOString())}
          >
            <Chip tone={TONES[report.state]} size="row">
              {t(`settings.report.states.${report.state}`)}
            </Chip>
          </SettingRow>
        ))}
      </ul>
    </>
  )
}

export default MyBugReports
