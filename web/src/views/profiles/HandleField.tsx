import { AtSign } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CONFIG } from '../../lib/config.ts'
import { cleanHandle, handleBase } from '../../lib/handle.ts'
import { checkHandle } from '../../api.ts'
import { LOCALES } from '../../lib/format.ts'
import { getLanguage } from '../../lib/i18n.ts'
import StatusLine from '../../ui/StatusLine.tsx'
import styles from './ProfileForm.module.css'

// Typing stops this long before the server is asked.
const CHECK_DELAY_MS = CONFIG.app.handleCheckDelay

type HandleStatus = 'rules' | 'invalid' | 'checking' | 'free' | 'taken' | 'own'

interface Checked {
  handle: string
  free: boolean
  suggestion: string | null
}

// Whether the server has the identifier free, once typing stops. A failed check counts as free: the server checks again
// when the form is sent.
const useHandleCheck = (handle: string, enabled: boolean, code?: string) => {
  const [checked, setChecked] = useState<Checked | null>(null)
  const valid = enabled && cleanHandle(handle) === handle
  useEffect(() => {
    if (!valid) return
    let current = true
    const timer = setTimeout(() => {
      checkHandle(handle, code).then(
        ({ free, suggestion }) => current && setChecked({ handle, free, suggestion }),
        () => current && setChecked({ handle, free: true, suggestion: null })
      )
    }, CHECK_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [handle, valid, code])
  return checked?.handle === handle ? checked : null
}

interface HandleOptions {
  enabled: boolean
  // The account's own, which needs no check.
  current?: string
  // The one typed before, in the first-run screens.
  start?: string
  // Signed out, the invitation's code the account is made with.
  code?: string
}

// An account's identifier in its form: made from the name until it is typed, and then the free one like it when the
// name's is taken. ready: it can be sent.
export const useHandle = (name: string, { enabled, current, start, code }: HandleOptions) => {
  const [typed, setTyped] = useState<string | null>(current ?? start ?? null)
  const base = typed ?? (name.trim() ? handleBase(name) : '')
  const checked = useHandleCheck(base, enabled && base !== current, code)
  const suggested = typed === null && checked && !checked.free ? checked.suggestion : null
  const value = suggested ?? base
  const statusOf = (): HandleStatus => {
    if (value === current) return 'own'
    // A character it can never hold is red at once; one too few is not, since typing goes on.
    if (/[^a-z0-9._]/.test(value)) return 'invalid'
    if (cleanHandle(value) !== value) return 'rules'
    if (suggested) return 'free'
    if (!checked) return 'checking'
    return checked.free ? 'free' : 'taken'
  }
  const status = statusOf()
  const ready = !enabled || status === 'free' || status === 'own'
  return { value, status, ready, suggestion: checked?.suggestion ?? null, onHandle: setTyped }
}

export type Handle = ReturnType<typeof useHandle>

const dayOf = (at: number) =>
  new Intl.DateTimeFormat(LOCALES[getLanguage()], { day: 'numeric', month: 'long' }).format(at)

// The line under the field: free in green, taken in red with a free one, else what an identifier may hold (in red
// once it holds a character it cannot).
const HandleStatusLine = ({
  handle,
  lockedUntil,
  fixed,
  changing
}: {
  handle: Handle
  lockedUntil: number | null
  fixed: boolean
  changing: boolean
}) => {
  const { t } = useTranslation()
  const { value, status, suggestion } = handle
  if (fixed) return <StatusLine tone="info">{t('profileForm.byParents')}</StatusLine>
  if (lockedUntil !== null)
    return <StatusLine tone="info">{t('profileForm.handleLocked', { date: dayOf(lockedUntil) })}</StatusLine>
  if (status === 'own') return <StatusLine tone="info">{t('profileForm.handleEvery')}</StatusLine>
  // A change in Mon compte locks it for 30 days: said before saving, not after.
  if (status === 'free')
    return (
      <StatusLine tone="success">
        {t(changing ? 'profileForm.handleFreeOnce' : 'profileForm.handleFree', { handle: value })}
      </StatusLine>
    )
  if (status === 'taken')
    return <StatusLine tone="error">{t('profileForm.handleTaken', { handle: value, other: suggestion })}</StatusLine>
  return <StatusLine tone={status === 'invalid' ? 'error' : 'info'}>{t('profileForm.handleRules')}</StatusLine>
}

interface HandleFieldProps {
  handle: Handle
  // Changed less than 30 days ago: when it can change again.
  lockedUntil?: number | null
  // A teen's own: its parents choose it.
  fixed?: boolean
}

// « Identifiant »: unique on the server, for friends and mentions. Its "@" sits where the other fields have their icon.
const HandleField = ({ handle, lockedUntil, fixed = false }: HandleFieldProps) => {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {t('profileForm.handle')}
      </label>
      <span className={styles.handle} data-field>
        <AtSign size={16} aria-hidden="true" />
        <input
          id={id}
          type="text"
          value={handle.value}
          readOnly={lockedUntil != null}
          disabled={fixed}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={CONFIG.accounts.handleMaxLength}
          aria-invalid={handle.status === 'taken' || handle.status === 'invalid'}
          onChange={event => handle.onHandle(event.target.value.trim().replace(/^@/, '').toLowerCase())}
        />
      </span>
      <HandleStatusLine
        handle={handle}
        lockedUntil={lockedUntil ?? null}
        fixed={fixed}
        // Given by Mon compte only, where the account already has one.
        changing={lockedUntil !== undefined}
      />
    </div>
  )
}

export default HandleField
