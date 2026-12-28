import { Check, Inbox, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { SourceRequest } from '../../api.ts'
import { useRequestAnswer } from '../../lib/answer-request.ts'
import { useProfiles } from '../../lib/profiles.ts'
import { usePendingRequests } from '../../lib/requests.ts'
import Button from '../../ui/Button.tsx'
import EmptyState from '../../ui/EmptyState.tsx'
import SourceCard from '../../ui/SourceCard.tsx'
import cardStyles from '../../ui/SourceCard.module.css'
import { rich } from '../../ui/rich.tsx'
import AnswerTopic from './AnswerTopic.tsx'
import OpenSite from './OpenSite.tsx'

// Accepter and Refuser, labelled, on the left as Ajouter and Retirer on the other cards. Refuser is red as Retirer and,
// as it, needs no password: the teen can ask again.
const AnswerButtons = ({
  busy,
  onAnswer
}: {
  busy: 'accept' | 'refuse' | null
  onAnswer: (accept: boolean) => void
}) => {
  const { t } = useTranslation()
  return (
    <>
      <Button
        compact
        look="primary"
        icon={Check}
        busy={busy === 'accept'}
        disabled={busy !== null}
        onClick={() => onAnswer(true)}
      >
        {t('requests.accept')}
      </Button>
      <Button
        compact
        look="danger"
        icon={X}
        busy={busy === 'refuse'}
        disabled={busy !== null}
        onClick={() => onAnswer(false)}
      >
        {t('requests.refuse')}
      </Button>
    </>
  )
}

// One teen's request, answered on its card: who asks in its corner, the theme it goes under, then Accepter or
// Refuser. opened: the one its notification points to, outlined and scrolled to.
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
      topic={null}
      moreTopics={0}
      picked={opened}
      flag={
        <span ref={anchor} className={cardStyles.asker}>
          {profile && rich(t('catalogue.answers.asks', { name: profile.name }))}
        </span>
      }
      topicSlot={topics && topics.length > 0 && <AnswerTopic topics={topics} topic={topic} onTopic={setTopic} />}
      start={<AnswerButtons busy={busy} onAnswer={accept => void answer(accept)} />}
      end={<OpenSite request={request} />}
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
