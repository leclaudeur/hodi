import express from 'express'
import type { SourceStore } from '../db/source-store.ts'
import type { Source } from '../news/catalog.ts'
import { siteOf, slug } from '../news/source-name.ts'
import type { NewsService } from '../news/news-service.ts'
import type { FindResult } from '../news/source-finder.ts'
import { isPluginFeed } from '../plugins/feeds.ts'
import { isServerAdminOf, profileIdOf } from './profile-routes.ts'
import { newSuggestions } from './source-suggestions.ts'
import { CONFIG } from '../fixed-config.ts'

// "Ajouter une source": a profile pastes a link, sees what it would follow, picks its topics, adds it to the
// household's catalogue; or adds one of sources.yml's proposals. The household holds up to Serveur › Contenu's limit, if
// the server set one; each
// profile removes only its own, the admin any. A source added shows for the profile that added it: the others
// find it off, in "Ajoutées par le foyer".

const MAX_LINK_LENGTH = CONFIG.sources.linkMaxLength
// The same link looked at, then added: found once.
const FOUND_TTL_MS = CONFIG.sources.foundKeptFor
// Of the sites the AI names, the ones offered.
const MAX_SUGGESTIONS = CONFIG.sources.aiSuggestions

interface SourceRoutesOptions {
  news: NewsService
  sources: SourceStore
  find: (link: string) => Promise<FindResult>
  // sources.yml's sources not in the catalogue, with their topic.
  proposals: () => { source: Source; topicId: string; section?: 'topic' | 'listen' }[]
  // Serveur › Contenu's limit, read at each request; null: no limit.
  maxSources: () => number | null
  // Turned off for the household's other profiles.
  onAdded: (sourceId: string, profileId: number) => void
  // Its adder removed a source others still read: it stays for them, out of the adder's own list.
  onLeft?: (sourceId: string, profileId: number) => void
  // Out of the catalogue (À traiter, refused): its link is free to add again.
  unlisted?: () => Set<string>
  // A feed on a domain the server's admin blocked: never added again, by anyone.
  blocked?: (source: { url: string; domains: string[] }) => boolean
  // Its link added again while it is out of the catalogue: in this person's list, back to À traiter if refused.
  onAddedAgain?: (sourceId: string, profileId: number) => void
  now: () => number
}

export const sourceRoutes = (options: SourceRoutesOptions) => {
  const router = express.Router()
  const helpers = sourceHelpers(options)
  mountFindRoutes(router, options, helpers)
  mountProposalRoutes(router, options, helpers)
  mountAddRoute(router, options, helpers)
  mountEditRoutes(router, options, helpers)
  return router
}

const sourceHelpers = ({ news, sources, find, maxSources, onAdded, blocked, now }: SourceRoutesOptions) => {
  const found = new Map<string, { at: number; result: Promise<FindResult> }>()
  const full = () => {
    const limit = maxSources()
    return limit !== null && sources.count() >= limit
  }

  const cached = (link: string) => {
    for (const [key, entry] of found) if (now() - entry.at > FOUND_TTL_MS) found.delete(key)
    const known = found.get(link)
    if (known) return known.result
    const result = find(link)
    found.set(link, { at: now(), result })
    // A failure is tried again next time.
    void result.then(answer => answer.status === 'failed' && found.delete(link))
    return result
  }
  // Read after the cache: a domain blocked a minute ago is refused at once.
  const lookUp = async (link: string): Promise<FindResult> => {
    const result = await cached(link)
    return result.status === 'ok' && blocked?.(result.source) ? { status: 'unavailable' } : result
  }

  const linkOf = (request: express.Request) => {
    const link: unknown = request.body?.url
    return typeof link === 'string' && link.trim() && link.length <= MAX_LINK_LENGTH ? link.trim() : null
  }

  // The topics of a source added: a list of known topic ids, one at least; "sectionId" alone still works.
  const topicIdsOf = (request: express.Request) => {
    const list: unknown = request.body?.topicIds ?? (request.body?.sectionId ? [request.body.sectionId] : null)
    return Array.isArray(list) &&
      list.length > 0 &&
      list.length <= 8 &&
      list.every(id => typeof id === 'string') &&
      new Set(list).size === list.length
      ? (list as string[])
      : null
  }

  const save = (
    source: Source & { addedBy: number },
    section: 'topic' | 'listen',
    sectionIds: string[],
    response: express.Response
  ) => {
    if (!news.addSource(source, section, sectionIds)) {
      response.status(400).json({ error: 'bad_section' })
      return
    }
    sources.add(source, section, sectionIds, now())
    onAdded(source.id, source.addedBy)
    response.status(201).json({ id: source.id, name: source.name })
  }

  return { full, lookUp, linkOf, topicIdsOf, save }
}

