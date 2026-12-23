import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LoginThrottle, clientKey, signInKey } from '../auth/login-throttle.ts'

describe('login throttle', () => {
  it('blocks after the maximum number of failures', () => {
    const throttle = new LoginThrottle(3, 60_000)

    for (const time of [0, 1_000, 2_000]) {
      assert.deepEqual(throttle.check(time), { allowed: true })
      throttle.recordFailure(time)
    }

    assert.deepEqual(throttle.check(3_000), { allowed: false, retryAfterSeconds: 57 })
  })

  it('allows attempts again once old failures leave the window', () => {
    const throttle = new LoginThrottle(2, 60_000)

    throttle.recordFailure(0)
    throttle.recordFailure(10_000)

    assert.equal(throttle.check(59_999).allowed, false)
    assert.equal(throttle.check(60_000).allowed, true)
  })

  it('counts each client apart', () => {
    const throttle = new LoginThrottle(2, 60_000)

    throttle.recordFailure(0, '203.0.113.1')
    throttle.recordFailure(1_000, '203.0.113.1')

    assert.equal(throttle.check(2_000, '203.0.113.1').allowed, false)
    assert.deepEqual(throttle.check(2_000, '198.51.100.7'), { allowed: true })
  })

  it('still caps failures spread over many clients', () => {
    const throttle = new LoginThrottle(2, 60_000, 4)

    for (const [index, client] of ['a', 'b', 'c', 'd'].entries()) throttle.recordFailure(index * 1_000, client)

    assert.deepEqual(throttle.check(5_000, 'e'), { allowed: false, retryAfterSeconds: 55 })
    assert.equal(throttle.check(60_000, 'e').allowed, true)
  })

  // One IPv6 connection holds a whole /64: each of its addresses getting ten tries would be no limit at all.
  it('counts an IPv6 client by its /64', () => {
    const throttle = new LoginThrottle(2, 60_000)

    throttle.recordFailure(0, '2001:db8:1:2::1')
    throttle.recordFailure(1_000, '2001:db8:1:2:ffff:ffff:ffff:ffff')

    assert.equal(throttle.check(2_000, '2001:db8:1:2:abcd::9').allowed, false)
    assert.deepEqual(throttle.check(2_000, '2001:db8:1:3::1'), { allowed: true })
  })

  it('names a client by its /64, an IPv4 address mapped in IPv6 by itself', () => {
    assert.equal(clientKey('2001:db8:1:2::1'), clientKey('2001:0db8:0001:0002:0000:0000:0000:0042'))
    assert.notEqual(clientKey('2001:db8:1:2::1'), clientKey('2001:db8:1:3::1'))
    assert.equal(clientKey('::ffff:203.0.113.7'), '203.0.113.7')
    assert.equal(clientKey('203.0.113.7'), '203.0.113.7')
    assert.equal(clientKey(''), '')
  })

  it('counts a sign-in against its account, apart from tries that name none', () => {
    const throttle = new LoginThrottle(2, 60_000)

    throttle.recordFailure(0, '203.0.113.1')
    throttle.recordFailure(1_000, '203.0.113.1')

    assert.equal(throttle.check(2_000, '203.0.113.1').allowed, false)
    assert.deepEqual(throttle.check(2_000, '203.0.113.1', 'id 1'), { allowed: true })
  })

  // A household shares one address: one person typing a wrong password must not lock the others out.
  it("leaves another account on the same network free, up to the network's own limit", () => {
    const throttle = new LoginThrottle(2, 60_000, 100, { perNetwork: 3, perAccount: 10 })

    throttle.recordFailure(0, '203.0.113.1', 'id 1')
    throttle.recordFailure(1_000, '203.0.113.1', 'id 1')

    assert.equal(throttle.check(2_000, '203.0.113.1', 'id 1').allowed, false)
    assert.deepEqual(throttle.check(2_000, '203.0.113.1', 'id 2'), { allowed: true })

    throttle.recordFailure(2_000, '203.0.113.1', 'id 2')
    assert.deepEqual(throttle.check(3_000, '203.0.113.1', 'id 3'), { allowed: false, retryAfterSeconds: 57 })
    assert.deepEqual(throttle.check(3_000, '198.51.100.7', 'id 3'), { allowed: true })
  })

  it('caps one account across many networks, and only that account', () => {
    const throttle = new LoginThrottle(2, 60_000, 100, { perNetwork: 2, perAccount: 3 })

    for (const [index, client] of ['a', 'b', 'c'].entries()) throttle.recordFailure(index * 1_000, client, 'id 1')

    assert.equal(throttle.check(3_000, 'd', 'id 1').allowed, false)
    assert.deepEqual(throttle.check(3_000, 'd', 'id 2'), { allowed: true })
  })

  // Failing on purpose from many addresses must not lock everyone out of signing in.
  it('never blocks every sign-in on the server', () => {
    const throttle = new LoginThrottle(2, 60_000, 4)

    for (let index = 0; index < 50; index++) throttle.recordFailure(index, `198.51.100.${index}`, `id ${index}`)

    assert.deepEqual(throttle.check(100, '203.0.113.9', 'id 999'), { allowed: true })
  })

  // Junk logins fill the remembered devices; a real account's count must not be forgotten to make room for them.
  it('keeps counting an account however many unknown logins fail', () => {
    const throttle = new LoginThrottle(2, 60_000, 4, { perNetwork: 2, perAccount: 3, tracked: 20 })
    for (const network of ['a', 'b', 'c']) throttle.recordFailure(1, network, 'id 1')

    for (let index = 0; index < 100; index++)
      throttle.recordFailure(2, `junk ${index}`, `login nobody${index}@example.test`)

    assert.equal(throttle.check(3, 'd', 'id 1').allowed, false)
  })

  it('counts a sign-in by its account id, or by the login typed when no account has it', () => {
    assert.equal(signInKey({ id: 7 }, 'whatever'), 'id 7')
    assert.equal(signInKey(null, '  Zoe@Example.com '), 'login zoe@example.com')
    assert.equal(signInKey(undefined), 'login ')
  })
})
