import { describe, expect, it } from 'vitest'
import { type BugDetails, browserOf, githubIssueUrl, mailUrl, titleOf } from '../src/lib/bug-report.ts'

const AGENTS = {
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  chromeIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  safari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
}

const DETAILS: BugDetails = {
  version: '1.0.0-beta.16',
  browser: 'Firefox 133 · Linux',
  screen: '1440 × 900',
  language: 'fr-BE',
  errors: ['TypeError: x is undefined']
}

describe('browserOf', () => {
  it('names the browser and the system, the most specific first', () => {
    expect(browserOf(AGENTS.edge)).toBe('Edge 131 · Windows')
    expect(browserOf(AGENTS.chromeAndroid)).toBe('Chrome 131 · Android')
    expect(browserOf(AGENTS.chromeIos)).toBe('Chrome 131 · iPhone')
    expect(browserOf(AGENTS.safari)).toBe('Safari 18 · iPhone')
    expect(browserOf(AGENTS.firefox)).toBe('Firefox 133 · Linux')
    expect(browserOf(AGENTS.macSafari)).toBe('Safari 18 · macOS')
  })

  it('says ? for what it does not know', () => {
    expect(browserOf('curl/8.0')).toBe('? · ?')
  })
})

describe('titleOf', () => {
  it('takes the first line, cut to 80 characters', () => {
    expect(titleOf('La page Vidéos reste blanche\nDepuis ce matin')).toBe('La page Vidéos reste blanche')
    expect(titleOf('x'.repeat(100))).toHaveLength(80)
  })
})

describe('githubIssueUrl', () => {
  it('fills the title and the body, details included', () => {
    const url = new URL(githubIssueUrl('C++ & Rust: rien ne charge\nDétails', DETAILS))
    expect(url.pathname).toBe('/leclaudeur/hodi/issues/new')
    expect(url.searchParams.get('title')).toBe('C++ & Rust: rien ne charge')
    const body = url.searchParams.get('body')
    expect(body).toContain('C++ & Rust: rien ne charge\nDétails')
    expect(body).toContain('Hodi 1.0.0-beta.16')
    expect(body).toContain('Firefox 133 · Linux, 1440 × 900, fr-BE')
    expect(body).toContain('- TypeError: x is undefined')
  })

  it('leaves the details out when they are not joined', () => {
    const body = new URL(githubIssueUrl('Souci', null)).searchParams.get('body')
    expect(body).toBe('Souci')
  })
})

describe('mailUrl', () => {
  it('writes spaces as %20, which mail apps read, and keeps + and &', () => {
    const url = mailUrl('C++ & Rust: rien', null)
    expect(url.startsWith('mailto:contact@get-hodi.com?')).toBe(true)
    expect(url).not.toMatch(/\+/)
    expect(url).toContain('%20')
    const query = new URLSearchParams(url.split('?')[1])
    expect(query.get('subject')).toBe('Hodi: C++ & Rust: rien')
    expect(query.get('body')).toBe('C++ & Rust: rien')
  })
})
