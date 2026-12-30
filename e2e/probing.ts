import type { Browser, BrowserContext, Response } from '@playwright/test'

// Two of CrowdSec's rules, as a public server's proxy runs them, per address. Every device of the tests shares one
// address, as a household behind one box does.
// crowdsecurity/http-probing: each 400, 403 or 404 on a path that is not a static file goes in a bucket that holds
// each path once, leaks one every 10 s, and bans past 10.
// crowdsecurity/http-crawl-non_statics: each GET of a page that is not a static file goes in a bucket that holds each
// file name (the path's last part) once, leaks one every 0.5 s, and bans past 40.
const REFUSALS = new Set([400, 403, 404])
const PROBING = { leakMs: 10_000 }
const CRAWL = { leakMs: 500 }
// Under CrowdSec's capacities: a journey that comes near a ban fails before one. Opening the app on the tests' few
// devices at once already asks about 31 different pages, so the crawl margin is thinner.
export const MAX_PROBING = 5
export const MAX_CRAWL = 35

// A file the proxy's parser counts as static: an extension, as /assets/index.js or /favicon.ico.
const isStatic = (pathname: string) => /\.[a-z0-9]{1,5}$/i.test(pathname)

export interface Refusal {
  status: number
  method: string
  path: string
}

// A leaky bucket that holds each key once, as CrowdSec's distinct buckets do.
const leakyBucket = ({ leakMs }: { leakMs: number }) => {
  let held: string[] = []
  let lastLeak = 0
  let peak = 0
  return {
    add: (key: string, at: number) => {
      const leaked = Math.floor((at - lastLeak) / leakMs)
      if (leaked > 0) {
        held = held.slice(leaked)
        lastLeak += leaked * leakMs
      }
      if (held.length === 0) lastLeak = at
      if (!held.includes(key)) held.push(key)
      peak = Math.max(peak, held.length)
    },
    peak: () => peak
  }
}

export const probingWatch = () => {
  let origin = ''
  const probing = leakyBucket(PROBING)
  const crawl = leakyBucket(CRAWL)
  let refusals: Refusal[] = []

  const seen = (response: Response) => {
    const url = new URL(response.url())
    const method = response.request().method()
    if (url.origin !== origin || isStatic(url.pathname)) return
    if (method === 'GET' || method === 'HEAD') crawl.add(url.pathname.split('/').pop() || '/', Date.now())
    if (!REFUSALS.has(response.status())) return
    const path = `${url.pathname}${url.search}`
    refusals.push({ status: response.status(), method, path })
    probing.add(path, Date.now())
  }

  const watch = (context: BrowserContext) => context.on('response', seen)

  return {
    // Every page and context the tests open from now on, the service worker's requests included.
    attach: (browser: Browser, baseURL: string) => {
      origin = new URL(baseURL).origin
      const newContext = browser.newContext.bind(browser)
      const newPage = browser.newPage.bind(browser)
      browser.newContext = async options => {
        const context = await newContext(options)
        watch(context)
        return context
      }
      browser.newPage = async options => {
        const page = await newPage(options)
        watch(page.context())
        return page
      }
    },
    // What the last journey got refused, and the fullest each bucket has been since the tests began.
    take: () => {
      const taken = { refusals, peak: probing.peak(), crawlPeak: crawl.peak() }
      refusals = []
      return taken
    }
  }
}
