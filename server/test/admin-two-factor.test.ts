import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { Secret, TOTP } from 'otpauth'
import { createApp } from '../app.ts'
import { LoginThrottle } from '../auth/login-throttle.ts'
import type { Config } from '../config.ts'
import { AccountDataStore } from '../db/account-data.ts'
import { openDatabase } from '../db/database.ts'
import { InstallStore } from '../db/install-store.ts'
import { PluginStore } from '../db/plugin-store.ts'
import { ProfileStore } from '../db/profile-store.ts'
import { TwoFactorStore } from '../db/two-factor-store.ts'
import { UserAccountStore } from '../db/user-account-store.ts'
import { UserDeviceStore } from '../db/user-device-store.ts'
import { parseCatalog } from '../news/catalog.ts'
import { NewsService } from '../news/news-service.ts'
import { PLUGIN_API } from '../plugins/manifest.ts'
import { PLUGIN_SDK } from '../plugins/plugin-sdk.ts'
import { loadPlugins } from '../plugins/registry.ts'
import { fakeFetch } from './helpers/news.ts'

const PASSWORD = 'une phrase de passe assez longue'

const cookiesFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map(cookie => cookie.split(';')[0])
    .join('; ')

// A fresh install with one plugin, whose server admin has just made their account.
const start = async () => {
  const db = openDatabase(':memory:')
  const dir = mkdtempSync(path.join(tmpdir(), 'hodi-plugins-'))
  mkdirSync(path.join(dir, 'hello'))
  const manifest = {
    id: 'hello',
    name: 'Bonjour',
    version: '0.1.0',
    description: 'Dit bonjour.',
    api: PLUGIN_API,
    sdk: PLUGIN_SDK
  }
  writeFileSync(path.join(dir, 'hello', 'plugin.json'), JSON.stringify(manifest))
  const plugins = await loadPlugins({
    dir,
    dataDir: mkdtempSync(path.join(tmpdir(), 'hodi-plugin-data-')),
    trustedKeys: [],
    store: new PluginStore(db),
    log: () => {}
  })
  const webDir = mkdtempSync(path.join(tmpdir(), 'hodi-web-'))
  writeFileSync(path.join(webDir, 'index.html'), '<!doctype html><title>Hodi</title>')
  const config: Config = {
    host: '127.0.0.1',
    port: 0,
    sessionSecret: Buffer.alloc(32, 6),
    webDir,
    sourcesFile: 'unused.yml',
    databaseFile: ':memory:',
    backupDir: 'unused-backups',
    timeZone: 'UTC',
    vapid: { publicKey: 'unused', privateKey: 'unused', subject: 'mailto:test@example.com' }
  }
  const catalog = parseCatalog('topics:\n  - id: monde\n    label: Monde\n    sources: []\n')
  const server = createApp(config, {
    news: new NewsService(catalog, { fetchText: fakeFetch({}).fetchText, log: () => {} }),
    profiles: new ProfileStore(db),
    install: new InstallStore(db),
    accounts: new UserAccountStore(db),
    devices: new UserDeviceStore(db),
    accountData: new AccountDataStore(db),
    twoFactor: new TwoFactorStore(db, config.sessionSecret),
    throttle: new LoginThrottle(5, 60_000),
    plugins
  }).listen(0)
  await new Promise(resolve => server.once('listening', resolve))
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const call = (url: string, cookie: string, method = 'GET', body?: unknown) =>
    fetch(`${baseUrl}/api${url}`, {
      method,
      headers: { cookie, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  const account = await call('/setup/account', '', 'POST', { email: 'antho@example.com', password: PASSWORD })
  assert.equal(account.status, 204)
  return { call, session: cookiesFrom(account), close: () => server.close() }
}

type Env = Awaited<ReturnType<typeof start>>

const turnOn = async ({ call, session }: Env) => {
  const started = await call('/account/two-factor', session, 'POST', { password: PASSWORD })
  const body = (await started.json()) as { secret: string }
  assert.equal(started.status, 200, JSON.stringify(body))
  const { secret } = body
  const code = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 }).generate()
  assert.equal((await call('/account/two-factor', session, 'PUT', { code })).status, 200)
}

const refused = async (response: Response) => [response.status, await response.json()]
const CLOSED = [403, { error: 'two_factor_setup' }]

// Every admin route, /server's and the plugins' alike, is closed to a server admin without « Validation en deux
// étapes »: in the middle of the setup, and after it.
describe('the server admin without two-step validation', () => {
  it('reaches no admin route in the middle of the setup, until they turn it on', async () => {
    const env = await start()
    try {
      assert.deepEqual(await refused(await env.call('/server/plugins/hello/anything', env.session)), CLOSED)
      assert.deepEqual(await refused(await env.call('/plugins/hello', env.session, 'PATCH', {})), CLOSED)
      // The list stays open: it is everyone's, and the setup's « Plugins trouvés » reads it.
      assert.equal((await env.call('/plugins', env.session)).status, 200)

      await turnOn(env)
      assert.equal((await env.call('/server/plugins/hello/anything', env.session)).status, 404)
      assert.equal((await env.call('/plugins/hello', env.session, 'PATCH', {})).status, 200)
    } finally {
      env.close()
    }
  })

  it('reaches no plugin admin route once the setup is over either', async () => {
    const env = await start()
    try {
      const done = await env.call('/setup', env.session, 'POST', {
        name: 'Chez nous',
        profile: { name: 'Antho', color: 'tech' },
        timeZone: 'Europe/Brussels',
        ai: null
      })
      assert.equal(done.status, 200)
      const session = [env.session, cookiesFrom(done)].filter(Boolean).join('; ')
      assert.deepEqual(await refused(await env.call('/plugins/hello', session, 'PATCH', { enabled: false })), CLOSED)
      assert.deepEqual(await refused(await env.call('/server/plugins/hello/anything', session)), CLOSED)
      assert.equal((await env.call('/plugins', session)).status, 200)
    } finally {
      env.close()
    }
  })
})
