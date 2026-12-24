import type express from 'express'
import type { TwoFactorStore } from '../db/two-factor-store.ts'
import type { UserAccountStore } from '../db/user-account-store.ts'
import { accountAsking } from './proof.ts'
import { isServerAdminProfile } from './request-locals.ts'

// The server's admin reaches none of the server's admin routes until « Validation en deux étapes » is on, in the
// middle of the setup too: the flag set here is read by requireServerAdmin and the /server gate, one rule for both.
export const markTwoFactorMissing =
  (accounts?: UserAccountStore, twoFactor?: TwoFactorStore): express.RequestHandler =>
  (_request, response, next) => {
    const account = accounts && twoFactor && isServerAdminProfile(response) ? accountAsking(response, accounts) : null
    if (account?.serverAdmin && !twoFactor?.isOn(account.id)) response.locals.twoFactorMissing = true
    next()
  }

export const isTwoFactorMissing = (response: express.Response) => response.locals.twoFactorMissing === true
