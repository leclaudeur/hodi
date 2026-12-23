import { afterEach, describe, expect, it, vi } from 'vitest'
import { timeZoneCountry, timeZoneLabel, timeZoneOffset } from '../src/lib/regions.ts'

const speaks = (...languages: string[]) => vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)

describe('the country a first install guesses', () => {
  afterEach(() => vi.restoreAllMocks())

  it('follows the device’s time zone rather than its language', async () => {
    speaks('fr-BE', 'fr')
    expect(await timeZoneCountry('America/New_York')).toBe('US')
  })

  it('lets the language choose among the countries of one zone', async () => {
    speaks('nl-NL')
    expect(await timeZoneCountry('Europe/Brussels')).toBe('NL')
    speaks('fr-BE')
    expect(await timeZoneCountry('Europe/Brussels')).toBe('BE')
    speaks('en')
    expect(await timeZoneCountry('Europe/Brussels')).toBe('BE')
  })

  it('falls back on the language when the zone names no country', async () => {
    speaks('fr-BE')
    expect(await timeZoneCountry('Etc/UTC')).toBe('BE')
    speaks('en')
    expect(await timeZoneCountry('Etc/UTC')).toBeNull()
  })
})

describe('a time zone as Mon compte › Région names it', () => {
  it('reads as the list of zones reads it', () => {
    expect(timeZoneLabel('Asia/Tokyo')).toBe('Tokyo · Asia')
    expect(timeZoneLabel('America/New_York')).toBe('New York · America')
    expect(timeZoneLabel('UTC')).toBe('UTC')
  })

  it('says UTC for its offset, whatever the language', () => {
    expect(timeZoneOffset('Asia/Tokyo', new Date(Date.UTC(2026, 0, 1)))).toBe('UTC+9')
  })
})
