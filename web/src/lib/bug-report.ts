import { SOURCE_URL } from '../api/setup.ts'
import { CONFIG } from './config.ts'

// What a problem report carries besides its message, all of it shown before it leaves.
export interface BugDetails {
  version: string
  browser: string
  screen: string
  language: string
  errors: string[]
}

export const SUPPORT_EMAIL = 'contact@get-hodi.com'

const MAX_ERRORS = CONFIG.bugReports.errorsKept
const ERROR_MAX_LENGTH = CONFIG.bugReports.errorMaxLength
const recent: string[] = []

// The page's last errors, kept in memory only: they go nowhere unless a report joins them.
export const watchErrors = () => {
  const keep = (text: string) => {
    recent.push(text.slice(0, ERROR_MAX_LENGTH))
    if (recent.length > MAX_ERRORS) recent.shift()
  }
  window.addEventListener('error', event => keep(event.message))
  window.addEventListener('unhandledrejection', event => keep(String(event.reason)))
}

// Most specific first: Edge's and Chrome on iOS's agents also say Chrome and Safari, Android's also says Linux.
const BROWSERS = [
  ['Edge', /Edg\w*\/(\d+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /Version\/(\d+)/]
] as const
const SYSTEMS = [
  ['Android', /Android/],
  ['iPhone', /iPhone/],
  ['iPad', /iPad/],
  ['macOS', /Mac OS X/],
  ['Windows', /Windows/],
  ['Linux', /Linux/]
] as const

// The browser and system as their names, not the whole user agent.
export const browserOf = (agent: string) => {
  const browser = BROWSERS.map(([name, pattern]) => [name, pattern.exec(agent)?.[1]] as const).find(
    ([, version]) => version
  )
  const system = SYSTEMS.find(([, pattern]) => pattern.test(agent))?.[0] ?? '?'
  return `${browser ? `${browser[0]} ${browser[1]}` : '?'} · ${system}`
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
export const titleOf = (message: string) => (message.split('\n')[0] ?? '').slice(0, TITLE_LENGTH)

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
