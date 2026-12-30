import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { createApp } from '../app.ts'
import { LoginThrottle } from '../auth/login-throttle.ts'
import { hashPassword } from '../auth/password.ts'
import type { Config } from '../config.ts'
import { AccountDataStore } from '../db/account-data.ts'
import { openDatabase } from '../db/database.ts'
import { InstallStore } from '../db/install-store.ts'
import { ProfileStore } from '../db/profile-store.ts'
import { TwoFactorStore } from '../db/two-factor-store.ts'
import { UserAccountStore } from '../db/user-account-store.ts'
import { UserDeviceStore } from '../db/user-device-store.ts'
import { parseCatalog } from '../news/catalog.ts'
import { NewsService } from '../news/news-service.ts'
import { fakeFetch } from './helpers/news.ts'

const ADMIN = { email: 'admin@example.com', password: 'le mot de passe de l’admin' }
const SAM = { email: 'sam@example.com', password: 'le mot de passe de Sam' }
const FAST = { N: 2 ** 10, r: 8, p: 1 }

// The server admin's own computer, trusted with their private profile: anyone else who signs in there must not open
// that profile, and Server with it, without the admin's password.
describe('the server admin’s profile on a trusted device that another account shares', () => {
  let baseUrl = ''
  let close = () => {}
  const clock = Date.UTC(2026, 11, 30, 12)
  const db = openDatabase(':memory:')
  const profiles = new ProfileStore(db)
  const accounts = new UserAccountStore(db)

  const call = (method: string, route: string, cookie: string, body?: unknown) =>
    fetch(`${baseUrl}/api${route}`, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  // The cookies a browser holds after a response: the ones it set replace those of the same name.
  const after_ = (cookie: string, response: Response) => {
    const jar = new Map(cookie.split('; ').map(part => [part.split('=')[0]!, part] as const))
    for (const set of response.headers.getSetCookie()) {
      const part = set.split(';')[0]!
      if (/Max-Age=0/.test(set)) jar.delete(part.split('=')[0]!)
      else jar.set(part.split('=')[0]!, part)
    }
    return [...jar.values()].filter(Boolean).join('; ')
  }
  const adminHere = async (cookie: string) =>
    (
      (await (await call('GET', '/profiles', cookie)).json()) as {
        profiles: { id: number; lock?: string; noTrust?: boolean }[]
      }
    ).profiles.find(profile => profile.id === 1)
  const lockOfAdmin = async (cookie: string) => (await adminHere(cookie))?.lock ?? null
  const signIn = async (account: { email: string; password: string }, device = '') =>
    after_(device, await call('POST', '/login', device, account))

  before(async () => {
    const webDir = mkdtempSync(path.join(tmpdir(), 'hodi-web-'))
    writeFileSync(path.join(webDir, 'index.html'), '<!doctype html><title>Hodi</title>')
    const config: Config = {
      host: '127.0.0.1',
      port: 0,
      sessionSecret: Buffer.alloc(32, 7),
      webDir,
      sourcesFile: 'unused.yml',
      databaseFile: ':memory:',
      backupDir: 'unused-backups',
      timeZone: 'UTC',
      vapid: { publicKey: 'unused', privateKey: 'unused', subject: 'mailto:test@example.com' }
    }
    new InstallStore(db).setUp({ language: 'fr', timeZone: 'UTC' }, clock)
    const admin = accounts.createServerAdmin(ADMIN.email, await hashPassword(ADMIN.password, FAST), clock)!
    accounts.linkProfile(admin.id, 1)
    accounts.setPrivateProfile(admin.id, true)
    const sam = accounts.create(SAM.email, await hashPassword(SAM.password, FAST), clock)!
    accounts.linkProfile(sam.id, profiles.create('Sam', 'tech', clock)!.id)
    const catalog = parseCatalog('topics:\n  - id: world\n    label: Monde\n    sources: []\n')
    const server = createApp(config, {
      news: new NewsService(catalog, { fetchText: fakeFetch({}).fetchText, log: () => {} }),
      profiles,
      install: new InstallStore(db),
      accounts,
      devices: new UserDeviceStore(db),
      accountData: new AccountDataStore(db),
      twoFactor: new TwoFactorStore(db, Buffer.alloc(32, 7)),
      now: () => clock,
      pinThrottle: new LoginThrottle(5, undefined, 50)
    }).listen(0)
    await new Promise(resolve => server.once('listening', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    close = () => server.close()
  })
  after(() => close())

  it('asks the admin’s password again once another account signs in there, trusted or not', async () => {
    let computer = await signIn(ADMIN)
    computer = after_(computer, await call('DELETE', '/profiles/current', computer))
    const trusted = await call('PUT', '/profiles/current', computer, { id: 1, password: ADMIN.password, trust: true })
    assert.equal(trusted.status, 200)
    computer = after_(computer, trusted)
    // Alone on it: the trusted computer opens the admin's profile at once.
    computer = after_(computer, await call('DELETE', '/profiles/current', computer))
    assert.equal(await lockOfAdmin(computer), null)
    assert.equal((await adminHere(computer))?.noTrust, undefined)
    assert.equal((await call('PUT', '/profiles/current', computer, { id: 1 })).status, 200)

    // Sam signs in on it too: the admin's profile asks its password, and nothing opens it without.
    computer = await signIn(SAM, computer)
    assert.equal(await lockOfAdmin(computer), 'password')
    // Its dialog offers no « Ne plus demander sur cet appareil »: trusting it here would undo the lock.
    assert.equal((await adminHere(computer))?.noTrust, true)
    assert.equal((await call('PUT', '/profiles/current', computer, { id: 1 })).status, 403)
    const opened = await call('PUT', '/profiles/current', computer, { id: 1, password: ADMIN.password })
    assert.equal(opened.status, 200)
  })
})
