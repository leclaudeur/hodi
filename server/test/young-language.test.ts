import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { startHousehold } from './helpers/household-env.ts'

// A teen made by a parent opens Hodi in the parent's language, not in whatever its device's browser says.
describe('Créer un compte, the language', () => {
  let household: Awaited<ReturnType<typeof startHousehold>>
  before(async () => {
    household = await startHousehold({ withUsers: true })
  })
  after(() => household.close())

  const make = async (handle: string) => {
    const made = await household.call('/account/children', household.admin, 'POST', {
      kind: 'teen',
      name: handle,
      color: 'science',
      handle,
      password: 'un mot de passe solide'
    })
    assert.equal(made.status, 201)
    return ((await made.json()) as { profileId: number }).profileId
  }

  it("takes the server's language when the parent picked none", async () => {
    assert.equal(household.users(await make('tom')).preferences()?.language, 'fr')
  })

  it("takes the parent's own language", async () => {
    const chosen = await household.call('/me/preferences', household.admin, 'PUT', { preferences: { language: 'en' } })
    assert.equal(chosen.status, 200)
    assert.equal(household.users(await make('nina')).preferences()?.language, 'en')
  })
})
