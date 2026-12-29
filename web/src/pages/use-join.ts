import type { TFunction } from 'i18next'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type CodeUse,
  RequestError,
  SIGN_IN_CODE_LENGTH,
  checkJoinEmail,
  checkSignInCode,
  joinWithCode,
  resetWithCode,
  uploadProfilePhoto
} from '../api.ts'
import { EMAIL_PATTERN } from '../lib/email.ts'
import { getLanguage } from '../lib/i18n.ts'
import { passwordStrength } from '../lib/password-strength.ts'
import { refusalText } from '../lib/sign-in-refusal.ts'
import { type JoinAnswers, useJoinAnswers } from './join-answers.ts'

// An invitation: account, who, AI, then the recap; a profile's code skips "who".
export type JoinStep = 'code' | 'account' | 'who' | 'ai' | 'done'

// What the server refused, in words.
const refusalOf = (failure: unknown, t: TFunction) => {
  if (!(failure instanceof RequestError)) return t('common.unreachable')
  if (failure.refusal) return refusalText(failure.refusal)
  if (failure.code === 'too_many_attempts' && failure.retryAfterSeconds) {
    return t('common.tooManyAttempts', { minutes: Math.ceil(failure.retryAfterSeconds / 60) })
  }
  if (failure.code === 'email_taken') return t('join.emailTaken')
  if (failure.code === 'handle_taken') return t('join.handleTaken')
  if (failure.code === 'blocked') return t('login.blocked')
  if (failure.code === 'invalid_code') return t('join.code.wrong')
  return t('join.failed')
}

// An address that cannot make an account: said under the e-mail field, on the account's screen.
const isEmailRefusal = (failure: unknown) =>
  failure instanceof RequestError && (failure.code === 'email_taken' || failure.code === 'blocked')

// A taken address is fixed on the account's screen, a taken identifier on "who"; the rest stays on the last step.
const stepToFix = (failure: unknown): JoinStep | null => {
  if (!(failure instanceof RequestError)) return null
  if (isEmailRefusal(failure)) return 'account'
  return failure.code === 'handle_taken' ? 'who' : null
}

// The fields the person fills in along the way.
const useJoinFields = (t: TFunction) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [age, setAge] = useState(false)
  // Why the address cannot make an account, under its field: the server's refusal, put in words as shown.
  const [emailRefusal, setEmailError] = useState<unknown>(null)
  const passwordReady = passwordStrength(password).score > 0 && password === confirm
  const accountReady = EMAIL_PATTERN.test(email.trim()) && passwordReady && age
  return {
    ...{ email, setEmail, password, setPassword, confirm, setConfirm, age, setAge, setEmailError },
    emailError: emailRefusal === null ? null : refusalOf(emailRefusal, t),
    ...{ passwordReady, accountReady }
  }
}

// The last steps' answers, as the server keeps them.
const settingsOf = ({ timeZone, country, provider, key }: JoinAnswers) => ({
  language: getLanguage(),
  timeZone,
  country: provider ? country : null,
  ai: provider ? { provider: provider.id, key: key.trim() } : null
})

type Send = (request: () => Promise<void>) => Promise<void>

// « Trop de tentatives »: the server refuses everything until the wait is over, so Continuer waits as long.
const useAttemptsWait = () => {
  const [waiting, setWaiting] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const refused = (failure: unknown) => {
    if (!(failure instanceof RequestError) || failure.code !== 'too_many_attempts') return
    if (timer.current) clearTimeout(timer.current)
    setWaiting(true)
    timer.current = setTimeout(() => setWaiting(false), (failure.retryAfterSeconds ?? 60) * 1000)
  }
  return { waiting, refused }
}

// The address as the account step is left, then on Continuer: a taken one is said there, not at the end. One found
// free is not asked again, so leaving the field then Continuer make one request.
const useEmailCheck = (code: string, typed: string, send: Send) => {
  const freeEmail = useRef<string | null>(null)
  return (then?: () => void) => {
    const email = typed.trim()
    if (freeEmail.current === email) {
      then?.()
      return Promise.resolve()
    }
    return send(async () => {
      await checkJoinEmail(code, email)
      freeEmail.current = email
      then?.()
    })
  }
}

