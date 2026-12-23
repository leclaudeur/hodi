import type express from 'express'
import { type Language, isLanguage } from '../../shared/i18n.ts'
import type { AccountAiStore } from '../db/account-ai-store.ts'
import { type UserAccountStore, cleanEmail } from '../db/user-account-store.ts'
import type { AiProvider } from '../news/ai-providers.ts'
import type { CodeHelpers, ResolvedJoinOptions } from './code-join.ts'
import { clientAddressOf } from './client-address.ts'
import { aiOf, countryOf, providersList, timeZoneOf } from './household-input.ts'

// The last steps of "J'ai un code", the same as the first install's: the account's own AI, its language and region.

export interface JoinSettingsOptions {
  // The providers offered at the AI step; none: no AI step.
  providers?: AiProvider[]
  // The new account's own key, from the AI step.
  accountAi?: AccountAiStore
  // The language picked on the last step, for the new profile's interface.
  onJoined?: (profileId: number, language: Language) => void
}

export interface JoinSettings {
  language: Language | null
  timeZone: string | null
  country: string | null
  ai: { provider: AiProvider; key: string } | null
}

// What the request asks for after the account and the profile; null when one of them is wrong.
export const joinSettingsOf = (providers: AiProvider[], body: Record<string, unknown>): JoinSettings | null => {
  const language = body.language === undefined ? null : isLanguage(body.language) ? body.language : false
  const timeZone = timeZoneOf(body.timeZone)
  const country = countryOf(body.country)
  const ai = body.ai === null || body.ai === undefined ? null : aiOf(providers, body.ai)
  if (language === false || timeZone === false || country === false || (body.ai && !ai)) return null
  return { language, timeZone: timeZone ?? null, country: country ?? null, ai }
}

// Kept on the account and its profile once both are made.
export const keepJoinSettings = (
  { accounts, accountAi, onJoined }: JoinSettingsOptions & { accounts: UserAccountStore },
  { accountId, profileId }: { accountId: number; profileId: number },
  settings: JoinSettings
) => {
  if (settings.timeZone || settings.country) {
    accounts.setRegion(accountId, { timeZone: settings.timeZone ?? undefined, country: settings.country })
  }
  if (settings.ai) accountAi?.set(accountId, { provider: settings.ai.provider.id, key: settings.ai.key, model: null })
  if (settings.language) onJoined?.(profileId, settings.language)
}

// The providers the AI step offers, beside what the code opens.
export const joinProviders = ({ providers = [] }: JoinSettingsOptions) => providersList(providers)

// "Vérifier la clé" before the account exists: a request that costs no credits, on the click only, for whoever holds
// a valid code. A refused key counts as a failed try, so one code can't test stolen keys through the server.
export const mountJoinAiCheck = (
  router: express.Router,
  { providers = [], throttle, now }: ResolvedJoinOptions,
  { validCode }: CodeHelpers
) => {
  router.post('/ai-check', async (request, response) => {
    const valid = validCode(request, response)
    if (!valid) return
    // A reset code changes a password: no new account, so no key.
    if (valid.found.reset) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    const ai = aiOf(providers, request.body)
    const result = ai ? await ai.provider.checkKey(ai.key) : 'invalid'
    if (result === 'invalid') throttle.recordFailure(now(), clientAddressOf(request))
    response.json({ result })
  })
}

// The account step's address, checked as it is typed rather than at the end. A taken or blocked one counts as a failed
// sign-in, as at the end: one valid code never tries addresses in a loop.
export const mountJoinEmailCheck = (
  router: express.Router,
  { accounts, throttle, now }: ResolvedJoinOptions,
  { validCode }: CodeHelpers
) => {
  router.post('/email', (request, response) => {
    const valid = validCode(request, response)
    if (!valid) return
    const email = cleanEmail(request.body?.email)
    if (!email || valid.found.reset) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    const refusal = accounts.isBlocked(email) ? 'blocked' : accounts.byEmail(email) ? 'email_taken' : null
    if (!refusal) {
      response.status(204).end()
      return
    }
    throttle.recordFailure(now(), clientAddressOf(request))
    response.status(409).json({ error: refusal })
  })
}
