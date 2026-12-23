import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { openDatabase } from '../db/database.ts'
import { ServerPeopleStore } from '../db/server-people-store.ts'
import { UserAccountStore } from '../db/user-account-store.ts'
import { UserDeviceStore } from '../db/user-device-store.ts'

const NOW = Date.UTC(2026, 11, 23, 18)
const DAY = 24 * 60 * 60 * 1000

// Serveur › Comptes › « Dernière connexion »: the last time the account signed in or read, kept once it signs out.
describe('an account’s last sign-in', () => {
  it('is kept on the account once it signs out of every device', () => {
    const db = openDatabase(':memory:')
    const accounts = new UserAccountStore(db)
    const devices = new UserDeviceStore(db)
    const people = new ServerPeopleStore(db)
    const blaise = accounts.create('blaise@example.com', 'hash', NOW)!
    const lastSeen = () => people.accounts().find(account => account.id === blaise.id)?.lastSeenAt
    assert.equal(lastSeen(), null)
    const phone = devices.create(blaise.id, 'phone', NOW)
    assert.equal(lastSeen(), NOW)
    devices.touch(phone, NOW + DAY)
    assert.equal(lastSeen(), NOW + DAY)
    devices.delete(blaise.id, phone.id)
    assert.equal(lastSeen(), NOW + DAY)
  })
})
