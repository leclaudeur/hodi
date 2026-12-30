import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, describe, it } from 'node:test'
import express from 'express'
import { openDatabase } from '../db/database.ts'
import { SourceReviewStore } from '../db/source-review-store.ts'
import { SourceStore } from '../db/source-store.ts'
import { NEW_FOR, sourceViewRoutes } from '../http/source-view-routes.ts'
import type { NewsService } from '../news/news-service.ts'
import type { SourceStatus } from '../news/news-types.ts'

const source = (id: string) => ({
  id,
  name: id,
  url: `https://${id}.example/feed`,
  kind: 'article' as const,
  lang: 'fr' as const,
  domains: [`${id}.example`],
  reader: true,
  skip: [],
  addedBy: 1
})

describe('« Nouveau » in the catalogue', () => {
  it('dates a source from when it came in: the admin’s yes when reviewed, else its adding', () => {
    const db = openDatabase(':memory:')
    const store = new SourceStore(db)
    const reviews = new SourceReviewStore(db)
    store.add(source('alpha'), 'topic', ['world'], 100)
    store.add(source('beta'), 'topic', ['world'], 200)
    store.add(source('gamma'), 'topic', ['world'], 300)
    reviews.ask('beta', 200)
    reviews.decide('beta', { state: 'accepted', teen: false, child: false }, 900)
    // Still waiting: not in the catalogue, so never new.
    reviews.ask('gamma', 300)
    assert.deepEqual(
      [...store.arrivals()].sort(([a], [b]) => a.localeCompare(b)),
      [
        ['alpha', 100],
        ['beta', 900]
      ]
    )
  })

  const servers: { close: () => void }[] = []
  after(() => servers.forEach(server => server.close()))

  it('never marks a source of sources.yml new, even when someone follows it first', async () => {
    const statuses = ['alpha', 'listed'].map(id => ({ id, name: id, kind: 'article', lang: 'fr' }) as SourceStatus)
    const app = express()
    app.use((_request, response, next) => {
      response.locals.profileId = 1
      response.locals.kind = 'adult'
      next()
    })
    app.use(
      sourceViewRoutes({
        news: {
          getSourceStatuses: () => statuses,
          catalog: { topics: [], listen: [] },
          languageOf: () => 'fr'
        } as unknown as NewsService,
        official: () => new Set(['listed']),
        arrivals: () =>
          new Map([
            ['alpha', 1_000],
            ['listed', 1_000]
          ]),
        now: () => 1_000
      })
    )
    const server = app.listen(0)
    servers.push(server)
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/sources`
    const { sources } = (await (await fetch(url)).json()) as { sources: { id: string; isNew?: boolean }[] }
    assert.deepEqual(
      sources.filter(entry => entry.isNew).map(entry => entry.id),
      ['alpha']
    )
  })

  it('marks it new for NEW_FOR, then no more', async () => {
    let now = 1_000
    const statuses = ['alpha', 'beta'].map(id => ({ id, name: id, kind: 'article', lang: 'fr' }) as SourceStatus)
    const app = express()
    app.use((_request, response, next) => {
      response.locals.profileId = 1
      response.locals.kind = 'adult'
      next()
    })
    app.use(
      sourceViewRoutes({
        news: {
          getSourceStatuses: () => statuses,
          catalog: { topics: [], listen: [] },
          languageOf: () => 'fr'
        } as unknown as NewsService,
        arrivals: () => new Map([['alpha', 1_000]]),
        now: () => now
      })
    )
    const server = app.listen(0)
    servers.push(server)
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/sources`
    const fresh = async () =>
      ((await (await fetch(url)).json()) as { sources: { id: string; isNew?: boolean }[] }).sources
        .filter(entry => entry.isNew)
        .map(entry => entry.id)
    assert.deepEqual(await fresh(), ['alpha'])
    now = 1_000 + NEW_FOR - 1
    assert.deepEqual(await fresh(), ['alpha'])
    now = 1_000 + NEW_FOR
    assert.deepEqual(await fresh(), [])
  })
})
