import { useEffect, useState } from 'react'
import { RENAMED_TOPICS } from './renamed-topics.ts'

// Hash routes keep the back button working without any server-side routing. Addresses are in English:
// #/ (À la une), #/belgium (a topic, by its id), #/article/<id> (the reader), #/videos/<id> (videos and podcasts),
// #/saved (saved articles), #/search/<words> (search), #/followed (followed subjects), #/shares (sent by the household),
// #/settings/<section>[/<item>] (settings; #/settings/requests/<id>, a teen's request), #/summary (Résumé du jour),
// #/stories/<topic> (À la une, as stories), #/history (the last 7 days' reading), #/profiles ("Qui lit ?"),
// #/account/<part> (Mon compte), #/catalogue/<topic> (the server's sources), #/server/<section>[/<item>] (the server's admin space; #/server/plugin/<id>/<section>[/<path>], a plugin's section).
// The French addresses of earlier versions still open: see LEGACY_PATHS and RENAMED_TOPICS.
export type Route =
  | { name: 'frontPage' }
  | { name: 'topic'; topicId: string }
  | { name: 'article'; articleId: string }
  // itemId null: the list alone (phone), nothing open yet (computer).
  | { name: 'listen'; itemId: string | null }
  | { name: 'saved' }
  | { name: 'search'; query: string }
  | { name: 'followed' }
  | { name: 'shares' }
  // section null: the list of sections (phone), the first one (computer). item: one thing of the section
  // (#/settings/plugin/<id>, a plugin's page). path: what follows it, a plugin's own screens under its page
  // (#/settings/plugin/<id>/<path>).
  | { name: 'settings'; section: SettingsSection | null; item?: string; path?: string }
  | { name: 'dailySummary' }
  | { name: 'story'; topicId: string }
  | { name: 'history' }
  | { name: 'profiles' }
  // Mon compte, a page of its own with its sections (#/account/<part>). part null: its first one. item: one thing
  // of the part (#/account/children/<id>, a young one's card for its parents).
  | { name: 'account'; part: AccountPart | null; item?: string }
  // The catalogue, a page of its own: a topic's id, or Mes sources, Nouveautés, the requests. part null: the first
  // one. item: one request of the requests (#/catalogue/requests/<id>, a teen's request for its parents).
  | { name: 'catalogue'; part: string | null; item?: string }
  // The server's admin space. section null: the list of its sections (phone), the first one (computer). item: one
  // thing of the section (#/server/plugins/<id>, a plugin's page). plugin: one of a plugin's own sections of the space,
  // and its screens under it.
  | {
      name: 'server'
      section: ServerSection | null
      item?: string
      plugin?: { id: string; section: string; path: string }
    }

// Mon compte's sections, in their order in its sidebar.
export const ACCOUNT_PARTS = ['profile', 'display', 'children', 'sign-in', 'region', 'ai', 'stats', 'data'] as const
export type AccountPart = (typeof ACCOUNT_PARTS)[number]
// The obvious other names of a page, typed or in an old guide, open it rather than a default one.
const ACCOUNT_ALIASES: Record<string, AccountPart> = { statistics: 'stats' }
const accountPartOf = (value: string): AccountPart | null =>
  ACCOUNT_PARTS.includes(value as AccountPart) ? (value as AccountPart) : (ACCOUNT_ALIASES[value] ?? null)
export const accountHref = (part: AccountPart, item?: string) => `#/account/${part}${item ? `/${item}` : ''}`

// The server's sections, in their order in its sidebar. Each comes with its page.
export const SERVER_SECTIONS = [
  'overview',
  'inbox',
  'accounts',
  'blocks',
  'general',
  'content',
  'backups',
  'mail',
  'notifications',
  'plugins'
] as const
export type ServerSection = (typeof SERVER_SECTIONS)[number]
// Other names a section answers to: its menu item's (Alertes) among them.
const SERVER_ALIASES: Record<string, (typeof SERVER_SECTIONS)[number]> = { todo: 'inbox', alerts: 'notifications' }
const serverSectionOf = (slug: string) =>
  SERVER_SECTIONS.find(section => section === slug) ?? SERVER_ALIASES[slug] ?? null

export const SETTINGS_SECTIONS = [
  'sources',
  'themes',
  'followed',
  'muted',
  'notifications',
  'general',
  'stats',
  'sharing',
  'ai',
  'plugin',
  'account',
  'shortcuts',
  'report',
  'about'
] as const
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

