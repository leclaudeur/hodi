import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SignInCodeStore } from '../db/sign-in-code-store.ts'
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