type SourceHelpers = ReturnType<typeof sourceHelpers>

const mountFindRoutes = (
  router: express.Router,
  { news, sources, maxSources, unlisted }: SourceRoutesOptions,
  { lookUp, linkOf }: SourceHelpers
) => {
  router.post('/find', async (request, response) => {
    const link = linkOf(request)
    if (!link) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    const result = await lookUp(link)
    const known = result.status === 'ok' ? sources.findByUrl(result.source.url) : null
    // One out of the catalogue is not said to exist: adding it puts it in this person's list.
    const followed = known && !unlisted?.().has(known.id) ? known : null
    response.json({
      ...result,
      // Already in the catalogue: nothing to add.
      followed: followed ? { id: followed.id, name: followed.name } : null,
      added: sources.count(),
      limit: maxSources()
    })
  })

  // "Suggérer des sources": sites the AI names for a topic (one call, within its daily cap), each looked
  // for a feed and tried in the reader, the ones already followed left out.
  router.post('/suggest', async (request, response) => {
    const topicId: unknown = request.body?.topicId
    const replacingId: unknown = request.body?.replacing
    const topic = news.catalog.topics.find(candidate => candidate.id === topicId)
    if (!topic || (replacingId !== undefined && replacingId !== null && typeof replacingId !== 'string')) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    const replacing = topic.sources.find(source => source.id === replacingId)?.name ?? null
    const result = await news.suggestSources(topic.id, profileIdOf(response), {
      current: topic.sources.map(source => source.name),
      replacing
    })
    if (result.status !== 'ok') {
      response.json(result)
      return
    }

    const suggestions = await newSuggestions({ news, sources }, result.sites, lookUp)
    response.json({
      status: 'ok',
      suggestions: suggestions.slice(0, MAX_SUGGESTIONS),
      added: sources.count(),
      limit: maxSources()
    })
  })
}

const mountProposalRoutes = (
  router: express.Router,
  { sources, proposals }: SourceRoutesOptions,
  { full, lookUp, topicIdsOf, save }: SourceHelpers
) => {
  // "Sources proposées": sources.yml's sources a profile adds in one tap, by topic.
  router.get('/proposals', (_request, response) => {
    response.json({
      proposals: proposals().map(({ source, topicId }) => ({
        id: source.id,
        name: source.name,
        topicId,
        kind: source.kind,
        lang: source.lang,
        site: siteOf(source)
      }))
    })
  })

  router.post('/proposals/:id', async (request, response) => {
    const proposal = proposals().find(candidate => candidate.source.id === request.params.id)
    if (!proposal) {
      response.status(404).json({ error: 'not_found' })
      return
    }
    if (full()) {
      response.status(409).json({ error: 'limit' })
      return
    }
    // A channel goes in its topic's Videos section, which has the topic's id.
    const listen = proposal.section === 'listen'
    const section = listen ? 'listen' : 'topic'
    const sectionIds = listen ? [proposal.topicId] : (topicIdsOf(request) ?? [proposal.topicId])
    // A plugin's feed has no address to look at: its plugin answers for it.
    if (isPluginFeed(proposal.source)) {
      save({ ...proposal.source, addedBy: profileIdOf(response) }, section, sectionIds, response)
      return
    }
    // Its site looked at first, as a link pasted: the feed found and tried, so a proposal whose site changed
    // is not added broken. The file gives its id and name.
    const result = await lookUp(proposal.source.url)
    if (result.status !== 'ok' || (result.source.kind === 'article') === listen) {
      response.status(422).json({ error: result.status === 'ok' ? 'none' : result.status })
      return
    }
    if (sources.findByUrl(result.source.url)) {
      response.status(409).json({ error: 'followed' })
      return
    }
    const { url, lang, domains, reader, description } = result.source
    const site = { url, lang, domains, reader, ...(description ? { description } : {}) }
    save(
      { ...proposal.source, base: undefined, ...site, addedBy: profileIdOf(response) },
      section,
      sectionIds,
      response
    )
  })
}

