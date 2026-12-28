import { describe, expect, it } from 'vitest'
import { hostOf } from '../src/lib/source-host.ts'

describe('hostOf', () => {
  it('shows the source’s first domain', () => {
    expect(hostOf({ domains: ['epsilon.example', 'www.epsilon.example'], url: 'https://feeds.example/epsilon' })).toBe(
      'epsilon.example'
    )
  })

  it('falls back on the feed’s host', () => {
    expect(hostOf({ domains: [], url: 'https://www.kappa.example/rss.xml' })).toBe('www.kappa.example')
  })

  it('shows nothing for an address it cannot read', () => {
    expect(hostOf({ domains: [], url: 'not a url' })).toBe('')
  })
})
