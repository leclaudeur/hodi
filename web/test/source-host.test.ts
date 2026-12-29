import { describe, expect, it } from 'vitest'
import { siteOf } from '../src/lib/source-host.ts'

describe('siteOf', () => {
  it('opens the source’s first domain', () => {
    expect(siteOf({ domains: ['epsilon.example', 'www.epsilon.example'], url: 'https://feeds.example/epsilon' })).toBe(
      'https://epsilon.example/'
    )
  })

  it('falls back on the feed’s site', () => {
    expect(siteOf({ domains: [], url: 'https://www.kappa.example/rss.xml' })).toBe('https://www.kappa.example/')
  })

  it('opens nothing for an address it cannot read', () => {
    expect(siteOf({ domains: [], url: 'not a url' })).toBe('')
  })

  it('opens nothing but a web address', () => {
    expect(siteOf({ domains: [], url: 'javascript:alert(1)' })).toBe('')
    expect(siteOf({ domains: [], url: 'data:text/html,hi' })).toBe('')
  })
})
