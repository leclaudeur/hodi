import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { SourceRequest } from '../../api.ts'
import { useProfiles } from '../../lib/profiles.ts'
import { usePendingRequests } from '../../lib/requests.ts'
import { requestHref } from '../../lib/use-hash-route.ts'
import Button from '../../ui/Button.tsx'
import EmptyState from '../../ui/EmptyState.tsx'
import ProfileAvatar from '../../ui/ProfileAvatar.tsx'
import SourceCard from '../../ui/SourceCard.tsx'
import cardStyles from '../../ui/SourceCard.module.css'
import { rich } from '../../ui/rich.tsx'
import RequestDialog from '../../views/settings/RequestDialog.tsx'

// One teen's request: the source, who asks for it, and Voir, which opens it to answer.
const AnswerCard = ({ request }: { request: SourceRequest }) => {
  const { t } = useTranslation()
  const household = useProfiles({ onError: () => {} })
  const profile = household?.profiles.find(entry => entry.id === request.profileId)
  return (
    <SourceCard
      sourceId=""
      name={request.source.name}
      topic={null}
      moreTopics={0}
      flag={
        profile && (
          <span className={cardStyles.asker}>
            <ProfileAvatar profile={profile} size={20} />
            <span>{rich(t('catalogue.answers.asks', { name: profile.name }))}</span>
          </span>
        )
      }
      start={
        <Button compact href={requestHref(request.id)}>
          {t('requests.see')}
        </Button>
      }
    />
  )
}

// A parent's Demandes: the teens' requests still waiting, the oldest first, as the notification on top of Réglages.
// item: the one open, from that notification or a card.
const AnswersPart = ({ item }: { item?: string }) => {
  const { t } = useTranslation()
  const requests = usePendingRequests(true)
  const opened = item && /^\d+$/.test(item) ? Number(item) : null
  const dialog = opened !== null && <RequestDialog key={opened} requestId={opened} />
  if (requests.length === 0)
    return (
      <>
        <EmptyState icon={<Inbox size={24} />} title={t('catalogue.answers.empty.title')} compact>
          {t('catalogue.answers.empty.text')}
        </EmptyState>
        {dialog}
      </>
    )
  return (
    <>
      <ul className={cardStyles.grid}>
        {[...requests].reverse().map(request => (
          <AnswerCard key={request.id} request={request} />
        ))}
      </ul>
      {dialog}
    </>
  )
}

export default AnswersPart