// The section names in the address.
const SECTION_SLUGS: Record<SettingsSection, string> = {
  themes: 'topics',
  sources: 'sources',
  followed: 'followed',
  muted: 'muted',
  notifications: 'notifications',
  general: 'general',
  stats: 'stats',
  ai: 'ai',
  plugin: 'plugin',
  sharing: 'sharing',
  account: 'account',
  shortcuts: 'shortcuts',
  report: 'report',
  about: 'about'
}

const sectionOf = (slug: string) => SETTINGS_SECTIONS.find(section => SECTION_SLUGS[section] === slug) ?? null

// The French addresses of earlier versions, by their first part (then, for Réglages, their section). Bookmarks,
// links shared before the change and push notifications already sent still carry them.
const LEGACY_PATHS = new Map<string, string>(
  Object.entries({
    ecouter: 'videos',
    'plus-tard': 'saved',
    recherche: 'search',
    reglages: 'settings',
    suivis: 'followed',
    partages: 'shares',
    resume: 'summary',
    historique: 'history',
    profils: 'profiles',
    une: 'stories'
  })
)
const LEGACY_SECTIONS = new Map<string, string>(
  Object.entries({
    lecture: 'reading',
    themes: 'topics',
    suivis: 'followed',
    masques: 'muted',
    moi: 'general',
    ia: 'ai',
    foyer: 'household',
    profils: 'profiles',
    partage: 'sharing',
    compte: 'account',
    raccourcis: 'shortcuts',
    'a-propos': 'about',
    demandes: 'requests'
  })
)

