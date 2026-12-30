import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, describe, it } from 'node:test'
import express from 'express'
import { openDatabase } from '../db/database.ts'
import { SourceStore } from '../db/source-store.ts'
import { sourceRoutes } from '../http/source-routes.ts'
import type { Catalog, Source } from '../news/catalog.ts'
import { NewsService } from '../news/news-service.ts'

const CHANNEL: Source = {
  id: 'astre',
  name: 'ASTRE',
  url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC2KS7d-AX_qTnazWE1Ey9tA',
  kind: 'video',
  lang: 'fr',
  domains: [],
  reader: true,
  skip: []
}

const catalog = () =>
  ({
    topics: [{ id: 'science', label: { fr: 'Sciences', en: 'Science' }, sources: [] }],
    listen: [{ id: 'science', label: { fr: 'Sciences', en: 'Science' }, sources: [] }]
  }) as unknown as Catalog

describe('sources.yml’s proposals', () => {
  it('offers its channels and adds one under its topic’s Videos section', async () => {
    const db = openDatabase(':memory:')
    const store = new SourceStore(db)
    const news = new NewsService(catalog(), { fetchText: async () => ({ text: '' }) as never, log: () => {} })
    const app = express()
    app.use(express.json())
    app.use((_request, response, next) => {
      response.locals.profileId = 1
      next()
    })
    app.use(
      '/sources',
      sourceRoutes({
        news,
        sources: store,
        find: async () => ({
          status: 'ok',
          source: {
            name: 'ASTRE',
            url: CHANNEL.url,
            kind: 'video',
            lang: 'fr',
            domains: [],
            reader: true,
            origin: 'youtube',
            readable: { tried: 0, ok: 0 },
            samples: ['Une vidéo']
          }
        }),
        proposals: () =>
          store.has(CHANNEL.id) ? [] : [{ source: CHANNEL, topicId: 'science', section: 'listen' as const }],
        maxSources: () => null,
        onAdded: () => {},
        now: () => 1
      })
    )
    const server = app.listen(0)
    after(() => server.close())
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

    const offered = (await (await fetch(`${base}/sources/proposals`)).json()) as {
      proposals: { id: string; topicId: string; kind: string }[]
    }
    assert.deepEqual(
      offered.proposals.map(({ id, topicId, kind }) => [id, topicId, kind]),
      [['astre', 'science', 'video']]
    )
    assert.equal((await fetch(`${base}/sources/proposals/astre`, { method: 'POST' })).status, 201)
    const saved = store.catalog(catalog())
    assert.deepEqual(
      saved.listen.map(section => [section.id, section.sources.map(source => source.id)]),
      [['science', ['astre']]]
    )
    assert.deepEqual(
      saved.topics.map(topic => topic.sources.length),
      [0]
    )
  })
})
