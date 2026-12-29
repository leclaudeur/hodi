import { useEffect, useState } from 'react'
import {
  type AiUsage,
  type SourceStatus,
  type StorageUsage,
  UnauthorizedError,
  getAiUsage,
  getSourceEngagement,
  getSources,
  getStorage
} from '../api.ts'

// What the settings show from the server: the feeds' state, the AI calls of the day and the disk used.
// Kept for the visit and asked again each time a settings screen opens.

const lastValues = new Map<string, unknown>()
// Every screen showing the same value, so that the menu's count follows the page that changed it.
const listeners = new Map<string, Set<(next: unknown) => void>>()

const share = (key: string, next: unknown) => {
  lastValues.set(key, next)
  listeners.get(key)?.forEach(listener => listener(next))
}

const useCached = <T>(key: string, load: () => Promise<T>, onUnauthorized?: () => void) => {
  const [value, setValue] = useState<T | null>(() => (lastValues.get(key) as T | undefined) ?? null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const listener = (next: unknown) => setValue(next as T)
    const set = listeners.get(key) ?? new Set()
    listeners.set(key, set.add(listener))
    return () => {
      set.delete(listener)
    }
  }, [key])

  useEffect(() => {
    let cancelled = false
    load()
      .then(next => {
        if (!cancelled) share(key, next)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (error instanceof UnauthorizedError) onUnauthorized?.()
        else setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [key, load, onUnauthorized])

  // A newer value from another request (after "Vider").
  const replace = (next: T) => share(key, next)

  return { value, failed: failed && value === null, replace }
}

export const useSourceStatuses = (onUnauthorized?: () => void) =>
  useCached<SourceStatus[]>('sources', getSources, onUnauthorized)

export const useSourceEngagement = (onUnauthorized?: () => void) =>
  useCached('engagement', getSourceEngagement, onUnauthorized)

export const useAiUsage = (onUnauthorized?: () => void) => useCached<AiUsage>('ai', getAiUsage, onUnauthorized)

// The admin's: the household's name, region and AI.

export const useStorage = (onUnauthorized?: () => void) =>
  useCached<StorageUsage>('storage', getStorage, onUnauthorized)

// "ok", "error" or "idle" (not fetched since the server started).
export const sourceState = (source: SourceStatus) =>
  source.fetchedAt === null && source.error === null ? 'idle' : source.ok ? 'ok' : 'error'

// The reader's calls of the last 24 hours, every kind together, on its own key.
export const callsUsed = (usage: AiUsage) => usage.kinds.reduce((total, kind) => total + kind.used, 0)
