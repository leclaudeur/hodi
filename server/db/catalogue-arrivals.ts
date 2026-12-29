import type { Database } from './database.ts'

// When each source of the catalogue came into it: the admin's yes when it was reviewed, else when it was added (the
// server's admin's own, or any while validation is off). A source still waiting or refused never came in.
export const catalogueArrivals = (db: Database) =>
  new Map(
    (
      db
        .prepare(
          `SELECT c.source_id, COALESCE(r.decided_at, c.created_at) AS at FROM catalog_sources c
           LEFT JOIN source_reviews r ON r.source_id = c.source_id
           WHERE r.state IS NULL OR r.state = 'accepted'`
        )
        .all() as { source_id: string; at: number }[]
    ).map(row => [row.source_id, row.at])
  )
