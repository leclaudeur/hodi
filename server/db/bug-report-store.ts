import type { Database } from './database.ts'
import { CONFIG } from '../fixed-config.ts'

// Réglages › Signaler un problème: a person tells the server's admin that something does not work, with the technical
// details they chose to join, all of which they saw before sending. The admin reads it in À traiter, may pass it on to
// Hodi's team, and marks it handled; the person sees where it stands.

export const MESSAGE_MAX_LENGTH = CONFIG.bugReports.messageMaxLength
export const REPORTS_PER_DAY = CONFIG.bugReports.reportsPerDay
const HANDLED_KEPT_MS = CONFIG.bugReports.handledKeptFor
const DAY_MS = 24 * 60 * 60 * 1000
// A detail is a short line, and a few of the page's last errors.
const DETAIL_MAX_LENGTH = CONFIG.bugReports.detailMaxLength
const ERROR_MAX_LENGTH = CONFIG.bugReports.errorMaxLength
const MAX_ERRORS = CONFIG.bugReports.errorsKept

export interface BugDetails {
  version: string
  browser: string
  screen: string
  language: string
  errors: string[]
}

export type BugReportState = 'sent' | 'read' | 'handled'

export interface BugReport {
  id: number
  from: string
  message: string
  details: BugDetails | null
  createdAt: number
  state: BugReportState
}

interface ReportRow {
  id: number
  from_name: string
  message: string
  details: string | null
  at: number
  read_at: number | null
  handled_at: number | null
}

const COLUMNS = 'id, from_name, message, details, at, read_at, handled_at'

const stateOf = (row: ReportRow): BugReportState => {
  if (row.handled_at !== null) return 'handled'
  return row.read_at === null ? 'sent' : 'read'
}

const toReport = (row: ReportRow): BugReport => ({
  id: row.id,
  from: row.from_name,
  message: row.message,
  details: row.details === null ? null : (JSON.parse(row.details) as BugDetails),
  createdAt: row.at,
  state: stateOf(row)
})

const line = (value: unknown) => (typeof value === 'string' ? value.slice(0, DETAIL_MAX_LENGTH) : null)

// The details as the page sent them, cut to their sizes; anything else in them is left out. Null: none, or not these.
export const detailsOf = (value: unknown): BugDetails | null => {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  const [version, browser, screen, language] = [raw.version, raw.browser, raw.screen, raw.language].map(line)
  if (version == null || browser == null || screen == null || language == null) return null
  const errors = Array.isArray(raw.errors)
    ? raw.errors
        .filter((error): error is string => typeof error === 'string')
        .slice(0, MAX_ERRORS)
        .map(error => error.slice(0, ERROR_MAX_LENGTH))
    : []
  return { version, browser, screen, language, errors }
}

export class BugReportStore {
  readonly #db: Database

  constructor(db: Database) {
    this.#db = db
  }

  // A new report from this account, or too_many once it sent its day's.
  report(
    report: { userId: number; from: string; message: string; details: BugDetails | null },
    now: number
  ): { id: number } | 'too_many' {
    const today = this.#db
      .prepare('SELECT COUNT(*) AS n FROM bug_reports WHERE user_id = ? AND at > ?')
      .get(report.userId, now - DAY_MS) as { n: number }
    if (today.n >= REPORTS_PER_DAY) return 'too_many'
    const { lastInsertRowid } = this.#db
      .prepare('INSERT INTO bug_reports (user_id, from_name, message, details, at) VALUES (?, ?, ?, ?, ?)')
      .run(report.userId, report.from, report.message, report.details && JSON.stringify(report.details), now)
    return { id: Number(lastInsertRowid) }
  }

  // The server's admin a report from this account goes to, by name; null when this account is one: theirs go to
  // Hodi's team.
  adminFor(userId: number): string | null {
    const asker = this.#db.prepare('SELECT server_admin FROM users WHERE id = ?').get(userId) as
      { server_admin: number } | undefined
    if (asker?.server_admin === 1) return null
    const admin = this.#db
      .prepare(
        `SELECT p.name FROM profiles p JOIN users u ON u.id = p.user_id
         WHERE u.server_admin = 1 ORDER BY u.id, p.id LIMIT 1`
      )
      .get() as { name: string } | undefined
    return admin?.name ?? null
  }

  // This account's own, the latest first; a handled one leaves after a while.
  mine(userId: number, now: number): BugReport[] {
    // The only place a handled report is shown, so the place it is forgotten: no timer needed.
    this.#db.prepare('DELETE FROM bug_reports WHERE handled_at < ?').run(now - HANDLED_KEPT_MS)
    return (
      this.#db
        .prepare(`SELECT ${COLUMNS} FROM bug_reports WHERE user_id = ? ORDER BY at DESC, id DESC`)
        .all(userId) as unknown as ReportRow[]
    ).map(toReport)
  }

  // What still waits for the admin, the latest first.
  waiting(): BugReport[] {
    return (
      this.#db
        .prepare(`SELECT ${COLUMNS} FROM bug_reports WHERE handled_at IS NULL ORDER BY at DESC, id DESC`)
        .all() as unknown as ReportRow[]
    ).map(toReport)
  }

  // The admin opened it: the person sees « Lu ».
  read(id: number, now: number) {
    return (
      this.#db.prepare('UPDATE bug_reports SET read_at = ? WHERE id = ? AND read_at IS NULL').run(now, id).changes > 0
    )
  }

  // « Marquer comme traité »: it leaves À traiter.
  handle(id: number, now: number) {
    return (
      this.#db
        .prepare(
          'UPDATE bug_reports SET handled_at = ?, read_at = COALESCE(read_at, ?) WHERE id = ? AND handled_at IS NULL'
        )
        .run(now, now, id).changes > 0
    )
  }
}