const mountAddRoute = (
  router: express.Router,
  { sources, unlisted, onAddedAgain }: SourceRoutesOptions,
  { full, lookUp, linkOf, topicIdsOf, save }: SourceHelpers
) => {
  router.post('/', async (request, response) => {
    const link = linkOf(request)
    const section: unknown = request.body?.section
    const sectionIds = topicIdsOf(request)
    const profileId = profileIdOf(response)
    if (!link || (section !== 'topic' && section !== 'listen') || !sectionIds) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    if (full()) {
      response.status(409).json({ error: 'limit' })
      return
    }

    const result = await lookUp(link)
    if (result.status !== 'ok') {
      response.status(422).json({ error: result.status })
      return
    }
    const { source: found } = result
    const known = sources.findByUrl(found.url)
    if (known && onAddedAgain && unlisted?.().has(known.id)) {
      onAddedAgain(known.id, profileId)
      response.status(201).json({ id: known.id, name: known.name })
      return
    }
    if (known) {
      response.status(409).json({ error: 'followed' })
      return
    }
    // Videos go to a section of "Vidéos", articles and posts to a topic.
    if ((found.kind === 'article') !== (section === 'topic')) {
      response.status(400).json({ error: 'bad_section' })
      return
    }

    // A feed another household already follows keeps its id: it is fetched once for both.
    let id = sources.feedOf(found.url)?.id ?? `p${profileId}-${slug(found.name)}`
    for (let suffix = 2; !sources.feedOf(found.url) && sources.isTaken(id); suffix++) {
      id = `p${profileId}-${slug(found.name)}-${suffix}`
    }
    const source: Source & { addedBy: number } = {
      id,
      name: found.name,
      url: found.url,
      kind: found.kind,
      lang: found.lang,
      domains: found.domains,
      reader: found.reader,
      skip: [],
      ...(found.description ? { description: found.description } : {}),
      addedBy: profileId
    }
    save(source, section, sectionIds, response)
  })
}

const mountEditRoutes = (
  router: express.Router,
  { news, sources, onLeft }: SourceRoutesOptions,
  { topicIdsOf }: SourceHelpers
) => {
  // A source's topics, changed by the profile that added it or the admin.
  router.patch('/:id', (request, response) => {
    const source = news.getSourceStatuses().find(candidate => candidate.id === request.params.id)
    const topicIds = topicIdsOf(request)
    if (!source) {
      response.status(404).json({ error: 'not_found' })
      return
    }
    if (!topicIds || source.kind !== 'article') {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    if (source.addedBy !== profileIdOf(response) && !isServerAdminOf(response)) {
      response.status(403).json({ error: 'not_yours' })
      return
    }
    if (!news.setSourceTopics(source.id, topicIds)) {
      response.status(400).json({ error: 'bad_section' })
      return
    }
    sources.setTopics(source.id, topicIds)
    response.status(204).end()
  })

  router.delete('/:id', (request, response) => {
    const source = news.getSourceStatuses().find(candidate => candidate.id === request.params.id)
    if (!source) {
      response.status(404).json({ error: 'not_found' })
      return
    }
    // The starting list's sources are only hidden: sources.yml never brings a removed one back.
    if (source.addedBy === undefined) {
      response.status(403).json({ error: 'base_source' })
      return
    }
    if (source.addedBy !== profileIdOf(response) && !isServerAdminOf(response)) {
      response.status(403).json({ error: 'not_yours' })
      return
    }
    // Only the server's admin takes a source away from those who read it.
    const heir = isServerAdminOf(response) ? null : sources.handOver(source.id, profileIdOf(response))
    if (heir === null) {
      sources.remove(source.id)
      news.removeSource(source.id)
    } else {
      news.handOverSource(source.id, heir)
      onLeft?.(source.id, profileIdOf(response))
    }
    response.status(204).end()
  })
}
