import express from 'express'
import type { UserStore } from '../db/user-store.ts'
import type { YouthStore } from '../db/youth-store.ts'
import { CHANNEL_LIMITS, ENGAGEMENT_WINDOW_MS, MIN_HISTORY_MS, sourceEngagement } from '../news/engagement.ts'
import { labelIn } from '../labels.ts'
import type { ListenSection } from '../news/catalog.ts'
import type { NewsService } from '../news/news-service.ts'
import type { SourceStatus } from '../news/news-types.ts'
import type { SourceIcons } from '../news/source-icons.ts'
import { kindOf, profileIdOf } from './profile-routes.ts'
import { CONFIG } from '../fixed-config.ts'
import type { Language } from '../../shared/i18n.ts'

// A source's readers show from READERS_SHOWN on: below that, a count would point at the few people reading it.
export const READERS_SHOWN = CONFIG.sources.readersShownFrom

// « Nouveau » in the catalogue for NEW_FOR after it comes in.
export const NEW_FOR = CONFIG.sources.newFor

interface Extras {
  counts?: Map<string, number>
  official: Set<string>
  arrivals?: Map<string, number>
  now: number
}

// Its readers, once there are enough of them, whether it comes from sources.yml (the catalogue's Officielles), and
// whether it came into the catalogue lately. A sources.yml source was always offered: following it first is no arrival,
// so only what an admin let in is new.
const withReaders = (sources: SourceStatus[], { counts, official, arrivals, now }: Extras) =>
  sources.map(source => {
    const readers = counts?.get(source.id) ?? 0
    const arrived = arrivals?.get(source.id)
    return {
      ...source,
      ...(readers >= READERS_SHOWN ? { readers } : {}),
      ...(official.has(source.id) ? { official: true } : {}),
      ...(arrived !== undefined && !official.has(source.id) && now - arrived < NEW_FOR ? { isNew: true } : {})
    }
  })

// A channel's « Écouter et regarder » theme, in the reader's language: its tag where it has no topic.
const withSections = (sources: SourceStatus[], listen: ListenSection[], language: Language) => {
  const sections = new Map(
    listen.flatMap(section =>
      section.sources.map(source => [source.id, { id: section.id, label: labelIn(section, language) }])
    )
  )
  return sources.map(source => {
    const section = sections.get(source.id)
    return section ? { ...source, section } : source
  })
}

// The sources as a profile sees them: the list, how much each is opened, and their icons.
export const sourceViewRoutes = ({
  news,
  users,
  youth,
  icons,
  readers,
  official,
  arrivals,
  unlisted,
  now
}: {
  news: NewsService
  users?: (profileId: number) => UserStore
  youth?: YouthStore
  icons?: SourceIcons
  readers?: () => Map<string, number>
  // When each source came into the catalogue.
  arrivals?: () => Map<string, number>
  // The ids of sources.yml's sources.
  official?: () => Set<string>
  // Out of the catalogue (À traiter, refused): listed only for those who read them.
  unlisted?: () => Set<string>
  now: () => number
}) => {
  const router = express.Router()

  // "Peu ouvertes": the share of each shown source this profile opened over the last 30 days (or since its first
  // reading, once that is MIN_HISTORY_MS old), sites and channels judged apart.
  if (users) {
    router.get('/sources/engagement', (_request, response) => {
      const user = users(profileIdOf(response))
      const first = user.firstReadingAt()
      const since = Math.max(now() - ENGAGEMENT_WINDOW_MS, first ?? now())
      const judged = first !== null && now() - first >= MIN_HISTORY_MS
      const hidden = new Set(user.hiddenSources())
      const shown = news.getSourceStatuses().filter(source => !hidden.has(source.id))
      const ids = (sites: boolean) =>
        shown.filter(source => (source.kind === 'article') === sites).map(source => source.id)
      const articles = news.articleCountsBySource(since)
      const reads = user.readingsBySource(since)
      const sources = [
        ...sourceEngagement(ids(true), articles, reads),
        ...sourceEngagement(ids(false), articles, reads, CHANNEL_LIMITS)
      ]
      response.json({
        days: Math.round((judged ? now() - since : ENGAGEMENT_WINDOW_MS) / (24 * 60 * 60 * 1000)),
        sources: judged ? sources : sources.map(source => ({ ...source, low: false }))
      })
    })
  }

  // A young profile sees only the sources its parents gave it.
  router.get('/sources', (_request, response) => {
    const statuses = withSections(news.getSourceStatuses(), news.catalog.listen, news.languageOf(profileIdOf(response)))
    const all = withReaders(statuses, {
      counts: readers?.(),
      official: official?.() ?? new Set(),
      arrivals: arrivals?.(),
      now: now()
    })
    const allowed = kindOf(response) === 'adult' || !youth ? null : new Set(youth.allowedSources(profileIdOf(response)))
    if (allowed) {
      response.json({ sources: all.filter(source => allowed.has(source.id)) })
      return
    }
    const out = unlisted?.()
    const mine = out?.size && users ? new Set(users(profileIdOf(response)).sources.mine()) : null
    response.json({ sources: mine ? all.filter(source => !out?.has(source.id) || mine.has(source.id)) : all })
  })

  // Nor does it add, change or remove one: a teen asks its parents ("Demander une source"), a child asks nothing.
  router.use('/sources', (request, response, next) => {
    if (request.method === 'GET' || kindOf(response) === 'adult') next()
    else response.status(403).json({ error: 'young' })
  })

  router.get('/sources/:id/icon', async (request, response) => {
    const icon = icons ? await icons.get(request.params.id) : null

    if (icon === undefined) {
      response.status(404).json({ error: 'not_found' })
      return
    }

    // A known source without an icon is not an error: a 404 per avatar would read as probing to a proxy like CrowdSec.
    if (icon === null) {
      response.set('Cache-Control', 'private, max-age=86400').status(204).end()
      return
    }

    response.set({ 'Content-Type': icon.contentType, 'Cache-Control': 'private, max-age=604800' })
    response.send(Buffer.from(icon.data))
  })

  return router
}
