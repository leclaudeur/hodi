import type express from 'express'
import { bugDecisionRoutes, bugReportRoutes } from '../http/bug-report-routes.ts'
import { profileIdOf, requireServerAdmin } from '../http/profile-routes.ts'
import { accountAsking } from '../http/proof.ts'
import { BUG_REPORT, bugReportKey, bugReportNotice } from '../notices/bug-report.ts'
import type { Wiring } from './wiring.ts'

// Réglages › Signaler un problème: each report waits in À traiter on its own, under the name it was sent with.
export const mountBugReports = (api: express.Router, { options }: Wiring) => {
  const { bugReports, accounts, profiles, serverInbox, now } = options
  if (!bugReports || !accounts) return
  api.use(
    '/support',
    bugReportRoutes({
      reports: bugReports,
      askerOf: response => {
        const account = accountAsking(response, accounts)
        if (!account) return null
        const profile = profiles?.find(profileIdOf(response))
        return { id: account.id, name: profile?.name ?? account.email ?? String(account.id) }
      },
      onReported: id =>
        serverInbox?.notifier
          .tell(BUG_REPORT, language => bugReportNotice(id, language), { important: bugReportKey(id) })
          .catch((error: unknown) => console.error(`Bug report not told: ${String(error)}`)),
      now
    })
  )
}

// À traiter's problem reports: read when opened, then « Marquer comme traité ».
export const mountBugDecisions = (api: express.Router, { options }: Wiring) => {
  const { bugReports, serverInbox, now } = options
  if (!bugReports) return
  api.use(
    '/server/bug-reports',
    requireServerAdmin,
    bugDecisionRoutes({
      reports: bugReports,
      onHandled: id => serverInbox?.notifier.handled?.(bugReportKey(id)),
      now
    })
  )
}
