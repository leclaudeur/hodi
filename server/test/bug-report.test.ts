import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, describe, it } from 'node:test'
import express from 'express'
import { BugReportStore, MESSAGE_MAX_LENGTH, REPORTS_PER_DAY } from '../db/bug-report-store.ts'
import { openDatabase } from '../db/database.ts'
import { ProfileStore } from '../db/profile-store.ts'
import { ServerInboxStore } from '../db/server-inbox-store.ts'
import { UserAccountStore } from '../db/user-account-store.ts'
import { bugDecisionRoutes, bugReportRoutes } from '../http/bug-report-routes.ts'
import { bugReportKey } from '../notices/bug-report.ts'

const DETAILS = { version: '1.0.0-beta.16', browser: 'Firefox 133', screen: '390 × 844', language: 'fr', errors: [] }

// Camille runs the server; Sam reads on it.
const start = () => {
  const db = openDatabase(':memory:')
  const accounts = new UserAccountStore(db)
  const profiles = new ProfileStore(db)
  const camilleProfile = profiles.create('Camille', 'tech', 0)!
  const samProfile = profiles.create('Sam', 'tech', 0)!
  const camille = accounts.create('camille@example.com', 'unused-hash', 0)!
  const sam = accounts.create('sam@example.com', 'unused-hash', 0)!
  accounts.linkProfile(camille.id, camilleProfile.id)
  accounts.linkProfile(sam.id, samProfile.id)
  accounts.makeServerAdmin(camille.id)

  let clock = 1000
  const reported: number[] = []
  const handled: number[] = []
  const reports = new BugReportStore(db)
  let asker: { id: number; name: string } | null = { id: sam.id, name: 'Sam' }
  const app = express()
  app.use(express.json())
  app.use(
    '/support',
    bugReportRoutes({ reports, askerOf: () => asker, onReported: id => reported.push(id), now: () => clock })
  )
  app.use('/server/bug-reports', bugDecisionRoutes({ reports, onHandled: id => handled.push(id), now: () => clock }))
  const server = app.listen(0)
  after(() => server.close())
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const call = (path: string, method = 'GET', body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  const send = (message: string, details: unknown = DETAILS) => call('/support/reports', 'POST', { message, details })
  return {
    db,
    sam,
    camille,
    call,
    send,
    reported,
    handled,
    as: (who: { id: number; name: string } | null) => (asker = who),
    tick: (ms: number) => (clock += ms)
  }
}

const mine = async (call: ReturnType<typeof start>['call']) =>
  (await (await call('/support/reports')).json()) as { admin: string | null; reports: { id: number; state: string }[] }

describe('Réglages › Signaler un problème', () => {
  it('names the admin a report goes to, and none for the admin', async () => {
    const { call, as, camille } = start()
    assert.equal((await mine(call)).admin, 'Camille')
    as({ id: camille.id, name: 'Camille' })
    assert.equal((await mine(call)).admin, null)
    as(null)
    assert.equal((await call('/support/reports')).status, 403)
  })

  it('keeps the message and the details, and tells À traiter', async () => {
    const { call, send, reported } = start()
    const response = await send('  La page Vidéos reste blanche  ', { ...DETAILS, password: 'nope' })
    assert.equal(response.status, 201)
    const { id } = (await response.json()) as { id: number }
    assert.deepEqual(reported, [id])
    const { reports } = (await (await call('/server/bug-reports')).json()) as {
      reports: { from: string; message: string; details: Record<string, unknown> }[]
    }
    assert.equal(reports[0]?.from, 'Sam')
    assert.equal(reports[0]?.message, 'La page Vidéos reste blanche')
    // Only the details the page shows are kept.
    assert.deepEqual(reports[0]?.details, DETAILS)
  })

  it('keeps no details the person left out', async () => {
    const { call, send } = start()
    await send('Rien ne charge', null)
    const { reports } = (await (await call('/server/bug-reports')).json()) as { reports: { details: unknown }[] }
    assert.equal(reports[0]?.details, null)
  })

  it('refuses an empty or too long message', async () => {
    const { send } = start()
    assert.equal((await send('   ')).status, 400)
    assert.equal((await send('x'.repeat(MESSAGE_MAX_LENGTH + 1))).status, 400)
  })

  it('takes a few a day from one account', async () => {
    const { send, tick } = start()
    for (let index = 0; index < REPORTS_PER_DAY; index++) assert.equal((await send(`Souci ${index}`)).status, 201)
    assert.equal((await send('Encore')).status, 429)
    tick(24 * 60 * 60 * 1000)
    assert.equal((await send('Le lendemain')).status, 201)
  })

  it('shows the person whether it was read, then handled', async () => {
    const { call, send, handled } = start()
    const { id } = (await (await send('Le bouton Partager ne fait rien')).json()) as { id: number }
    assert.equal((await mine(call)).reports[0]?.state, 'sent')
    assert.equal((await call(`/server/bug-reports/${id}/read`, 'POST')).status, 204)
    assert.equal((await mine(call)).reports[0]?.state, 'read')
    assert.equal((await call(`/server/bug-reports/${id}/handled`, 'POST')).status, 204)
    assert.deepEqual(handled, [id])
    assert.equal((await mine(call)).reports[0]?.state, 'handled')
    // It left À traiter: a second click finds nothing.
    assert.equal((await call(`/server/bug-reports/${id}/handled`, 'POST')).status, 404)
    assert.equal((await call(`/server/bug-reports/${id}/other`, 'POST')).status, 400)
  })

  it('forgets a handled report after a while', async () => {
    const { call, send, tick } = start()
    const { id } = (await (await send('Souci')).json()) as { id: number }
    await call(`/server/bug-reports/${id}/handled`, 'POST')
    tick(31 * 24 * 60 * 60 * 1000)
    assert.deepEqual((await mine(call)).reports, [])
  })

  it('leaves with its account, and its item in À traiter too', async () => {
    const { db, send, sam } = start()
    const { id } = (await (await send('Souci')).json()) as { id: number }
    const inbox = new ServerInboxStore(db)
    inbox.add({ type: 'core:bug-report', texts: {}, url: '#/server/inbox', key: bugReportKey(id) }, 0)
    db.prepare('DELETE FROM users WHERE id = ?').run(sam.id)
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM bug_reports').get() as { n: number }).n, 0)
    assert.equal(inbox.waiting(bugReportKey(id)), null)
  })
})
