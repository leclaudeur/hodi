import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { LoginThrottle } from '../auth/login-throttle.ts'
import { AccountLoginStore } from '../db/account-login-store.ts'
import type { openDatabase } from '../db/database.ts'
import { PluginAccountStore } from '../db/plugin-account-store.ts'
import { PluginStore } from '../db/plugin-store.ts'
import { SignInCodeStore } from '../db/sign-in-code-store.ts'
import { UserAccountStore } from '../db/user-account-store.ts'
import { accountHooks, pluginAccounts } from '../plugins/accounts.ts'
import { PLUGIN_API } from '../plugins/manifest.ts'
import { PLUGIN_SDK } from '../plugins/plugin-sdk.ts'
import { loadPlugins } from '../plugins/registry.ts'
import { TEST_TRUSTED_KEYS, signTestFolder } from './helpers/signing.ts'
import { startHousehold } from './helpers/household-env.ts'

type Env = Awaited<ReturnType<typeof startHousehold>>

// A plugin's invitation (ctx.accounts.invite), as the store keeps it: Hodi's own codes, under the server's secret.
const pluginInvite = (env: Env, email: string) =>
  new SignInCodeStore(env.db, Buffer.alloc(32, 5)).create(
    { createdBy: null, invite: { name: email, email }, madeByPlugin: 'signups' },
    Date.now()
  ).code

const join = (env: Env, code: string, email: string) =>
  env.call('/codes/join', '', 'POST', {
    code,
    email,
    password: 'another-password-1',
    ageConfirmed: true,
    profile: { name: 'Zoé', color: 'science' }
  })

// « Créer un compte » on the public site ends in the app's own « J'ai un code », with the address it checked.
describe("a plugin's invitation in « J'ai un code »", () => {
  it('starts the account step with the address, fixed', async () => {
    const env = await startHousehold()
    try {
      const code = pluginInvite(env, 'zoe@example.com')
      const checked = (await (await env.call('/codes/check', '', 'POST', { code })).json()) as Record<string, unknown>
      assert.equal(checked.kind, 'invite')
      assert.equal(checked.email, 'zoe@example.com')
      assert.equal(checked.emailLocked, true)
    } finally {
      env.close()
    }
  })

  it('makes the account with that address only', async () => {
    const env = await startHousehold()
    try {
      const code = pluginInvite(env, 'zoe@example.com')
      assert.equal((await join(env, code, 'other@example.com')).status, 400)
      assert.equal(env.accounts.byEmail('other@example.com'), null)
      // The refusal did not use the code: the right address still makes the account.
      assert.equal((await join(env, code, 'zoe@example.com')).status, 200)
      assert.notEqual(env.accounts.byEmail('zoe@example.com'), null)
    } finally {
      env.close()
    }
  })

  it("leaves a person's own invitation free to change its address", async () => {
    const env = await startHousehold()
    try {
      const made = await env.call('/codes', env.admin, 'POST', { name: 'Zoé', email: 'zoe@example.com' })
      const { code } = (await made.json()) as { code: string }
      const checked = (await (await env.call('/codes/check', '', 'POST', { code })).json()) as Record<string, unknown>
      assert.equal(checked.email, 'zoe@example.com')
      assert.equal(checked.emailLocked, false)
      assert.equal((await join(env, code, 'zoe.perso@example.com')).status, 200)
    } finally {
      env.close()
    }
  })
})

// A plugin that invites the address it is given, and writes down each account Hodi tells it it made.
const INVITER = `export default {
  migrations: ['CREATE TABLE made (account_id INTEGER)'],
  publicRoutes: {
    'POST /invite': async (request, ctx) => ({ body: await ctx.accounts.invite({ email: request.body.email }) }),
    'GET /made': async (_request, ctx) => ({ body: ctx.db.query('SELECT account_id FROM made') })
  },
  onAccountMade: async ({ accountId }, ctx) => {
    ctx.db.run('INSERT INTO made (account_id) VALUES (?)', [accountId])
  }
}`

const withInviter = async (db: ReturnType<typeof openDatabase>) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'hodi-inviter-'))
  const root = path.join(dir, 'inviter')
  mkdirSync(root)
  writeFileSync(
    path.join(root, 'plugin.json'),
    JSON.stringify({
      ...{ id: 'inviter', name: 'Inviter', version: '0.1.0', description: 'Invites.', api: PLUGIN_API },
      ...{ sdk: PLUGIN_SDK, audience: 'all', permissions: { publicRoutes: true, accounts: true } }
    })
  )
  writeFileSync(path.join(root, 'server.js'), INVITER)
  signTestFolder(root)
  const accounts = new UserAccountStore(db)
  return loadPlugins({
    dir,
    dataDir: mkdtempSync(path.join(tmpdir(), 'hodi-inviter-data-')),
    store: new PluginStore(db),
    trustedKeys: TEST_TRUSTED_KEYS,
    accounts: pluginAccounts({
      accounts,
      logins: new AccountLoginStore(db),
      made: new PluginAccountStore(db),
      hooks: accountHooks(),
      throttle: new LoginThrottle(),
      codes: new SignInCodeStore(db, Buffer.alloc(32, 5))
    })
  })
}

describe("a plugin's invitation, from ctx.accounts.invite to the account", () => {
  it('makes the account the plugin’s, tells it once, and works once', async () => {
    const env = await startHousehold({ plugins: withInviter })
    try {
      const publicCall = (method: string, route: string, body?: unknown) =>
        env.call(`/public/plugins/inviter${route}`, '', method, body)
      const { code } = (await (await publicCall('POST', '/invite', { email: 'zoe@example.com' })).json()) as {
        code: string
      }
      assert.equal((await join(env, code, 'zoe@example.com')).status, 200)
      const zoe = env.accounts.byEmail('zoe@example.com')!
      assert.equal(new PluginAccountStore(env.db).of(zoe.id)?.madeByPlugin, 'inviter')
      // Told after the answer: the hook runs in the plugin's own thread.
      for (let tries = 0; tries < 50; tries++) {
        const made = (await (await publicCall('GET', '/made')).json()) as unknown[]
        if (made.length > 0) break
        await new Promise(resolve => setTimeout(resolve, 20))
      }
      assert.deepEqual(await (await publicCall('GET', '/made')).json(), [{ account_id: zoe.id }])
      // The code is used: a second account cannot be made with it.
      const again = await join(env, code, 'zoe@example.com')
      assert.equal(again.status, 403)
      assert.deepEqual(await again.json(), { error: 'invalid_code' })
    } finally {
      env.close()
    }
  })
})
