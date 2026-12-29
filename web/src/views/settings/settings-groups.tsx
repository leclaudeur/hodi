import { catalogueHref } from '../../lib/use-hash-route.ts'
import { MINE_PART } from '../../lib/catalogue.ts'
import {
  Activity,
  Bell,
  Bug,
  ChartColumn,
  CircleUser,
  Settings2,
  EyeOff,
  History,
  Info,
  Keyboard,
  Layers,
  type LucideIcon,
  Puzzle,
  Rss,
  Send,
  Palette,
  Server
} from 'lucide-react'
import type { TFunction } from 'i18next'
import type { ComponentType, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Profile } from '../../api.ts'
import { useLimits } from '../../lib/limits.ts'
import { useMyRequests } from '../../lib/my-requests.ts'
import { useNotificationSettings } from '../../lib/notifications.ts'
import { usePreferences } from '../../lib/preferences.ts'
import { isYoung, useProfiles } from '../../lib/profiles.ts'
import { callsUsed, sourceState, useAiUsage, useSourceStatuses } from '../../lib/settings-data.ts'
import {
  HISTORY_HREF,
  SERVER_HREF,
  accountHref,
  type SettingsSection,
  pluginPageHref
} from '../../lib/use-hash-route.ts'
import PluginSlot from '../../plugins/PluginSlot.tsx'
import { menuPlugins, placePlugins } from '../../plugins/menu.ts'
import { type PluginInfo, type WebPlugin, usePlugins } from '../../plugins/registry.ts'
import { pluginName, pluginDescription } from '../../plugins/plugin-texts.ts'

export interface Entry {
  // Historique is a page of the app, not a settings section: it has its own address. A plugin's page is
  // plugin:<its id>.
  id: SettingsSection | 'history' | 'display' | 'server' | `plugin:${string}`
  href?: string
  // Opens a page outside Réglages: its line ends with the external-link icon, even though it stays in the tab.
  leaves?: boolean
  label: string
  hint: ReactNode
  icon: LucideIcon | 'ai' | ComponentType<{ size?: number }>
  // Keyboard shortcuts mean nothing on a phone.
  desktopOnly?: boolean
  // Sharing means nothing alone on the server; a young profile has no AI of its own.
  hidden?: boolean
}

export interface Group {
  id: string
  label: string
  hidden?: boolean
  entries: Entry[]
}

// What the groups' entries say right now.
interface GroupData {
  t: TFunction
  preferences: ReturnType<typeof usePreferences>
  notifications: ReturnType<typeof useNotificationSettings>
  sources: ReturnType<typeof useSourceStatuses>['value']
  usage: ReturnType<typeof useAiUsage>['value']
  household: ReturnType<typeof useProfiles>
  profile: Profile | undefined
  failing: number
  asked: number
  young: boolean
  // A young profile under a daily limit: its Général shows the time of the day.
  timed: boolean
}

// What is read, and about what.
const readingGroups = ({ t, sources, failing, asked, preferences, profile }: GroupData): Group[] => [
  {
    id: 'reading',
    label: t('settings.groups.reading'),
    entries: [
      {
        id: 'sources',
        label: t('settings.nav.sources'),
        hint: sources
          ? `${t('count.source', { count: sources.length })}${failing ? `, ${t('settings.hints.failing', { count: failing })}` : ''}${asked ? ` · ${t('requests.count', { count: asked })}` : ''}`
          : t('settings.hints.sources'),
        icon: Rss,
        // The catalogue's Mes sources; a child's stay here.
        ...(profile?.kind === 'child' ? {} : { leaves: true, href: catalogueHref(MINE_PART) })
      },
      { id: 'themes', label: t('settings.nav.themes'), hint: t('settings.hints.themes'), icon: Layers },
      {
        id: 'history',
        leaves: true,
        href: HISTORY_HREF,
        label: t('settings.reading.history'),
        hint: t('settings.hints.history'),
        icon: History
      }
    ]
  },
  {
    id: 'subjects',
    label: t('settings.groups.subjects'),
    entries: [
      {
        id: 'followed',
        label: t('settings.nav.followed'),
        hint: preferences.followedWords.length
          ? t('count.subject', { count: preferences.followedWords.length })
          : t('settings.hints.none'),
        icon: Activity
      },
      {
        id: 'muted',
        label: t('settings.nav.muted'),
        hint: preferences.mutedWords.length
          ? t('count.word', { count: preferences.mutedWords.length })
          : t('settings.hints.none'),
        icon: EyeOff
      }
    ]
  }
]

