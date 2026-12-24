import { randomBytes } from 'node:crypto'
import compression from 'compression'
import express from 'express'
import type { AppOptions } from './app-options.ts'
import type { Config } from './config.ts'
import { mountAccountSpace } from './app/account-space.ts'
import { mountReading } from './app/reading.ts'
import { mountServerSpace } from './app/server-space.ts'
import { mountSignedOut } from './app/signed-out.ts'
import { markTwoFactorMissing } from './http/two-factor-gate.ts'
import { wiringOf } from './app/wiring.ts'
import { jsonBodies, sameSiteOnly } from './http/request-guards.ts'
import { asReaders } from './db/reader-scope.ts'
import { requestLimit } from './http/request-limit.ts'
import { securityHeaders } from './http/security-headers.ts'
import { proofGate } from './http/proof-gate.ts'
import { sessionGuards } from './http/session-guard.ts'
import { errorHandler, serveWebApp } from './http/web-app.ts'

// The API in the order a request meets it: what answers signed out, the session check, then the household, /server
// and the reading itself.
const apiRouter = (config: Config, appOptions: AppOptions) => {
  const wiring = wiringOf(config, appOptions)
  const { options } = wiring
  const api = express.Router()
  api.use(sameSiteOnly)
  api.use(jsonBodies)

  mountSignedOut(api, wiring)

  const { requireSession, chooseProfile } = sessionGuards({
    accounts: options.accounts,
    devices: options.devices,
    profiles: options.profiles,
    install: options.install,
    serverSettings: options.serverSettings,
    serverStats: options.serverStats,
    presence: wiring.presence,
    sessionOf: wiring.session.sessionOf,
    sessionsOf: wiring.session.sessionsOf,
    cookieFor: wiring.session.cookieFor,
    secret: config.sessionSecret,
    now: options.now,
    onProfileCreated: wiring.profileHooks.created
  })
  api.use(requireSession)
  api.use(chooseProfile)
  api.use(markTwoFactorMissing(options.accounts, options.twoFactor))
  api.use(proofGate(wiring.checkProof, options.accounts))

  mountAccountSpace(api, wiring)
  mountServerSpace(api, wiring)
  mountReading(api, wiring)

  api.use((_request, response) => {
    response.status(404).json({ error: 'not_found' })
  })
  return api
}

export const createApp = (config: Config, options: AppOptions) => {
  const app = express()
  app.disable('x-powered-by')
  app.use(securityHeaders)
  // Text responses (the web bundle, the API's JSON) shrink to about a quarter, which matters most to phones on mobile
  // data: fewer bytes, an earlier first paint and less time with the radio on. Images and fonts are already compressed.
  app.use(compression())

  // Public liveness endpoint used by the Docker healthcheck. boot changes on each start: the web app waiting for Hodi
  // to restart (after a plugin change) knows the new one answers.
  const boot = randomBytes(8).toString('hex')
  app.get('/health', (_request, response) => {
    response.set('Cache-Control', 'no-store').json({ status: 'ok', boot })
  })

  app.use(requestLimit())

  app.use('/api', (_request, response, next) => {
    // API responses are per-user and must never be cached by the browser or a proxy.
    response.set('Cache-Control', 'no-store')
    // Signed out, a request reads as nobody: it sees no profile until the session check names its accounts.
    asReaders([], next)
  })
  app.use('/api', apiRouter(config, options))

  serveWebApp(app, config.webDir)
  app.use(errorHandler)
  return app
}
