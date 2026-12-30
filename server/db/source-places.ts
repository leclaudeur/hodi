import { allSources, type Catalog } from '../news/catalog.ts'
import { type SourceRow, topicsOf } from './source-rows.ts'

// Where a database row shows in the file's topics and Videos sections: its own place while the file still has it,
// else the file's place for that source, if any. A copy of a file's feed added from its link (another id, as added
// before the file had it) also shows where the file puts that feed: the file's own entry is never offered beside it.
export const placesIn = (file: Catalog) => {
  const topicIds = new Set(file.topics.map(topic => topic.id))
  const listenIds = new Set(file.listen.map(section => section.id))
  const fileIds = new Set(allSources(file).map(source => source.id))
  const fileTopics = new Map<string, string[]>()
  const fileListen = new Map<string, string>()
  for (const topic of file.topics)
    for (const source of topic.sources)
      for (const key of [source.id, source.url]) fileTopics.set(key, [...(fileTopics.get(key) ?? []), topic.id])
  for (const section of file.listen)
    for (const source of section.sources) for (const key of [source.id, source.url]) fileListen.set(key, section.id)
  return (row: SourceRow): { topics: string[]; listen: string | null } => {
    const own = topicsOf(row).filter(id => topicIds.has(id))
    const ownListen = row.section === 'listen' && listenIds.has(row.section_id) ? row.section_id : null
    const copy = !fileIds.has(row.id)
    if (copy && fileTopics.has(row.url))
      return { topics: [...new Set([...own, ...fileTopics.get(row.url)!])], listen: ownListen }
    if (copy && fileListen.has(row.url)) return { topics: own, listen: ownListen ?? fileListen.get(row.url)! }
    if (own.length > 0 || ownListen !== null) return { topics: own, listen: ownListen }
    return { topics: fileTopics.get(row.id) ?? [], listen: fileListen.get(row.id) ?? null }
  }
}
