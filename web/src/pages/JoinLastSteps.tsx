import { checkJoinKey } from '../api.ts'
import AiStep from './SetupPage/AiStep.tsx'
import DoneStep from './SetupPage/DoneStep.tsx'
import { type AccountUse, joinSteps } from './JoinSteps.tsx'
import type { Join } from './use-join.ts'

// The account's own AI, as at the first install: a key checked with the code, at no cost.
export const JoinAiStep = ({ join, use }: { join: Join; use: AccountUse }) => {
  const { answers } = join
  const total = joinSteps(use)
  return (
    <AiStep
      step={total - 1}
      total={total}
      providers={answers.providers}
      ai={answers.ai}
      onAi={answers.setAi}
      provider={answers.provider}
      aiKey={answers.key}
      onAiKey={answers.setKey}
      keyCheck={answers.keyCheck}
      onKeyCheck={answers.setKeyCheck}
      checkKey={(provider, key) => checkJoinKey(join.code, provider, key)}
      country={answers.country}
      onCountry={answers.setCountry}
      onNext={() => join.setStep('done')}
      onBack={() => join.setStep(use.kind === 'invite' ? 'who' : 'account')}
    />
  )
}

// The recap with the language and the time zone; its button makes the account, in the language shown.
export const JoinDoneStep = ({ join, use }: { join: Join; use: AccountUse }) => {
  const { answers } = join
  const total = joinSteps(use)
  const profile = use.kind === 'profile' ? use.profile.name : (answers.profile?.name ?? '')
  return (
    <DoneStep
      step={total}
      total={total}
      timeZone={answers.timeZone}
      onTimeZone={answers.setTimeZone}
      account={join.fields.email.trim()}
      profile={profile}
      provider={answers.provider}
      busy={join.busy}
      error={join.error}
      onFinish={() => void join.join()}
      onBack={() => join.setStep('ai')}
    />
  )
}
