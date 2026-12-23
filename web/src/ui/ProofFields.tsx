import { useTranslation } from 'react-i18next'
import PasswordField from './PasswordField.tsx'
import PinField from './PinField.tsx'
import styles from './ProofFields.module.css'

export type ProofError = 'wrongPassword' | 'wrongCode' | 'failed'

interface ProofFieldsProps {
  askPassword: boolean
  askCode: boolean
  error: ProofError | null
  password: string
  code: string
  onPassword: (password: string) => void
  onCode: (code: string) => void
  // The app's code takes the focus as it appears, once the password was right.
  focusCode?: boolean
}

// The password and the authenticator code an action asks for, as the account requires.
const ProofFields = (props: ProofFieldsProps) => {
  const { askPassword, askCode, error, password, code, onPassword, onCode, focusCode = !askPassword } = props
  const { t } = useTranslation()
  return (
    <div className={styles.fields}>
      {askPassword && (
        <label className={styles.field}>
          <span className={styles.label}>{t('confirm.proof.password')}</span>
          <PasswordField
            aria-label={t('confirm.proof.password')}
            autoComplete="current-password"
            autoFocus={!focusCode}
            required
            invalid={error === 'wrongPassword'}
            value={password}
            onChange={event => onPassword(event.target.value)}
          />
        </label>
      )}
      {askCode && (
        <PinField
          label={t('confirm.proof.code')}
          length={6}
          masked={false}
          align="start"
          autoFocus={focusCode}
          state={error === 'wrongCode' ? 'wrong' : 'idle'}
          value={code}
          onChange={onCode}
        />
      )}
    </div>
  )
}

export default ProofFields
