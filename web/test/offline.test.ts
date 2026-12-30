import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SearchItem } from '../src/api.ts'
import { CONFIG } from '../src/lib/config.ts'
import { keepForOffline } from '../src/lib/offline.ts'

// Only what keepForOffline reads of an article of « Le fil ».
const article = (id: string) => ({ id, kind: 'article', access: 'reader' }) as SearchItem

const asked: { path: string; at: number }[] = []

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('caches', { open: async () => ({ keys: async () => [] }) })
  vi.stubGlobal('fetch', async (path: string) => {
    asked.push({ path, at: Date.now() })
    return new Response('{}')
  })
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true })
})

afterEach(() => {
  asked.splice(0)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('keepForOffline', () => {
  // A proxy such as CrowdSec bans an address that asks more than 40 different pages within a few seconds.
  it('asks one article at a time, with a pause between two', async () => {
    keepForOffline(['a', 'b', 'c', 'd'].map(article))
    await vi.advanceTimersByTimeAsync(CONFIG.app.offlineStartDelay + 2000 + 4 * CONFIG.app.offlinePace)

    expect(asked.map(({ path }) => path)).toEqual([
      '/api/articles/a',
      '/api/articles/b',
      '/api/articles/c',
      '/api/articles/d'
    ])
    const gaps = asked.slice(1).map(({ at }, index) => at - asked[index]!.at)
    expect(gaps.every(gap => gap >= CONFIG.app.offlinePace)).toBe(true)
  })
})
