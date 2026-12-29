import { handleCheckRoutes } from '../http/handle-routes.ts'
import type express from 'express'
import { publicServerSettings } from '../db/server-settings-store.ts'
import { codeJoinRoutes } from '../http/code-routes.ts'
import { setupRoutes } from '../http/setup-routes.ts'
import { loginRoutes } from '../http/login-routes.ts'
import { passwordRoutes } from '../http/password-routes.ts'
import type { UserAccount } from '../db/user-account-store.ts'
import { CODE_REQUEST, codeRequestKey, codeRequestNotice, freshRequest } from '../notices/code-request.ts'
import { pluginDevRoutes, pluginPublicRoutes } from '../http/plugin-routes.ts'
import type { Wiring } from './wiring.ts'

type Login = ReturnType<typeof loginRoutes>

// « Demander un code »: the server's admins hear of it, for an account with a profile.
const askAdmin = ({ serverInbox, accounts, profiles, now }: Wiring['options'], account: UserAccount) => {
  const profileId = accounts?.profileOf(account.id) ?? null
  const name = profileId === null ? null : (profiles?.find(profileId)?.name ?? null)
  if (!serverInbox || name === null) return
  // A request past its time is closed, so this one is told and counted from now.
  const key = codeRequestKey(account.id)
  const asked = serverInbox.store.waiting(key)
  if (asked !== null && freshRequest(asked, now()) === null) serverInbox.store.handle(key, now())
  serverInbox.notifier
    .tell(CODE_REQUEST, language => codeRequestNotice(account, name, language), {
      important: key
    })
    .catch((error: unknown) => console.error(`Code request not told: ${String(error)}`))
}

// « Mot de passe oublié »: as a login, its own profile opens at once.
const mountPassword = (api: express.Router, { options }: Wiring, login: Login) => {
  const { accounts, devices, serverMail, passwordResets, install, news, now } = options
  if (!accounts || !devices || !serverMail || !passwordResets) return
  api.use(
    '/password',
    passwordRoutes({
      mail: serverMail.store,
      send: serverMail.send,
      resets: passwordResets,
      accounts,
      languageOf: account => {
        const profileId = accounts.profileOf(account.id)
        return profileId === null ? install.get().language : news.languageOf(profileId)
      },
      checkSignIn: login.checkSignIn,
      askAdmin: account => askAdmin(options, account),
      home: () => options.serverSettings?.publicHome() ?? null,
      signIn: (account, hash, request) => {
        const session = login.resetAccountPassword(account, hash, request)
        if (session === null) return []
        const cookies = [session]
        const own = login.ownProfileCookie(account.id)
        if (own) cookies.push(own)
        return cookies
      },
      now
    })
  )
}

// "J'ai un code", from a device signed in with nothing.
const mountCodeJoin = (api: express.Router, wiring: Wiring, login: Login) => {
  const { accounts, codes, profiles, install, throttle, now, devices, twoFactor } = wiring.options
  if (!accounts || !codes || !profiles) return
  api.use(
    '/codes',
    codeJoinRoutes({
      codes,
      accounts,
      profiles,
      install,
      throttle,
      secret: wiring.config.sessionSecret,
      now,
      cookieFor: wiring.session.cookieFor,
      resetPassword: devices ? login.resetAccountPassword : undefined,
      signsInHere: account => !twoFactor?.isOn(account.id),
      checkSignIn: login.checkSignIn,
      onProfileCreated: id => wiring.profileHooks.created(id),
      onPluginAccount: (accountId, pluginId) => void wiring.options.plugins?.accountMade(pluginId, { accountId }),
      providers: wiring.options.aiProviders,
      accountAi: wiring.options.accountAi,
      // The language picked on the last step, as the first install's admin keeps theirs.
      onJoined: (profileId, language) => wiring.options.users?.(profileId).setPreferences({ language }, now())
    })
  )
}

// Plugins' routes open to anyone, before any session is read: they never learn who is signed in on the device.
// They open once the setup is over.
const mountPublicPlugins = (api: express.Router, wiring: Wiring, login: Login) => {
  const { plugins, install, accounts, twoFactor, now } = wiring.options
  if (!plugins) return
  api.use(
    '/public/plugins',
    pluginPublicRoutes(plugins, {
      isOpen: () => install.isSetUp(),
      // A plugin's signIn, once Hodi checked the account: as a login, its own profile opens at once.
      signIn: async (accountId, request) => {
        const account = accounts?.get(accountId)
        // The server's admin never signs in through a plugin.
        if (!account || account.serverAdmin) return null
        const refusal = await login.checkSignIn(account)
        if (refusal) return { refusal }
        // A plugin's word stands for the password, never for the app's code: Hodi asks for it in its own dialog.
        if (twoFactor?.isOn(account.id)) return { secondStep: login.secondStepTickets.issue(account.id, now()) }
        const cookies = [wiring.session.cookieFor(account, request)]
        const own = login.ownProfileCookie(account.id)
        if (own) cookies.push(own)
        return { cookies }
      }
    })
  )
}

// Everything that answers before the session check: setup, sign-in, codes and the plugins' public routes.
export const mountSignedOut = (api: express.Router, wiring: Wiring) => {
  const { options, config, householdOptions } = wiring
  const { accounts, devices, profiles, plugins, pluginInstaller, twoFactor, throttle, now } = options
  if (householdOptions) api.use('/setup', setupRoutes(householdOptions))
  const { handles } = options
  if (handles)
    api.use('/handles', handleCheckRoutes({ handles, sessionOf: wiring.session.sessionOf, codes: options.codes, now }))

  const login = loginRoutes({
    accounts,
    devices,
    profiles,
    plugins,
    twoFactor,
    throttle,
    cookieFor: wiring.session.cookieFor,
    session: wiring.session,
    secret: config.sessionSecret,
    now
  })

  // What Serveur › Contenu and Sauvegardes promise, for anyone: a plugin's legal pages say it, signed in or not.
  const { serverSettings } = options
  if (serverSettings) {
    api.get('/server-settings', (_request, response) => {
      response.set('Cache-Control', 'no-cache')
      response.json(publicServerSettings(serverSettings))
    })
  }

  api.use(login.router)
  mountPassword(api, wiring, login)
  mountCodeJoin(api, wiring, login)
  // « npx hodi-plugin dev », with the code of Serveur › Plugins › Mode développeur: before any session.
  if (plugins && pluginInstaller) api.use('/dev', pluginDevRoutes(plugins, pluginInstaller))
  mountPublicPlugins(api, wiring, login)
}