// The profile's own: itself, its stats, its account and its sharing.
const yourGroups = (data: GroupData): Group[] => {
  const { t, preferences, timed } = data
  return [
    {
      id: 'you',
      label: t('settings.groups.you'),
      entries: [
        {
          id: 'general',
          label: t('settings.nav.general'),
          hint: timed ? t('limits.meHint') : t('settings.hints.general'),
          icon: Settings2
        },
        {
          id: 'display',
          label: t('accountPage.sections.display'),
          hint: t('settings.hints.display'),
          icon: Palette,
          href: accountHref('display'),
          leaves: true
        },
        {
          id: 'stats',
          label: t('settings.nav.stats'),
          hint: t('settings.hints.stats'),
          icon: ChartColumn,
          href: accountHref('stats'),
          leaves: true
        },
        // The account and what Hodi keeps: this device's part (its session, offline reading) with the rest.
        {
          id: 'account',
          label: t('settings.nav.account'),
          hint: t('settings.hints.account'),
          icon: CircleUser,
          href: '#/account',
          leaves: true
        },
        {
          id: 'sharing',
          label: t('settings.nav.sharing'),
          hint: t(preferences.sharing ? 'settings.hints.on' : 'settings.hints.off'),
          icon: Send
        },
        aiEntry(data)
      ]
    }
  ]
}

// The line under IA et crédits: the calls of the last 24 hours, or that there is no key.
const aiHint = ({ t, usage }: GroupData) => {
  if (!usage) return t('settings.hints.ai')
  return usage.available ? t('settings.hints.callsUsed', { count: callsUsed(usage) }) : t('settings.hints.aiOff')
}

// The account's own key and its calls of the day, on Mon compte.
const aiEntry = (data: GroupData): Entry => ({
  id: 'ai',
  href: accountHref('ai'),
  leaves: true,
  label: data.t('settings.nav.ai'),
  hint: aiHint(data),
  icon: 'ai',
  // A young profile has no account, so no key.
  hidden: data.young
})

// This device, then the server and Hodi itself.
const deviceGroups = ({ t, notifications, household }: GroupData): Group[] => [
  {
    id: 'device',
    label: t('settings.groups.device'),
    entries: [
      {
        id: 'notifications',
        label: t('settings.nav.notifications'),
        hint: t(notifications.enabled ? 'settings.hints.onPlural' : 'settings.hints.offPlural'),
        icon: Bell
      },
      {
        id: 'shortcuts',
        label: t('settings.nav.shortcuts'),
        hint: t('settings.hints.shortcuts'),
        icon: Keyboard,
        desktopOnly: true
      }
    ]
  },
  {
    id: 'about',
    label: t('settings.groups.about'),
    entries: [
      // The server's admin space, for the account that runs it.
      {
        id: 'server',
        leaves: true,
        href: SERVER_HREF,
        label: t('settings.nav.server'),
        hint: t('settings.hints.server'),
        icon: Server,
        hidden: !household?.serverAdmin
      },
      { id: 'report', label: t('settings.nav.report'), hint: t('settings.hints.report'), icon: Bug },
      { id: 'about', label: t('settings.nav.about'), hint: t('settings.hints.about'), icon: Info }
    ]
  }
]

// The sections of the settings, in five groups (what is read, about what, by whom, for the young ones, here), with what each one holds right now.
export const useGroups = (onUnauthorized: () => void): Group[] => {
  const preferences = usePreferences()
  const notifications = useNotificationSettings()
  const sources = useSourceStatuses(onUnauthorized).value
  const usage = useAiUsage(onUnauthorized).value
  const household = useProfiles({ onError: () => {} })
  const profile = household?.profiles.find(entry => entry.id === household.current)
  // As the "En erreur" filter of Réglages › Sources: a hidden source's error is not this profile's concern.
  const failing =
    sources?.filter(source => sourceState(source) === 'error' && !preferences.hiddenSources.includes(source.id))
      .length ?? 0
  const { t } = useTranslation()
  // A young profile's settings are its own: the young profiles and the AI are its parents'.
  const young = profile ? isYoung(profile) : false
  const asked = useMyRequests(profile?.kind === 'teen')?.length ?? 0
  const daily = useLimits()?.limits.rules.dailyMinutes ?? null
  const timed = young && daily !== null
  const { plugins, web } = usePlugins()

  const data = { t, preferences, notifications, sources, usage, household, profile, failing, asked, young, timed }
  const groups = [...readingGroups(data), ...yourGroups(data), ...deviceGroups(data)]
  // Plugins' own pages, where their manifests place them.
  return placePlugins(groups, menuPlugins(plugins, web), ({ id }) =>
    pluginEntry(
      plugins.find(plugin => plugin.id === id)!,
      web.get(id)!
    )
  )
}

const pluginEntry = (plugin: PluginInfo, web: WebPlugin): Entry => {
  const Hint = web.menuHint
  return {
    id: `plugin:${plugin.id}`,
    href: pluginPageHref(plugin.id),
    label: pluginName(plugin),
    // Drawn by the plugin, in its slot: an error there leaves its description.
    hint: Hint ? (
      <PluginSlot id={plugin.id} component={Hint} fallback={pluginDescription(plugin)} />
    ) : (
      pluginDescription(plugin)
    ),
    icon: web.menuIcon ?? Puzzle
  }
}
