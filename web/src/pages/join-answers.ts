import { useState } from 'react'
import type { CodeUse, KeyCheck } from '../api.ts'
import { deviceCountry, deviceTimeZone } from '../lib/regions.ts'
import type { ProfileDraft } from '../views/profiles/ProfileForm.tsx'
import { NO_AI } from './SetupPage/AiStep.tsx'
import { useCountryGuess } from './SetupPage/setup-flow.ts'

// What "J'ai un code" asks after the account, as the first install does: the profile, the AI, the region.
export const useJoinAnswers = (use: CodeUse | null) => {
  const [profile, setProfile] = useState<ProfileDraft | null>(null)
  const [ai, setAi] = useState<string>(NO_AI)
  const [key, setKey] = useState('')
  const [keyCheck, setKeyCheck] = useState<KeyCheck | null>(null)
  const [timeZone, setTimeZone] = useState(deviceTimeZone)
  const [country, setCountry] = useState<string | null>(deviceCountry)
  useCountryGuess(true, setCountry)
  const providers = use && use.kind !== 'reset' ? use.providers : []
  const provider = providers.find(candidate => candidate.id === ai) ?? null
  return {
    ...{ profile, setProfile, ai, setAi, key, setKey, keyCheck, setKeyCheck },
    ...{ timeZone, setTimeZone, country, setCountry, providers, provider }
  }
}

export type JoinAnswers = ReturnType<typeof useJoinAnswers>
