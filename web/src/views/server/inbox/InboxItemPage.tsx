import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { InboxItem, ShareReportView, SourceReportView, SourceReview } from '../../../api.ts'
import {
  bugReportOf,
  isWaiting,
  reportedShareOf,
  reportedSourceOf,
  reviewedSourceOf
} from '../../../lib/server-inbox.ts'
import PanePlaceholder from '../../../ui/PanePlaceholder.tsx'
import StatusLine from '../../../ui/StatusLine.tsx'
import { rich } from '../../../ui/rich.tsx'
import EmptyCard from '../../settings/EmptyCard.tsx'
import SectionPage from '../../settings/SectionPage.tsx'
import { textsOf, whenOf } from './InboxList.tsx'
import styles from './Inbox.module.css'
import BugReportPanel from './BugReportPanel.tsx'
import ShareReportPanel from './ShareReportPanel.tsx'
import SourceReportPanel from './SourceReportPanel.tsx'
import SourceReviewPanel from './SourceReviewPanel.tsx'

type Layout = 'desktop' | 'phone'

// One request of À traiter opened here: its title and text, who told it and when, then a source to judge or reported, or a share reported.
const InboxItemPage = ({
  item,
  reviews,
  reports,
  shares,
  layout,
  nothingWaits = false
}: {
  item: InboxItem | null
  reviews: SourceReview[]
  reports: SourceReportView[]
  shares: ShareReportView[]
  layout: Layout
  // Nothing left to handle: the pane says the next request opens here, not to pick one from an empty list.
  nothingWaits?: boolean
}) => {
  const { t, i18n } = useTranslation()
  const texts = item && textsOf(item, i18n.language)
  // On a computer, the column beside the list waits like the reader beside Le fil.
  if ((!item || !texts) && layout === 'desktop')
    return (
      <PanePlaceholder
        icon={<Inbox size={20} />}
        title={t(nothingWaits ? 'server.inbox.noneTitle' : 'server.inbox.pickTitle')}
        keys={!nothingWaits}
      >
        {t(nothingWaits ? 'server.inbox.noneHint' : 'server.inbox.pickHint')}
      </PanePlaceholder>
    )
  if (!item || !texts)
    return (
      <SectionPage title={t('server.titles.inbox')} layout={layout}>
        <EmptyCard
          icon={<Inbox size={20} />}
          title={t(nothingWaits ? 'server.inbox.noneTitle' : 'server.inbox.pickTitle')}
          hint={t(nothingWaits ? 'server.inbox.noneHint' : 'server.inbox.pickHint')}
        />
      </SectionPage>
    )
  const sourceId = reviewedSourceOf(item)
  const review = reviews.find(candidate => candidate.id === sourceId) ?? null
  const reportedId = reportedSourceOf(item)
  const report = reports.find(candidate => candidate.id === reportedId) ?? null
  const shareId = reportedShareOf(item)
  const share = shares.find(candidate => candidate.id === shareId) ?? null
  const bug = bugReportOf(item)
  return (
    <SectionPage title={texts.title} intro={layout === 'desktop' ? texts.text : undefined} layout={layout}>
      {layout === 'phone' && (
        <div className={styles.phoneHead}>
          <h2 className={styles.phoneTitle}>{texts.title}</h2>
          <p className={styles.phoneText}>{rich(texts.text)}</p>
        </div>
      )}
      <span className={styles.meta}>{`${texts.from} · ${whenOf(item.createdAt)}`}</span>
      {item.handledAt !== null && (
        <StatusLine tone="success">{t('server.inbox.handled', { date: whenOf(item.handledAt) })}</StatusLine>
      )}
      {isWaiting(item) && review && <SourceReviewPanel key={review.id} review={review} />}
      {isWaiting(item) && report && <SourceReportPanel key={report.id} report={report} />}
      {isWaiting(item) && share && <ShareReportPanel key={share.id} report={share} />}
      {isWaiting(item) && bug !== null && <BugReportPanel key={bug} id={bug} />}
    </SectionPage>
  )
}

export default InboxItemPage
