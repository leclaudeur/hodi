import { Play, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { askToConfirm, ownProof } from '../../../lib/confirm.ts'
import { useCountdown, useLimits } from '../../../lib/limits.ts'
import { resetPreferences } from '../../../lib/preferences.ts'
import { isYoung, useProfiles } from '../../../lib/profiles.ts'
import { showDone } from '../../../lib/toast.ts'
import { startTour } from '../../../lib/tour.ts'
import Chip from '../../../ui/Chip.tsx'
import RichText from '../../../ui/RichText.tsx'
import SectionPage from '../SectionPage.tsx'
import RowsSkeleton from '../SettingsSkeleton.tsx'
import SettingRow from '../SettingRow.tsx'
import styles from '../Settings.module.css'
import ClearStatsRow from './ClearStatsRow.tsx'
import SharingRows from './SharingSection.tsx'
import { formatMinutes } from './young/format.ts'

// "00:34:52": the time left, every second.
const clock = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map(part => String(part).padStart(2, '0'))
    .join(':')

// This device's settings and this profile's stats, each put back to nothing after a confirm.
const ResetRows = ({ young }: { young: boolean }) => {
  const { t } = useTranslation()
  return (
    <>
      <h2 className={styles.label}>{t('settings.me.reset')}</h2>
      <div className={styles.card}>
        <SettingRow
          label={t('nav.settings')}
          hint={t('settings.me.resetSettingsHint')}
          action={{
            label: t('settings.me.resetAction'),
            look: 'danger',
            icon: RotateCcw,
            onClick: () =>
              askToConfirm({
                title: t('confirm.resetSettings.title'),
                message: <RichText i18nKey="confirm.resetSettings.message" />,
                label: t('confirm.resetSettings.button'),
                proof: ownProof(),
                onConfirm: async proof => {
                  await resetPreferences(proof)
                  showDone(t('settings.me.resetSettingsDone'))
                }
              })
          }}
        />
        {/* An adult clears them under its stats; a young profile, whose Mon compte has none, here. */}
        {young && <ClearStatsRow />}
      </div>
    </>
  )
}

// Réglages > Général: the guided tour, sharing and the reset. A young profile also finds its time of the day here; its name,
// photo and language are in its Mon compte › Profil, as an adult's.
const GeneralSection = ({ layout }: { layout: 'desktop' | 'phone' }) => {
  const { t } = useTranslation()
  const value = useProfiles({ fresh: true })
  const own = value?.profiles.find(profile => profile.id === value.current)
  const limits = useLimits()
  const left = useCountdown()
  const daily = limits?.limits.rules.dailyMinutes ?? null
  const title = t('settings.nav.general')
  // The time of the day is named only when it shows, under a daily limit.
  const youngIntro = daily === null ? 'limits.meIntroUntimed' : 'limits.meIntro'
  const intro = <RichText i18nKey={own && isYoung(own) ? youngIntro : 'settings.me.intro'} />

  if (!own)
    return (
      <SectionPage title={title} intro={intro} layout={layout}>
        <RowsSkeleton rows={1} lead="round" end="button" />
      </SectionPage>
    )

  return (
    <SectionPage title={title} intro={intro} layout={layout}>
      {/* A young profile's time of the day, counted down. */}
      {daily !== null && left !== null && (
        <>
          <h2 className={styles.label}>{t('limits.today')}</h2>
          <div className={styles.card}>
            <SettingRow label={t('limits.readingTime')} hint={t('limits.readingHint', { time: formatMinutes(daily) })}>
              <Chip tone="warning" size="row" label={t('limits.left', { time: clock(left) })}>
                {clock(left)}
              </Chip>
            </SettingRow>
          </div>
        </>
      )}

      {/* A child's tour will come with its own interface; a teen's shows how to ask for a source. */}
      {own.kind !== 'child' && (
        <>
          <h2 className={styles.label}>{t('settings.me.help')}</h2>
          <div className={styles.card}>
            <SettingRow
              label={t('settings.me.tour')}
              hint={own.kind === 'teen' ? t('settings.me.tourHintTeen') : t('settings.me.tourHint')}
              action={{ label: t('settings.me.replay'), icon: Play, onClick: startTour }}
            />
          </div>
        </>
      )}

      <SharingRows />

      <ResetRows young={isYoung(own)} />
    </SectionPage>
  )
}

export default GeneralSection