// The English address for a French one, or the address itself when it has nothing to translate. Every part but the
// translated names stays as it is, still encoded, so a search with a slash or an accent survives.
export const englishHash = (hash: string) => {
  const parts = hash.replace(/^#\/?/, '').split('/')
  const [first = '', second = ''] = parts
  const path = LEGACY_PATHS.get(first)
  if (path) {
    parts[0] = path
    if (path === 'settings' && second) parts[1] = LEGACY_SECTIONS.get(second) ?? second
    if (path === 'stories' && second) parts[1] = RENAMED_TOPICS.get(second) ?? second
  } else if (RENAMED_TOPICS.has(first)) parts[0] = RENAMED_TOPICS.get(first) ?? first
  else if (first === 'stories' && RENAMED_TOPICS.has(second)) parts[1] = RENAMED_TOPICS.get(second) ?? second
  else return hash
  return `#/${parts.join('/')}`
}

// Addresses whose first part alone names the screen.
const SIMPLE_ROUTES = new Map<string, () => Route>([
  ['sources', () => ({ name: 'settings', section: 'sources' })],
  ['saved', () => ({ name: 'saved' })],
  ['followed', () => ({ name: 'followed' })],
  ['shares', () => ({ name: 'shares' })],
  ['shared', () => ({ name: 'shares' })],
  // The statistics are Mon compte's now.
  ['stats', () => ({ name: 'account', part: 'stats' })],
  ['summary', () => ({ name: 'dailySummary' })],
  ['history', () => ({ name: 'history' })],
  ['profiles', () => ({ name: 'profiles' })]
])

// Réglages' sections that are Mon compte's now. Lecture et affichage went: the theme and the text's size follow the
// account, in Mon compte › Affichage.
const MOVED_TO_ACCOUNT = new Map<string, AccountPart>([
  ['stats', 'stats'],
  ['ai', 'ai'],
  ['reading', 'display']
])

const settingsRoute = (second: string, third: string, path: string): Route => {
  // A teen's request, from a notification sent before the requests moved to the catalogue.
  if (second === 'requests' && /^\d+$/.test(third)) return { name: 'catalogue', part: 'requests', item: third }
  // Réglages › Plugins went: its list is Serveur › Plugins now, and a plugin's page for profiles is its own entry.
  if (second === 'plugins')
    return third ? { name: 'settings', section: 'plugin', item: third } : { name: 'settings', section: null }
  // Réglages › Mon compte opens the account's own page.
  if (second === 'account') return { name: 'account', part: accountPartOf(third) }
  // Réglages › Ados et enfants went: the young ones are their parents' Mon compte › Mes enfants.
  if (second === 'profiles') return { name: 'account', part: 'children', ...(third ? { item: third } : {}) }
  const moved = MOVED_TO_ACCOUNT.get(second)
  if (moved) return { name: 'account', part: moved }
  // Réglages › Foyer went: what held for everyone is in Serveur › Général, its admin's.
  if (second === 'household') return { name: 'server', section: 'general' }
  // Mon profil became Général: its name and photo moved to Mon compte.
  if (second === 'me') return { name: 'settings', section: 'general' }
  return {
    name: 'settings',
    section: sectionOf(second),
    ...(third ? { item: third } : {}),
    ...(third && path ? { path } : {})
  }
}

const serverRoute = (parts: string[]): Route => {
  const [, second = '', third = ''] = parts
  // Serveur › Foyers went: the server has its accounts, in one space.
  if (second === 'households') return { name: 'server', section: 'accounts' }
  if (second === 'plugin' && third && parts[3])
    return { name: 'server', section: null, plugin: { id: third, section: parts[3], path: parts.slice(4).join('/') } }
  return { name: 'server', section: serverSectionOf(second), ...(third ? { item: third } : {}) }
}

const catalogueRoute = (part: string, item: string): Route => ({
  name: 'catalogue',
  part: part || null,
  ...(item ? { item } : {})
})

export const parseRoute = (hash: string): Route => {
  const parts = englishHash(hash).replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  const [first = '', second = '', third = ''] = parts

  if (!first) return { name: 'frontPage' }
  if (first === 'article' && second) return { name: 'article', articleId: second }
  if (first === 'videos') return { name: 'listen', itemId: second || null }
  if (first === 'search') return { name: 'search', query: second }
  if (first === 'settings') return settingsRoute(second, third, parts.slice(3).join('/'))
  if (first === 'server') return serverRoute(parts)
  // The site's « Mon compte » link (get-hodi.com/account) too, whether the account reads in a household or not.
  if (first === 'account') return { name: 'account', part: accountPartOf(second), ...(third ? { item: third } : {}) }
  if (first === 'catalogue') return catalogueRoute(second, third)
  const simple = SIMPLE_ROUTES.get(first)
  if (simple) return simple()
  if (first === 'stories' && second) return { name: 'story', topicId: second }

  return { name: 'topic', topicId: first }
}

export const topicHref = (topicId: string) => `#/${encodeURIComponent(topicId)}`
export const articleHref = (articleId: string) => `#/article/${encodeURIComponent(articleId)}`
export const FRONT_PAGE_HREF = '#/'
export const LISTEN_HREF = '#/videos'
export const watchHref = (itemId: string) => `#/videos/${encodeURIComponent(itemId)}`
export const SAVED_HREF = '#/saved'
export const searchHref = (query = '') => `#/search/${encodeURIComponent(query)}`
export const SETTINGS_HREF = '#/settings'
export const settingsHref = (section: SettingsSection) => `#/settings/${SECTION_SLUGS[section]}`
export const requestHref = (id: number) => `#/catalogue/requests/${id}`
// A young one's card, for its parents: under Mon compte › Mes enfants.
export const youngProfileHref = (id: number) => accountHref('children', String(id))
// A plugin's own page, the entry its manifest places in Réglages, or one of its screens under it (path 'week/3').
export const pluginPageHref = (id: string, path = '') =>
  `${settingsHref('plugin')}/${encodeURIComponent(id)}${path ? `/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`
export const catalogueHref = (part?: string) => (part ? `#/catalogue/${encodeURIComponent(part)}` : '#/catalogue')
export const SERVER_HREF = '#/server'
export const serverHref = (section: ServerSection) => `${SERVER_HREF}/${section}`
// A plugin's page in Serveur › Plugins, where its admin turns it on and off, sets it and removes it.
export const serverPluginHref = (id: string) => `${serverHref('plugins')}/${encodeURIComponent(id)}`
// One of a plugin's own sections of the server's space, or one of its screens under it (path 'week/3').
export const serverPluginPageHref = (id: string, section: string, path = '') =>
  `${SERVER_HREF}/plugin/${encodeURIComponent(id)}/${encodeURIComponent(section)}${path ? `/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`
export const FOLLOWED_HREF = '#/followed'
export const SHARES_HREF = '#/shares'
export const DAILY_SUMMARY_HREF = '#/summary'
export const HISTORY_HREF = '#/history'
// On a computer the article open stays beside the next list: this event closes it.
export const CLOSE_READER = 'hodi:close-reader'
export const PROFILES_HREF = '#/profiles'
export const storyHref = (topicId: string) => `#/stories/${encodeURIComponent(topicId)}`

// An old French address is replaced by its English one in place, so the back button never returns to it.
const readRoute = () => {
  const english = englishHash(window.location.hash)
  if (english !== window.location.hash) window.history.replaceState(window.history.state, '', english)
  return parseRoute(english)
}

export const useHashRoute = () => {
  const [route, setRoute] = useState(() => readRoute())

  useEffect(() => {
    const handleChange = () => setRoute(readRoute())

    window.addEventListener('hashchange', handleChange)
    return () => window.removeEventListener('hashchange', handleChange)
  }, [])

  return route
}
