import { SOURCE_URL } from '../api.ts'

// What a problem report carries besides its message, all of it shown before it leaves.
export interface BugDetails {
  version: string
  browser: string
  screen: string
  language: string
  errors: string[]
}

export const SUPPORT_EMAIL = 'contact@get-hodi.com'

const MAX_ERRORS = 5
const recent: string[] = []

// The page's last errors, kept in memory only: they go nowhere unless a report joins them.
export const watchErrors = () => {
  const keep = (text: string) => {
    recent.push(text.slice(0, 300))
    if (recent.length > MAX_ERRORS) recent.shift()
  }
  window.addEventListener('error', event => keep(event.message))
  window.addEventListener('unhandledrejection', event => keep(String(event.reason)))
}

// The browser and system as their names, not the whole user agent.
const browserOf = (agent: string) => {
  const browser = /(Edg|Firefox|Chrome|Version)\/(\d+)/.exec(agent)
  const name = { Edg: 'Edge', Firefox: 'Firefox', Chrome: 'Chrome', Version: 'Safari' }[browser?.[1] ?? ''] ?? '?'
  const system = /Android|iPhone|iPad|Mac OS X|Windows|Linux/.exec(agent)?.[0].replace('Mac OS X', 'macOS') ?? '?'
  return `${name} ${browser?.[2] ?? ''} · ${system}`.replace('  ', ' ')
}

export const bugDetails = (): BugDetails => ({
  version: __APP_VERSION__,
  browser: browserOf(navigator.userAgent),
  screen: `${window.innerWidth} × ${window.innerHeight}`,
  language: navigator.language,
  errors: [...recent]
})

const bodyOf = (message: string, details: BugDetails | null) =>
  [
    message,
    ...(details
      ? [
          '',
          '---',
          `Hodi ${details.version}`,
          `${details.browser}, ${details.screen}, ${details.language}`,
          ...details.errors.map(error => `- ${error}`)
        ]
      : [])
  ].join('\n')

// A new issue on Hodi's repository, filled in: its first line is the title.
const TITLE_LENGTH = 80
const titleOf = (message: string) => (message.split('\n')[0] ?? '').slice(0, TITLE_LENGTH)

export const githubIssueUrl = (message: string, details: BugDetails | null) => {
  const title = titleOf(message)
  const query = new URLSearchParams({ title, body: bodyOf(message, details) })
  return `${SOURCE_URL}/issues/new?${query.toString()}`
}

export const mailUrl = (message: string, details: BugDetails | null) => {
  const query = new URLSearchParams({
    subject: `Hodi: ${titleOf(message)}`,
    body: bodyOf(message, details)
  })
  return `mailto:${SUPPORT_EMAIL}?${query.toString().replaceAll('+', '%20')}`
}
