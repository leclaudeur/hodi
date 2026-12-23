import type { AlertSettings } from '../news/followed-alerts.ts'
import type { Database } from './database.ts'

// The devices that asked for alerts, each with the profile it reads as.

// The profile comes from its column too: a device saved before its settings carried profileId must still have its
// alerts checked against that profile's own sources.
export const listPushSubscriptions = (db: Database): AlertSettings[] => {
  const rows = db.prepare('SELECT settings, profile_id FROM push_subscriptions').all() as {
    settings: string
    profile_id: number | null
  }[]
  return rows.map(row => {
    const settings = JSON.parse(row.settings) as AlertSettings
    return settings.profileId === undefined && row.profile_id !== null
      ? { ...settings, profileId: row.profile_id }
      : settings
  })
}

export const savePushSubscription = (db: Database, profileId: number, settings: AlertSettings, now: number) => {
  db.prepare(
    `INSERT INTO push_subscriptions (endpoint, profile_id, settings, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET
       profile_id = excluded.profile_id, settings = excluded.settings, updated_at = excluded.updated_at`
  ).run(settings.target.endpoint, profileId, JSON.stringify(settings), now)
}

export const removePushSubscription = (db: Database, endpoint: string) => {
  db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint)
}
