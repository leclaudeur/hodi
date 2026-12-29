import type { ReactNode } from 'react'
import styles from './Count.module.css'

export type CountTone = 'accent' | 'neutral' | 'info'

interface CountProps {
  children: ReactNode
  // accent: something waits (requests, unread); neutral: a plain quantity; info: what the household shared.
  tone?: CountTone
  className?: string
  'aria-label'?: string
}

// A menu item's count, in every menu of the app alike.
const Count = ({ children, tone = 'accent', className, ...props }: CountProps) => (
  <span
    className={[styles.count, tone === 'neutral' ? '' : styles[tone], className ?? ''].filter(Boolean).join(' ')}
    {...props}
  >
    {children}
  </span>
)

export default Count
