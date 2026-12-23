import ipaddr from 'ipaddr.js'
import { CONFIG } from '../fixed-config.ts'

// Limits on failed tries. A sign-in names its account, and counts three ways: one device on one account, one network
// on every account (a bot trying many people), one account from every network (a guess spread over many addresses).
// None of them is shared by the whole server, so nobody can lock everyone out by failing on purpose. A try that names
// no account (a code, a taken address) counts per device and server-wide, apart from sign-ins: it never blocks one.
export const DEFAULT_MAX_FAILURES = CONFIG.signIn.failuresPerClient
export const DEFAULT_WINDOW_MS = CONFIG.signIn.failureWindow
export const DEFAULT_GLOBAL_MAX_FAILURES = CONFIG.signIn.failuresServerWide
const DEFAULT_NETWORK_MAX_FAILURES = CONFIG.signIn.failuresPerNetwork
const DEFAULT_ACCOUNT_MAX_FAILURES = CONFIG.signIn.failuresPerAccount
// Past this many clients with recent failures, the oldest are forgotten (their failures still count globally).
const MAX_CLIENTS = CONFIG.signIn.trackedClients

// An IPv6 address counts by its /64: one connection usually holds a whole /64, and each of its addresses must not get
// an allowance of its own.
export const clientKey = (client: string) => {
  if (!ipaddr.IPv6.isValid(client)) return client
  const parsed = ipaddr.process(client)
  if (parsed.kind() === 'ipv4') return parsed.toString()
  return `${(parsed as ipaddr.IPv6).parts
    .slice(0, 4)
    .map(part => part.toString(16))
    .join(':')}::/64`
}

// The account a sign-in counts against: its id, or else the login typed, so that guesses at an unknown address still
// add up.
export const signInKey = (account: { id: number } | null | undefined, typed?: unknown) =>
  account
    ? `id ${account.id}`
    : `login ${String(typed ?? '')
        .trim()
        .toLowerCase()}`

export type ThrottleDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number }

export interface AccountLimits {
  // Failed sign-ins from one network on any account, and on one account from any network.
  perNetwork?: number
  perAccount?: number
  // Devices and logins remembered at once, past which the oldest are forgotten.
  tracked?: number
}

export class LoginThrottle {
  readonly #maxFailures: number
  readonly #windowMs: number
  readonly #globalMaxFailures: number
  readonly #networkMaxFailures: number
  readonly #accountMaxFailures: number
  readonly #tracked: number
  #failures = new Map<string, number[]>()
  // A real account's own count, never forgotten to make room: junk logins could otherwise push it out and give a
  // guesser a fresh allowance. Bounded by the accounts there are.
  #accounts = new Map<string, number[]>()
  #global: number[] = []

  constructor(
    maxFailures = DEFAULT_MAX_FAILURES,
    windowMs = DEFAULT_WINDOW_MS,
    globalMaxFailures = DEFAULT_GLOBAL_MAX_FAILURES,
    {
      perNetwork = DEFAULT_NETWORK_MAX_FAILURES,
      perAccount = DEFAULT_ACCOUNT_MAX_FAILURES,
      tracked = MAX_CLIENTS
    }: AccountLimits = {}
  ) {
    this.#maxFailures = maxFailures
    this.#windowMs = windowMs
    this.#globalMaxFailures = Math.max(globalMaxFailures, maxFailures)
    this.#networkMaxFailures = Math.max(perNetwork, maxFailures)
    this.#accountMaxFailures = Math.max(perAccount, maxFailures)
    this.#tracked = tracked
  }

  // client: the address the attempt comes from; without one, every attempt shares a single allowance.
  // account: the account a sign-in names (its id, or the login typed when none has it).
  check(nowMs: number, client = '', account?: string): ThrottleDecision {
    this.#prune(nowMs)
    const limits = this.#limitsOf(clientKey(client), account)
    for (const [key, max] of limits) {
      const failures = key === null ? this.#global : (this.#storeOf(key).get(key) ?? [])
      const refusal = this.#refusal(failures, max, nowMs)
      if (refusal) return refusal
    }
    return { allowed: true }
  }

  // Failures are never cleared by a successful login, so a correct guess
  // does not hand an attacker a fresh set of attempts.
  recordFailure(nowMs: number, rawClient = '', account?: string) {
    this.#prune(nowMs)
    for (const [key] of this.#limitsOf(clientKey(rawClient), account)) {
      if (key === null) {
        this.#global.push(nowMs)
        continue
      }
      const store = this.#storeOf(key)
      const failures = store.get(key) ?? []
      failures.push(nowMs)
      // Re-inserted, so the map stays ordered from the least to the most recently failing key.
      store.delete(key)
      store.set(key, failures)
    }
    for (const oldest of this.#failures.keys()) {
      if (this.#failures.size <= this.#tracked) break
      this.#failures.delete(oldest)
    }
  }

  // The counters a try reads and adds to, each with its limit; null is the server-wide one.
  #limitsOf(client: string, account: string | undefined): [string | null, number][] {
    if (account === undefined)
      return [
        [client, this.#maxFailures],
        [null, this.#globalMaxFailures]
      ]
    return [
      [`sign-in ${client} ${account}`, this.#maxFailures],
      [`network ${client}`, this.#networkMaxFailures],
      [`account ${account}`, this.#accountMaxFailures]
    ]
  }

  #storeOf(key: string) {
    return key.startsWith('account id ') ? this.#accounts : this.#failures
  }

  #refusal(failures: number[], max: number, nowMs: number): ThrottleDecision | null {
    const oldest = failures[failures.length - max]
    if (failures.length < max || oldest === undefined) return null
    return { allowed: false, retryAfterSeconds: Math.ceil((oldest + this.#windowMs - nowMs) / 1000) }
  }

  #prune(nowMs: number) {
    const recent = (time: number) => nowMs - time < this.#windowMs
    this.#global = this.#global.filter(recent)
    for (const store of [this.#failures, this.#accounts])
      for (const [key, failures] of store) {
        const kept = failures.filter(recent)
        if (kept.length === 0) store.delete(key)
        else store.set(key, kept)
      }
  }
}
