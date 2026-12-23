import { useCallback, useEffect, useState } from 'react'
import {
  type InboxItem,
  type ShareReportView,
  type SourceReportView,
  type SourceReview,
  getServerInbox,
  getShareReports,
  getSourceReports,
  getSourceReviews
} from '../../../api.ts'
import { CONFIG } from '../../../lib/config.ts'
import { sortInbox } from '../../../lib/server-inbox.ts'

const CHANGED = 'hodi:inbox-changed'

const REFRESH_EVERY_MS = CONFIG.app.serverInboxRefreshEvery

// A decision taken: the list and the open item load again.
export const inboxChanged = () => window.dispatchEvent(new Event(CHANGED))

// À traiter and its badge read again after a decision, as the app comes back on screen, and now and then while it
// stays open: a request may arrive, or be handled on another device.
export const useInboxRefresh = (read: () => void) => {
  useEffect(() => {
    read()
    const visible = () => {
      if (document.visibilityState === 'visible') read()
    }
    window.addEventListener(CHANGED, read)
    document.addEventListener('visibilitychange', visible)
    const timer = window.setInterval(visible, REFRESH_EVERY_MS)
    return () => {
      window.removeEventListener(CHANGED, read)
      document.removeEventListener('visibilitychange', visible)
      window.clearInterval(timer)
    }
  }, [read])
}

// How many requests wait in À traiter, read again as its list is (one may have just been handled). Only the server's
// admin asks: anyone else gets 0 without a request.
export const useInboxWaiting = (enabled = true) => {
  const [waiting, setWaiting] = useState(0)
  const read = useCallback(() => {
    if (!enabled) return
    void getServerInbox()
      .then(answer => setWaiting(answer.waiting))
      .catch(() => {})
  }, [enabled])
  useInboxRefresh(read)
  return enabled ? waiting : 0
}

interface Inbox {
  items: InboxItem[] | null
  // The sources still waiting for a decision.
  reviews: SourceReview[]
  // The sources reported, until the admin decides.
  reports: SourceReportView[]
  // The shares reported, until the admin ignores them.
  shares: ShareReportView[]
  failed: boolean
}

// À traiter's items, the requests still waiting first, and what they are about: sources to judge or reported, shares
// reported.
export const useInbox = () => {
  const [inbox, setInbox] = useState<Inbox>({ items: null, reviews: [], reports: [], shares: [], failed: false })
  const load = useCallback(() => {
    Promise.all([
      getServerInbox(),
      getSourceReviews().catch(() => ({ validating: false, sources: [] })),
      getSourceReports().catch(() => ({ reports: [] })),
      getShareReports().catch(() => ({ reports: [] }))
    ])
      .then(([answer, reviews, reported, shares]) =>
        setInbox({
          items: sortInbox(answer.items),
          reviews: reviews.sources,
          reports: reported.reports,
          shares: shares.reports,
          failed: false
        })
      )
      .catch(() => setInbox(current => ({ ...current, items: current.items ?? [], failed: true })))
  }, [])
  useInboxRefresh(load)
  return inbox
}
