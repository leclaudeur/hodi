import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { describe, it } from 'node:test'
import { migrate, versionBefore } from '../db/migrations.ts'

const NOW = Date.UTC(2026, 11, 29, 12)

describe('Channels under the topics', () => {
  it('moves the channels of the Videos page’s « Divers » section to a topic', () => {
    const db = new DatabaseSync(':memory:')
    migrate(db, versionBefore("WHEN 'yt-astre'"))
    const insert = db.prepare(
      `INSERT INTO sources (id, section, section_id, position, name, url, kind, lang, domains, reader, skip, created_at)
       VALUES (?, 'listen', ?, 0, ?, ?, 'video', 'fr', '[]', 1, '[]', ?)`
    )
    const follow = db.prepare(
      `INSERT INTO catalog_sources (source_id, section, section_id, position, created_at) VALUES (?, 'listen', ?, 0, ?)`
    )
    for (const [id, section] of [
      ['yt-astre', 'other'],
      ['yt-ego', 'other'],
      ['yt-mine', 'other'],
      ['yt-film', 'film-tv']
    ] as const) {
      insert.run(id, section, id, `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, NOW)
      follow.run(id, section, NOW)
    }

    migrate(db)

    const sections = (table: string, column: string) =>
      Object.fromEntries(
        (
          db.prepare(`SELECT ${column} AS id, section_id FROM ${table}`).all() as { id: string; section_id: string }[]
        ).map(row => [row.id, row.section_id])
      )
    const expected = { 'yt-astre': 'science', 'yt-ego': 'culture', 'yt-mine': 'culture', 'yt-film': 'film-tv' }
    assert.deepEqual(sections('sources', 'id'), expected)
    assert.deepEqual(sections('catalog_sources', 'source_id'), expected)
  })
})
