import type express from 'express'
import { profileCookie, profileToken } from '../auth/session.ts'
import { accountRoutes } from '../http/account-routes.ts'
import { codeRoutes } from '../http/code-routes.ts'
import type { InvitationMail } from '../http/invitation-routes.ts'
import { profileDeviceRoutes } from '../http/profile-device-routes.ts'
import { profileRoutes } from '../http/profile-routes.ts'
import { sharePeople } from '../http/share-people.ts'
import { sessionRoutes } from '../http/session-routes.ts'
import { sourceRequestMeRoutes, sourceRequestRoutes } from '../http/source-request-routes.ts'
import { youngAccountRoutes } from '../http/young-account-routes.ts'
import { youthGate, youthMeRoutes, youthProfileRoutes } from '../http/youth-routes.ts'
import { textsIn } from '../i18n.ts'
import { isLanguage } from '../../shared/i18n.ts'
import { youngHereOf } from '../http/profile-guard.ts'
import type { Wiring } from './wiring.ts'

// Réglages › Compte et données.
const mountAccount = (api: express.Router, wiring: Wiring) => {
  const { options, config, session, profileHooks } = wiring
  const { accounts, devices, accountData, profiles, throttle, now, plugins, twoFactor, handles } = options
  if (!accounts || !devices || !accountData) return
  if (profiles)
    api.use(
      '/account/children',
      youngAccountRoutes({
        accounts,
        profiles,
        young: accounts.young,
        sessionOf: session.sessionOf,
        checkProof: wiring.checkProof,
        now,
        onCreate: profileHooks.created,
        inherit: (child, parent) => {
          const own = options.users?.(parent).preferences()?.language
          const language = isLanguage(own) ? own : options.install.get().language
          options.users?.(child).setPreferences({ language }, now())
        },
        onDeleteProfile: id => profileHooks.deleted(id),
        onAccountDeleted: id => plugins?.accountDeleted(id)
      })
    )
  api.use(
    '/account',
    accountRoutes({
      data: accountData,
      accounts,
      devices,
      profiles,
      install: options.install,
      defaultTimeZone: config.timeZone,
      accountAi: options.accountAi,
      providers: options.aiProviders,
      sessionOf: session.sessionOf,
      cookieForDevice: session.cookieForDevice,
      cookieWithout: session.cookieWithout,
      profileCookieFor: id => profileCookie(profileToken(id, profiles?.lock(id)?.version ?? 0, config.sessionSecret)),
      throttle,
      now,
      onDeleteProfile: id => profileHooks.deleted(id),
      onAccountDeleted: id => plugins?.accountDeleted(id),
      pluginCopies: plugins ? who => plugins.exportData(who) : undefined,
      twoFactor,
      handles
    })
  )
}

const mountProfiles = (api: express.Router, wiring: Wiring) => {
  const { profiles, devices, youth, users, accounts, pinThrottle, now, twoFactor } = wiring.options
  if (!profiles) return
  const people = users ? sharePeople({ users, profiles, accounts }) : null
  const knows = (profileId: number, otherId: number) => {
    const [me, other] = [profiles.find(profileId), profiles.find(otherId)]
    return people !== null && me !== null && other !== null && people.knows(me, other)
  }
  api.use('/profiles', profileDeviceRoutes({ profiles, accounts, accountDevices: devices }))
  api.use(
    '/profiles',
    profileRoutes({
      profiles,
      now,
      secret: wiring.config.sessionSecret,
      pinThrottle,
      accounts,
      signedInHere: request => wiring.session.sessionsOf(request).map(session => session.account.id),
      youngHere: request => youngHereOf(wiring.session.sessionsOf(request), accounts, devices),
      youngOpened: request => {
        for (const { account, device } of wiring.session.sessionsOf(request))
          if (device && !device.youngHere) devices?.markYoungHere(account.id, device.id)
      },
      trust: wiring.trust ?? undefined,
      twoFactor,
      onCreate: wiring.profileHooks.created,
      onChange: profile => wiring.youthSources?.start(profile),
      onDelete: wiring.profileHooks.deleted,
      knows
    })
  )
  if (youth) {
    api.use(
      '/profiles',
      youthProfileRoutes({ youth, sources: wiring.youthSources ?? undefined, profiles, users, accounts, now })
    )
  }
}

// "Demander une source": a teen asks, its parents answer in Réglages ("Demandes").
const mountSourceRequests = (api: express.Router, { options, youthSources }: Wiring) => {
  const { youth, profiles, sources, news, install, alerts, accounts, now } = options
  if (!youth || !youthSources || !profiles || !sources) return
  const parentProfilesOf = (profileId: number) => {
    const young = accounts?.ofProfile(profileId)
    const parents = young ? accounts!.young.invitations.parentsOf(young.id) : []
    return parents.map(parentId => accounts!.profileOf(parentId)).filter(id => typeof id === 'number')
  }
  api.use(
    '/me',
    sourceRequestMeRoutes({
      youth,
      // A teen does not ask for a site the server's admin blocked.
      find: async link => {
        const result = await sources.find(link)
        return result.status === 'ok' && sources.blocked?.covers(result.source) ? { status: 'unavailable' } : result
      },
      news,
      now,
      // Each of its parents' devices hears of it.
      onRequest: request => {
        const t = textsIn(install.get().language)
        const name = profiles.get(request.profileId)?.name ?? ''
        for (const parentId of parentProfilesOf(request.profileId)) {
          void alerts?.notifyShare(parentId, {
            title: t('requests.push', { name, source: request.source.name }),
            body: request.source.url,
            url: `#/settings/requests/${request.id}`,
            tag: `request:${request.id}`,
            badge: null
          })
        }
      }
    })
  )
  api.use('/source-requests', sourceRequestRoutes({ youth, sources: youthSources, news, profiles, now }))
}

// Personnes invitées: an invitation's code by e-mail, once Serveur › E-mail is set, in the inviter's language.
const invitationMail = ({ options }: Wiring): InvitationMail | undefined => {
  const { serverMail, news, profiles, serverSettings } = options
  if (!serverMail || !profiles) return undefined
  return {
    ...serverMail,
    languageOf: profileId => news.languageOf(profileId),
    inviterOf: profileId => ({ name: profiles.get(profileId)?.name ?? '' }),
    home: () => serverSettings?.publicHome() ?? null
  }
}

// The signed-in account's own routes: the session, the account, profiles and young profiles' rules.
export const mountAccountSpace = (api: express.Router, wiring: Wiring) => {
  const { youth, accounts, install, serverSettings, twoFactor, codes, profiles, now } = wiring.options
  // A young profile reads within its parents' rules.
  if (youth) {
    api.use(youthGate(youth, now))
    api.use('/me', youthMeRoutes({ youth, now }))
  }
  api.use(sessionRoutes({ accounts, install, serverSettings, twoFactor }))
  mountAccount(api, wiring)
  if (codes && profiles)
    api.use(
      '/codes',
      codeRoutes({
        codes,
        profiles,
        accounts,
        now,
        mail: invitationMail(wiring)
      })
    )
  mountProfiles(api, wiring)
  mountSourceRequests(api, wiring)
}
