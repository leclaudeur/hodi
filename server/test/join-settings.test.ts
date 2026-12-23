import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SAM_PASSWORD, startHousehold } from './helpers/household-env.ts'

type Env = Awaited<ReturnType<typeof startHousehold>>

const invite = async (env: Env) =>
  ((await (await env.call('/codes', env.admin, 'POST', {})).json()) as { code: string }).code

const joinAs = (env: Env, code: string, extra: Record<string, unknown>) =>
  env.call('/codes/join', '', 'POST', {
    code,
    email: 'zoe@example.com',
    password: 'another-password-1',
    ageConfirmed: true,
    profile: { name: 'Zoé', color: 'science' },
    ...extra
  })

// "J'ai un code" ends as the first install does: the account's own AI, then its language and region.
describe('joining with a code, its last steps', () => {
  it('offers the AI providers with what an invitation opens', async () => {
    const env = await startHousehold()
    try {
      const code = await invite(env)
      const checked = (await (await env.call('/codes/check', '', 'POST', { code })).json()) as {
        kind: string
        providers: { id: string }[]
      }
      assert.equal(checked.kind, 'invite')
      assert.deepEqual(
        checked.providers.map(provider => provider.id),
        ['fake']
      )
    } finally {
      env.close()
    }
  })

  it('checks a key for whoever holds a valid code, and no one else', async () => {
    const env = await startHousehold()
    try {
      const code = await invite(env)
      const check = (body: unknown) => env.call('/codes/ai-check', '', 'POST', body)
      const good = await check({ code, provider: 'fake', key: 'sk-test-good1234' })
      assert.deepEqual(await good.json(), { result: 'ok' })
      const bad = await check({ code, provider: 'fake', key: 'sk-test-wrong1234' })
      assert.deepEqual(await bad.json(), { result: 'invalid' })
      const noCode = await check({ code: 'AAAAAAAA', provider: 'fake', key: 'sk-test-good1234' })
      assert.equal(noCode.status, 403)
    } finally {
      env.close()
    }
  })

  // One valid code must not let anyone test stolen keys through the server.
  it('counts each refused key as a failed try', async () => {
    const env = await startHousehold()
    try {
      const code = await invite(env)
      const check = () => env.call('/codes/ai-check', '', 'POST', { code, provider: 'fake', key: 'sk-test-wrong1234' })
      // The test's throttle allows 5 failures: the next check waits.
      for (let tries = 0; tries < 5; tries++) assert.deepEqual(await (await check()).json(), { result: 'invalid' })
      assert.equal((await check()).status, 429)
    } finally {
      env.close()
    }
  })

  it('keeps the language, the region and the key on the new account and its profile', async () => {
    const env = await startHousehold({ withUsers: true })
    try {
      const code = await invite(env)
      const joined = await joinAs(env, code, {
        language: 'fr',
        timeZone: 'Europe/Paris',
        country: 'FR',
        ai: { provider: 'fake', key: 'sk-test-good1234' }
      })
      assert.equal(joined.status, 200)
      const { profileId } = (await joined.json()) as { profileId: number }
      const account = env.accounts.byEmail('zoe@example.com')!
      assert.deepEqual([account.timeZone, account.country], ['Europe/Paris', 'FR'])
      assert.equal(env.accountAi.get(account.id)?.key, 'sk-test-good1234')
      assert.equal(env.users(profileId).preferences()?.language, 'fr')
    } finally {
      env.close()
    }
  })

  it('refuses a wrong language, region or key before the code is spent', async () => {
    const env = await startHousehold()
    try {
      const code = await invite(env)
      for (const wrong of [
        { language: 'xx' },
        { timeZone: 'Mars/Olympus' },
        { country: 'france' },
        { ai: { provider: 'fake', key: 'nope' } }
      ]) {
        assert.equal((await joinAs(env, code, wrong)).status, 400)
      }
      assert.equal(env.accounts.byEmail('zoe@example.com'), null)
      assert.equal((await joinAs(env, code, {})).status, 200)
    } finally {
      env.close()
    }
  })

  it('says at the account step whether an address already has an account, and counts each taken one apart from sign-ins', async () => {
    const env = await startHousehold()
    try {
      const code = await invite(env)
      const check = (email: string) => env.call('/codes/email', '', 'POST', { code, email })
      assert.equal((await check('zoe@example.com')).status, 204)
      const taken = await check('sam@example.com')
      assert.deepEqual([taken.status, await taken.json()], [409, { error: 'email_taken' }])
      // The test's throttle allows 5 failures: the next ones wait, as after wrong passwords.
      for (let tries = 0; tries < 4; tries++) await check('sam@example.com')
      const waiting = await check('zoe@example.com')
      assert.equal(waiting.status, 429)
      // Those checks name no account: Sam still signs in from the same device.
      const signIn = await env.call('/login', '', 'POST', { email: 'sam@example.com', password: SAM_PASSWORD })
      assert.equal(signIn.status, 204)
    } finally {
      env.close()
    }
  })
})
