import { Code, Heart, Keyboard } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SOURCE_URL, SUPPORT_URL } from '../../../api.ts'
import ShortcutsHelp from '../../../app/ShortcutsHelp.tsx'
import Chip from '../../../ui/Chip.tsx'
import SectionPage from '../SectionPage.tsx'
import SettingRow from '../SettingRow.tsx'
import styles from '../Settings.module.css'

// Who made Hodi and with what: the images, icons and fonts are credited with their licence.
const PEOPLE = ['antho', 'claude', 'gptImage', 'lucide', 'fonts'] as const

// Réglages › À propos: the version, the code (the AGPL's promise: whoever uses Hodi can read it), the credits.
const AboutSection = ({ layout }: { layout: 'desktop' | 'phone' }) => {
  const { t } = useTranslation()
  const [shortcuts, setShortcuts] = useState(false)

  return (
    <SectionPage title={t('settings.titles.about')} intro={t('settings.about.intro')} layout={layout}>
      <h2 className={styles.label}>{t('settings.about.app')}</h2>
      <div className={styles.card}>
        {/* The number at the row's end, where every other row keeps what it shows. */}
        <SettingRow label={t('settings.about.version')} hint={t('settings.about.versionHint')}>
          <Chip tone="success" size="row">
            {__APP_VERSION__}
          </Chip>
        </SettingRow>
        <SettingRow
          label={t('settings.about.licence')}
          hint={t('settings.about.licenceHint')}
          action={{ label: t('settings.about.source'), icon: Code, href: SOURCE_URL, external: true }}
        />
        <SettingRow
          label={t('settings.about.support')}
          hint={t('settings.about.supportHint')}
          action={{ label: t('settings.about.supportButton'), icon: Heart, href: SUPPORT_URL, external: true }}
        />
        {/* Keyboard shortcuts mean nothing on a phone. */}
        {layout === 'desktop' && (
          <SettingRow
            label={t('settings.nav.shortcuts')}
            hint={t('settings.hints.shortcuts')}
            action={{ label: t('settings.about.shortcutsButton'), icon: Keyboard, onClick: () => setShortcuts(true) }}
          />
        )}
      </div>

      <h2 className={styles.label}>{t('settings.about.credits')}</h2>
      <div className={styles.card}>
        {PEOPLE.map(id => (
          <SettingRow
            key={id}
            label={t(`settings.about.people.${id}.name`)}
            hint={t(`settings.about.people.${id}.role`)}
          />
        ))}
      </div>
      {shortcuts && <ShortcutsHelp onClose={() => setShortcuts(false)} />}
    </SectionPage>
  )
}

export default AboutSection