// Sends one request: busy meanwhile, and its refusal in words, under the e-mail field when it is about the address.
const useSender = (fields: ReturnType<typeof useJoinFields>, t: TFunction) => {
  const [busy, setBusy] = useState(false)
  // The last refusal, put in words as shown: the language switched after it, the text follows.
  const [refusal, setError] = useState<unknown>(null)
  const attempts = useAttemptsWait()
  const send = async (request: () => Promise<void>, onRefused?: (failure: unknown) => void) => {
    setBusy(true)
    setError(null)
    try {
      await request()
    } catch (failure) {
      attempts.refused(failure)
      onRefused?.(failure)
      if (isEmailRefusal(failure)) fields.setEmailError(failure)
      else setError(failure)
      setBusy(false)
    }
  }
  const error = refusal === null ? null : refusalOf(refusal, t)
  return { send, busy, setBusy, error, setError, waiting: attempts.waiting }
}

// The steps of "J'ai un code" and what each one sends.
export const useJoin = (initialCode: string, onDone: (signedIn: boolean) => void) => {
  const { t } = useTranslation()
  const fields = useJoinFields(t)
  const [step, setStep] = useState<JoinStep>('code')
  const [code, setCode] = useState(initialCode)
  const [use, setUse] = useState<CodeUse | null>(null)
  const [codeWrong, setCodeWrong] = useState(false)
  const [checkedInitial, setCheckedInitial] = useState(false)
  const answers = useJoinAnswers(use)
  const { send, busy, setBusy, error, setError, waiting } = useSender(fields, t)

  // Busy only while it waits: the step stays.
  const checkEmail = useEmailCheck(code, fields.email, request =>
    send(async () => {
      await request()
      setBusy(false)
    })
  )

  const check = async (typed: string) => {
    await send(
      async () => {
        const found = await checkSignInCode(typed)
        // An invitation sent to an address starts the account step with it.
        if (found.kind === 'invite' && found.email) fields.setEmail(found.email)
        setUse(found)
        setStep('account')
        setBusy(false)
      },
      failure => setCodeWrong(failure instanceof RequestError && failure.code === 'invalid_code')
    )
  }

  // A code from a link is checked as the page opens, once.
  if (!checkedInitial && initialCode.length === SIGN_IN_CODE_LENGTH) {
    setCheckedInitial(true)
    void check(initialCode)
  }

  // An invitation code always makes a new account, with the profile it was invited for or the one drafted ("who"),
  // in the language shown on the last step.
  const join = () =>
    send(
      async () => {
        const { profile } = answers
        const joined = await joinWithCode({
          code,
          email: fields.email.trim(),
          password: fields.password,
          ageConfirmed: true,
          ...(profile ? { profile: { name: profile.name, color: profile.color, handle: profile.handle } } : {}),
          ...settingsOf(answers)
        })
        const { profileId, signIn } = joined
        // The photo once the profile is open; the account is made whatever happens to it.
        if (profile?.photo && signIn !== false) await uploadProfilePhoto(profileId, profile.photo).catch(() => {})
        onDone(signIn !== false)
      },
      failure => {
        const fix = stepToFix(failure)
        if (fix) setStep(fix)
      }
    )

  const reset = () =>
    send(async () => {
      const { signIn } = await resetWithCode(code, fields.password)
      onDone(signIn !== false)
    })

  const back = () => {
    setStep('code')
    setUse(null)
    setError(null)
  }

  return {
    ...{ fields, answers, step, setStep, code, setCode, use, busy, codeWrong, setCodeWrong, error, setError },
    ...{ check, checkEmail, join, reset, back },
    waiting
  }
}

export type Join = ReturnType<typeof useJoin>
