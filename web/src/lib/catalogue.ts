import type { SourceProposal, SourceStatus, TopicInfo } from '../api.ts'
import { foldText } from '../../../shared/word-match.ts'

// The catalogue: every source of the server, those in the person's « Mes sources » and the others, and sources.yml's
// sources nobody added yet (the Officielles still to fetch).
export interface CatalogueEntry {
  id: string
  name: string
  site: string
  lang: SourceStatus['lang']
  // A site's articles, or a channel's videos or episodes.
  kind: SourceStatus['kind']
  description?: string
  readers?: number
  official: boolean
  topicIds: string[]
  // In « Mes sources ».
  mine: boolean
  // sources.yml's, not on the server yet: adding it fetches it for everyone.
  proposal: boolean
  // Came into the catalogue lately (config.yml's sources.new_for, decided by the server).
  isNew?: boolean
  // A channel's Videos section: its topic, named, for a reader who does not see that topic.
  section?: { id: string; label: string }
}

export const NEW_PART = 'new'
export const MINE_PART = 'mine'
export const REQUESTS_PART = 'requests'

export const isNew = (entry: CatalogueEntry) => entry.isNew === true

// What came in this week, from every topic, sorted as a topic's.
export const newEntriesOf = (entries: CatalogueEntry[], query: Omit<EntriesQuery, 'topicId'> = { language: 'fr' }) =>
  entriesOf(
    entries.filter(entry => isNew(entry)),
    { ...query, topicId: '' }
  )

// Alphabétique (A → Z or Z → A), or by readers (most or fewest first).
// Par thème (Nouveautés only): by the name of its first topic, then by its own.
export type CatalogueSort = 'az' | 'za' | 'popular' | 'unpopular' | 'topic'

export const CATALOGUE_SORTS: CatalogueSort[] = ['az', 'za', 'popular', 'unpopular']
export const NEW_SORTS: CatalogueSort[] = ['az', 'za', 'topic', 'popular', 'unpopular']

interface CatalogueInput {
  sources: SourceStatus[]
  proposals: SourceProposal[]
  topics: TopicInfo[]
  hiddenSources: string[]
}

export const catalogueOf = ({ sources, proposals, topics, hiddenSources }: CatalogueInput): CatalogueEntry[] => {
  // A channel is under its Videos section's topic.
  const topicIdsOf = (source: SourceStatus) => {
    const found = topics.filter(topic => topic.sources.some(candidate => candidate.id === source.id))
    return found.length === 0 && source.section ? [source.section.id] : found.map(topic => topic.id)
  }
  const followed = sources.map(source => ({
    id: source.id,
    name: source.name,
    site: source.site,
    lang: source.lang,
    kind: source.kind,
    ...(source.description ? { description: source.description } : {}),
    ...(source.readers ? { readers: source.readers } : {}),
    official: source.official === true,
    topicIds: topicIdsOf(source),
    mine: !hiddenSources.includes(source.id),
    proposal: false,
    ...(source.isNew ? { isNew: true } : {}),
    ...(source.section ? { section: source.section } : {})
  }))
  const offered = proposals
    .filter(proposal => !sources.some(source => source.id === proposal.id))
    .map(proposal => ({
      id: proposal.id,
      name: proposal.name,
      site: proposal.site,
      lang: proposal.lang,
      // A site, or one of sources.yml's channels, under its Videos section's topic.
      kind: proposal.kind ?? 'article',
      official: true,
      topicIds: [proposal.topicId],
      mine: false,
      proposal: true
    }))
  return [...followed, ...offered]
}

interface EntriesQuery {
  topicId: string
  language: string
  search?: string
  sort?: CatalogueSort
  // A topic's name, for Par thème.
  topicLabel?: (id: string) => string
  // Only the sources in this language; null or missing, every language.
  lang?: string | null
}

// A topic's sources, by name or by readers (then by name), those in « Mes sources » kept in their place. The search
// looks in the topic's, by name and description.
export const entriesOf = (
  entries: CatalogueEntry[],
  { topicId, language, search = '', sort = 'az', topicLabel = id => id, lang = null }: EntriesQuery
) => {
  const wanted = foldText(search.trim())
  const shown = entries.filter(
    entry =>
      (topicId === '' || entry.topicIds.includes(topicId)) &&
      (lang === null || entry.lang === lang) &&
      (!wanted || foldText(`${entry.name} ${entry.description ?? ''}`).includes(wanted))
  )
  // A channel goes by its section's name, which is its topic's.
  const themeOf = (entry: CatalogueEntry) =>
    entry.section?.label ?? (entry.topicIds[0] === undefined ? '' : topicLabel(entry.topicIds[0]))
  const byName = (a: CatalogueEntry, b: CatalogueEntry) => a.name.localeCompare(b.name, language)
  const byReaders = (a: CatalogueEntry, b: CatalogueEntry) => (a.readers ?? 0) - (b.readers ?? 0)
  const order: Record<CatalogueSort, (a: CatalogueEntry, b: CatalogueEntry) => number> = {
    az: byName,
    za: (a, b) => byName(b, a),
    popular: (a, b) => byReaders(b, a) || byName(a, b),
    unpopular: (a, b) => byReaders(a, b) || byName(a, b),
    topic: (a, b) => themeOf(a).localeCompare(themeOf(b), language) || byName(a, b)
  }
  return [...shown].sort(order[sort])
}

// The topics the catalogue has sources in, in the topics' order.
export const partsOf = (entries: CatalogueEntry[], topics: TopicInfo[]) =>
  topics.filter(topic => entries.some(entry => entry.topicIds.includes(topic.id)))

// "35", "1,1 k" past a thousand.
export const readersCount = (count: number, language: string) =>
  new Intl.NumberFormat(language, { notation: 'compact', maximumFractionDigits: 1 }).format(count)
