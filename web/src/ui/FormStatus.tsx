import type { ReactNode } from 'react'
import { AlertCircle, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import styles from './FormStatus.module.css'

export type FormStatusTone = 'info' | 'success' | 'warning' | 'error'

interface FormStatusProps {
  tone: FormStatusTone
  children: ReactNode
  className?: string
}

const ICONS = { info: Info, success: CircleCheck, warning: TriangleAlert, error: AlertCircle }

// A box for what happened to the whole form, shown above its button; a field's own message stays under the field.
const FormStatus = ({ tone, children, className = '' }: FormStatusProps) => {
  const Icon = ICONS[tone]
  return (
    <div className={`${styles.status} ${styles[tone]} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className={styles.mark}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className={styles.text}>{children}</span>
    </div>
  )
}

export default FormStatus
