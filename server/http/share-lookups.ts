import type express from 'express'
import { MemoryStore, rateLimit } from 'express-rate-limit'
import { profileIdOf } from './profile-routes.ts'

const MINUTE_MS = 60_000

// @usernames looked up by one profile in a minute, counted alike by "Envoyer à…" and by a share sent to @usernames:
// otherwise a share could try twenty names at a time, as often as it likes, and learn which ones exist.
export const handleLookups = (perMinute: number) => {
  const store = new MemoryStore()
  const refuse = (response: express.Response) => response.status(429).json({ error: 'too_many_requests' })
  const middleware = rateLimit({
    windowMs: MINUTE_MS,
    limit: perMinute,
    store,
    keyGenerator: (_request, response) => String(profileIdOf(response)),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => refuse(response)
  })
  // One lookup per @username; false once the minute's lookups are used up.
  const spend = async (response: express.Response, count: number) => {
    let hits = 0
    for (let index = 0; index < count; index++) hits = (await store.increment(String(profileIdOf(response)))).totalHits
    return hits <= perMinute
  }
  return { middleware, spend, refuse }
}

export type HandleLookups = ReturnType<typeof handleLookups>
