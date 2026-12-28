import { useTranslation } from 'react-i18next'
import styles from './SourceCard.module.css'

// « Nouveau », at the top of a source's card for its first days in the catalogue: a topic's capsule in its own colours.
const NewFlag = ({ shown }: { shown: boolean }) => {
  const { t } = useTranslation()
  if (!shown) return null
  return (
    <span className={styles.topic} data-new="">
      {t('catalogue.new.badge')}
    </span>
  )
}

export default NewFlag
