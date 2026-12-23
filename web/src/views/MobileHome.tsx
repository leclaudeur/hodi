import { ArrowDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TopicSummary } from '../api.ts'
import { useResume } from '../lib/resume.ts'
import { todayLabel } from '../lib/format.ts'
import { useFrontPage, useFrontPageSettled } from '../lib/front-page.ts'
import { useIsTabletAcross } from '../lib/use-media.ts'
import { usePullRefresh } from '../lib/pull-to-refresh.ts'
import Button from '../ui/Button.tsx'
import Logo from '../ui/Logo.tsx'
import PhoneHeader from '../ui/PhoneHeader.tsx'
import ProfileButton from '../ui/ProfileButton.tsx'
import PullIndicator from '../ui/PullIndicator.tsx'
import { Bar, ListSkeleton } from '../ui/Skeleton.tsx'
import ArticleList from './ArticleList.tsx'
import MobileFilterRow from './MobileFilterRow.tsx'
import styles from './MobileHome.module.css'
import pageStyles from './MobilePage.module.css'
import { FeedEmpty, PhoneFeedFailed } from './FeedStates.tsx'
import ResumePile from './ResumePile.tsx'
import StoriesRow from './StoriesRow.tsx'
import { useFeedView } from './use-feed-view.ts'

type FeedView = ReturnType<typeof useFeedView>

const HomeSkeleton = () => (
  <div aria-hidden="true">
    <div className={styles.storiesSkeleton}>
      {Array.from({ length: 5 }, (_, index) => (
        <span key={index} className={styles.storySkeleton}>
          <Bar width={62} height={62} radius={31} />
          <Bar width={44} height={10} radius={5} />
        </span>
      ))}
    </div>
    <div className={styles.filtersSkeleton}>
      {[64, 104, 88, 80].map(width => (
        <Bar key={width} width={width} height={32} radius={16} />
      ))}
    </div>
    <ListSkeleton layout="phone" />
  </div>
)

interface MobileHomeProps {
  // null while they load: the sliders wait for them rather than say there is nothing.
  topics: TopicSummary[] | null
  onUnauthorized: () => void
}

// Under the topics: the articles to resume, then every topic's articles mixed, newest first, day by day.
const HomeBody = ({ feed, ready }: { feed: FeedView; ready: boolean }) => {
  const { t } = useTranslation()
  if (feed.failed) return <PhoneFeedFailed title={t('feed.loadFailed')} onRetry={feed.refresh} />
  if (feed.waiting || !ready) return <ListSkeleton layout="phone" />
  return (
    <>
      <ResumePile layout="phone" />
      {feed.groups.length > 0 ? (
        <ArticleList groups={feed.groups} layout="phone" />
      ) : (
        <FeedEmpty allHidden={feed.allHidden} nothing={t('feed.nothingNewPhone')} />
      )}
    </>
  )
}

// The phone's home ("Tout"): the stories, the topics held at the top, then the day's articles of every topic, as a
// topic's own list shows its own.
const MobileHome = ({ topics, onUnauthorized }: MobileHomeProps) => {
  const { t } = useTranslation()
  const feed = useFeedView('', onUnauthorized)
  const resumeReady = useResume(onUnauthorized)
  const sections = useFrontPage()
  const frontPageSettled = useFrontPageSettled()
  const { pull, refreshing } = usePullRefresh(feed.refresh)

  // A tablet held across shows the sidebar, with the logo and the avatar: the page names itself, as on a computer.
  const across = useIsTabletAcross()

  return (
    <div className={styles.home} aria-busy={feed.waiting}>
      <PhoneHeader
        title={across ? t('feed.title') : <Logo />}
        meta={todayLabel()}
        actions={!across && <ProfileButton size={44} />}
        line
      />
      <PullIndicator pull={pull} refreshing={refreshing} loadedAt={feed.loadedAt} />

      {!frontPageSettled || (feed.waiting && !sections) ? (
        <HomeSkeleton />
      ) : (
        <>
          {sections && !feed.failed && <StoriesRow sections={sections} layout="phone" />}
          <MobileFilterRow topics={topics ?? []} selected={null} />
          <HomeBody feed={feed} ready={topics !== null && resumeReady} />
        </>
      )}
      {feed.previousDay && !feed.failed && (
        <div className={pageStyles.footer}>
          <Button look="glass" onClick={feed.loadPrevious} busy={feed.loading} icon={ArrowDown}>
            {feed.loading && feed.groups.length > 0 ? t('common.loading') : feed.loadDayLabel(true)}
          </Button>
        </div>
      )}
    </div>
  )
}

export default MobileHome
