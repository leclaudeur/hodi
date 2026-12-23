import { useEffect, useRef } from 'react'
import styles from './PinField.module.css'

export type PinState = 'idle' | 'wrong' | 'right'

interface PinFieldProps {
  label: string
  // Read aloud but not shown, when the screen's own title already says what to type.
  labelHidden?: boolean
  value: string
  onChange: (value: string) => void
  // The full code typed: the screen checks it at once, no button to press.
  onComplete?: (value: string) => void
  // wrong: the boxes turn red (and shake); right: green, just before the profile opens.
  state?: PinState
  disabled?: boolean
  // start: on the left, as the other fields of a settings form; centred on its own screen ("Qui lit ?").
  align?: 'center' | 'start'
  autoFocus?: boolean
  // The number of characters: 8 for the setup code and the codes of « J'ai un code », 6 for an authenticator app's.
  length: number
  // The digits drawn as dots; a code copied from a log is easier to check when it shows.
  masked?: boolean
  // The characters it takes, digits by default; the setup code and a code of « J'ai un code » also have capital
  // letters, typed in any case.
  characters?: RegExp
}

interface GroupProps {
  from: number
  to: number
  value: string
  length: number
  masked: boolean
}

// Half of the boxes: a code reads in two groups, three digits or four characters each.
const Group = ({ from, to, value, length, masked }: GroupProps) => (
  <span className={styles.group}>
    {Array.from({ length: to - from }, (_, offset) => {
      const index = from + offset
      return (
        <span
          key={index}
          className={`${styles.box} ${index < value.length ? styles.filled : ''} ${
            index === Math.min(value.length, length - 1) ? styles.next : ''
          }`}
          aria-hidden="true"
        >
          {masked ? null : value[index]}
        </span>
      )
    })}
  </span>
)

// One box per digit, as an activation code. One real input lies over them: the phone's number pad
// and paste work as on any field; the boxes only draw what it holds. Password managers are kept out: a code is not a
// site's password, and their pop-ups cover the boxes. The input is a plain, invisible text field for that (a
// password one draws them in whatever its autocomplete says), with each manager's own "ignore me" attribute.
const PinField = ({
  label,
  labelHidden = false,
  value,
  onChange,
  onComplete,
  state = 'idle',
  disabled = false,
  align = 'center',
  autoFocus,
  length,
  masked = true,
  characters
}: PinFieldProps) => {
  const input = useRef<HTMLInputElement>(null)
  // Back from a check (disabled meanwhile, which takes the focus away): ready to type again.
  useEffect(() => {
    if (!disabled && autoFocus) input.current?.focus()
  }, [disabled, autoFocus])
  const half = Math.ceil(length / 2)

  return (
    <label
      className={`${styles.field} ${styles[state]} ${align === 'start' ? styles.start : ''} ${masked ? '' : styles.shown}`}
    >
      <span className={labelHidden ? 'visually-hidden' : styles.label}>{label}</span>
      <span className={styles.boxes}>
        <input
          ref={input}
          className={styles.input}
          type="text"
          inputMode={characters ? 'text' : 'numeric'}
          pattern={characters ? undefined : '[0-9]*'}
          autoCapitalize={characters ? 'characters' : 'off'}
          maxLength={characters ? undefined : length}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-1p-ignore=""
          data-lpignore="true"
          data-bwignore=""
          data-form-type="other"
          autoFocus={autoFocus}
          disabled={disabled}
          aria-invalid={state === 'wrong' || undefined}
          value={value}
          onChange={event => {
            const typed = event.target.value
            const next = (
              characters ? (typed.toUpperCase().match(characters) ?? []).join('') : typed.replace(/\D/g, '')
            ).slice(0, length)
            onChange(next)
            if (next.length === length) onComplete?.(next)
          }}
          // The caret stays at the end: a digit is changed by erasing back to it.
          onSelect={event => {
            const end = event.currentTarget.value.length
            event.currentTarget.setSelectionRange(end, end)
          }}
        />
        <Group from={0} to={half} value={value} length={length} masked={masked} />
        <span className={styles.dash} aria-hidden="true" />
        <Group from={half} to={length} value={value} length={length} masked={masked} />
      </span>
    </label>
  )
}

export default PinField
