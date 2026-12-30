import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { describe, it } from 'node:test'
import { migrate, versionBefore } from '../db/migrations.ts'
import { SourceReviewStore } from '../db/source-review-store.ts'
import { SourceStore } from '../db/source-store.ts'

const MIGRATION = "SELECT source_id, 'pending', created_at FROM catalog_sources WHERE true"

const add = (store: SourceStore, id: string) =>
  store.add(
    {
      id,
      name: id,
      url: `https://${id}.example/feed`,
      kind: 'article',
      lang: 'fr',
      domains: [],
      reader: true,
      skip: [],
      addedBy: 1
    },
    'topic',
    ['world'],
    5
  )

describe('À traiter › sources, after the update', () => {
  it('asks the admin about every source of the catalogue never accepted, and never about Hodi’s own', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('PRAGMA foreign_keys = ON')
    migrate(db, versionBefore(MIGRATION))
    const store = new SourceStore(db)
    for (const id of ['rtl', 'p1-unseen', 'p1-refused', 'p1-accepted', 'p1-waiting']) add(store, id)
    const old = new SourceReviewStore(db)
    old.ask('p1-refused', 1)
    old.decide('p1-refused', { state: 'refused', teen: false, child: false }, 2)
    old.ask('p1-accepted', 1)
    old.decide('p1-accepted', { state: 'accepted', teen: true, child: false }, 2)
    old.ask('p1-waiting', 3)
    migrate(db)
    const reviews = new SourceReviewStore(db, new Set(['rtl']))
    assert.deepEqual(
      reviews
        .pending()
        .map(review => review.sourceId)
        .sort(),
      ['p1-refused', 'p1-unseen', 'p1-waiting']
    )
    assert.equal(reviews.get('p1-accepted')?.state, 'accepted')
    assert.equal(reviews.get('p1-accepted')?.teen, true)
    assert.equal(reviews.get('p1-waiting')?.askedAt, 3)
  })
})
