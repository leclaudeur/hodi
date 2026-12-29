import type { ReactNode } from 'react'
import cardStyles from '../../../ui/SourceCard.module.css'
import styles from './SourcesSection.module.css'

interface GridSectionProps {
  title: string
  count: number
  // Beside the title: « Tout retirer » while the little-read ones are filtered on.
  action?: ReactNode
  children: ReactNode
}

// A grid of source cards under its title and count.
export const GridSection = ({ title, count, action, children }: GridSectionProps) => (
  <section className={styles.gridSection}>
    <div className={styles.gridHead}>
      <h2 className={styles.gridTitle}>
        {title} <span className={styles.gridCount}>{count}</span>
      </h2>
      {action}
    </div>
    <ul className={cardStyles.grid}>{children}</ul>
  </section>
)
