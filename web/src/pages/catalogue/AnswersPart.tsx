import { Check, Inbox, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { SourceRequest } from '../../api.ts'
import { useRequestAnswer } from '../../lib/answer-request.ts'
import { hostOf } from '../../lib/source-host.ts'
import { useProfiles } from '../../lib/profiles.ts'
import { usePendingRequests } from '../../lib/requests.ts'
import Button from '../../ui/Button.tsx'
import EmptyState from '../../ui/EmptyState.tsx'
import ProfileAvatar from '../../ui/ProfileAvatar.tsx'
import RoundButton from '../../ui/RoundButton.tsx'
import SourceCard from '../../ui/SourceCard.tsx'
import cardStyles from '../../ui/SourceCard.module.css'
import { rich } from '../../ui/rich.tsx'
import AnswerTopic from './AnswerTopic.tsx'

// Refuser and Accepter, labelled, or as rounds when the card is too narrow for them beside who asks.
const AnswerButtons = ({
  busy,
  onAnswer
}: {
  busy: 'accept' | 'refuse' | null
  onAnswer: (accept: boolean) => void
}) => {
  const { t } = useTranslation()
  const disabled = busy !== null
  return (
    <>
      <Button
        compact
        className={cardStyles.wideOnly}
        busy={busy === 'refuse'}
        disabled={disabled}
        onClick={() => onAnswer(false)}
      >
        {t('requests.refuse')}
      </Button>
      <RoundButton
        size={34}
        icon={X}
        className={cardStyles.narrowOnly}
        label={t('requests.refuse')}
        busy={busy === 'refuse'}
        disabled={disabled}
        onClick={() => onAnswer(false)}
      />
      <Button
        compact
        look="primary"
        className={cardStyles.wideOnly}
        busy={busy === 'accept'}
        disabled={disabled}
        onClick={() => onAnswer(true)}
      >
        {t('requests.accept')}
      </Button>
      <RoundButton
        size={34}
        variant="primary"
        icon={Check}
        className={cardStyles.narrowOnly}
        label={t('requests.accept')}
        busy={busy === 'accept'}
        disabled={disabled}
        onClick={() => onAnswer(true)}
      />
    </>
  )
}

// One teen's request, answered on its card: the source and its site, the theme it goes under, who asks for it, then
// Refuser or Accepter. opened: the one its notification points to, outlined and scrolled to.
const AnswerCard = ({ request, opened }: { request: SourceRequest; opened: boolean }) => {
  const { t } = useTranslation()
  const household = useProfiles({ onError: () => {} })
  const profile = household?.profiles.find(entry => entry.id === request.profileId)
  const { topics, topic, setTopic, busy, answer } = useRequestAnswer(request, profile?.name ?? '')
  const anchor = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (opened) anchor.current?.closest('li')?.scrollIntoView({ block: 'center' })
  }, [opened])
  return (
    <SourceCard
      sourceId=""
      name={request.source.name}
      host={hostOf(request.source)}
      topic={null}
      moreTopics={0}
      picked={opened}
      topicSlot={topics && topics.length > 0 && <AnswerTopic topics={topics} topic={topic} onTopic={setTopic} />}
      start={
        <span ref={anchor} className={cardStyles.asker}>
          {profile && <ProfileAvatar profile={profile} size={20} />}
          <span>{profile && rich(t('catalogue.answers.asks', { name: profile.name }))}</span>
        </span>
      }
      end={<AnswerButtons busy={busy} onAnswer={accept => void answer(accept)} />}
    />
  )
}

// A parent's Demandes: the teens' requests still waiting, the oldest first, as the notification on top of Réglages.
// item: the one that notification points to.
const AnswersPart = ({ item }: { item?: string }) => {
  const { t } = useTranslation()
  const requests = usePendingRequests(true)
  const opened = item && /^\d+$/.test(item) ? Number(item) : null
  if (requests.length === 0)
    return (
      <EmptyState icon={<Inbox size={24} />} title={t('catalogue.answers.empty.title')} compact>
        {t('catalogue.answers.empty.text')}
      </EmptyState>
    )
  return (
    <ul className={cardStyles.grid}>
      {[...requests].reverse().map(request => (
        <AnswerCard key={request.id} request={request} opened={request.id === opened} />
      ))}
    </ul>
  )
}

export default AnswersPart
