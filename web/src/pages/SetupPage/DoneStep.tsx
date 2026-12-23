import { ArrowRight, Clock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AiProviderInfo } from '../../api.ts'
import { LANGUAGES, LANGUAGE_NAMES, setChosenLanguage, useLanguage } from '../../lib/i18n.ts'
import { timeZoneLabel, timeZoneOffset } from '../../lib/regions.ts'
import Button from '../../ui/Button.tsx'
import Segmented from '../../ui/Segmented.tsx'
import FormStatus from '../../ui/FormStatus.tsx'
import { TimeZonePicker } from '../../views/household/RegionPickers.tsx'
import SettingRow from '../../views/settings/SettingRow.tsx'
import settingsStyles from '../../views/settings/Settings.module.css'
import { Actions, StepHeader } from '../SetupParts.tsx'
import styles from '../SetupPage.module.css'

interface DoneStepProps {
  step: number
  total: number
  timeZone: string
  onTimeZone: (timeZone: string) => void
  // The account's line: its e-mail, and for the first install that it runs the server.
  account: string
  profile: string
  provider: AiProviderInfo | null
  busy: boolean
  error: string | null
  onFinish: () => void
  onBack: () => void
}

// The recap, with the language and the time zone, before the profile reaches the server: the first install's last
// step, and the one of "J'ai un code".
const DoneStep = (props: DoneStepProps) => {
  const { t } = useTranslation()
  const [picking, setPicking] = useState(false)
  // The one shown in the header from the start: the server and the admin's own interface keep it.
  const language = useLanguage()
  const { provider } = props
  return (
    <div className={styles.form}>
      <StepHeader step={props.step} total={props.total} title={t('setup.done.title')} intro={t('setup.done.intro')} />
      <div className={settingsStyles.card}>
        <SettingRow
          label={t('language.label')}
          choice={
            <Segmented
              label={t('language.label')}
              value={language}
              onChange={setChosenLanguage}
              options={LANGUAGES.map(option => ({
                value: option,
                title: LANGUAGE_NAMES[option],
                label: LANGUAGE_NAMES[option]
              }))}
            />
          }
        />
        <SettingRow
          label={t('regions.timeZone')}
          value={`${timeZoneLabel(props.timeZone)} · ${timeZoneOffset(props.timeZone)}`}
          action={{ label: t('common.change'), icon: Clock, onClick: () => setPicking(true) }}
        />
        {/* What was chosen, each a value like the time zone's, not a grey hint. */}
        <SettingRow label={t('setup.done.account')} value={props.account} />
        <SettingRow label={t('setup.done.household')} value={props.profile} />
        <SettingRow
          label={t('setup.done.ai')}
          value={provider ? t('setup.done.keyChecked', { provider: provider.name }) : t('setup.ai.none')}
        />
      </div>
      {props.error && <FormStatus tone="error">{props.error}</FormStatus>}
      <Actions onBack={props.onBack}>
        <Button look="primary" busy={props.busy} onClick={props.onFinish}>
          {t('setup.done.enter')}
          {!props.busy && <ArrowRight size={16} aria-hidden="true" />}
        </Button>
      </Actions>
      <TimeZonePicker
        open={picking}
        value={props.timeZone}
        onPick={props.onTimeZone}
        onClose={() => setPicking(false)}
      />
    </div>
  )
}

export default DoneStep
