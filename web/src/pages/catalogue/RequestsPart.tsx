import { Check, Clock, Inbox, Send, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type SourceRequest, getLatestSourceRequests } from '../../api.ts'
import { hostOf } from '../../lib/answer-request.ts'
import { useMyRequests } from '../../lib/my-requests.ts'
import AddSourceCard from '../../ui/AddSourceCard.tsx'
import Button from '../../ui/Button.tsx'
import EmptyState from '../../ui/EmptyState.tsx'
import SourceCard from '../../ui/SourceCard.tsx'
import cardStyles from '../../ui/SourceCard.module.css'
import AskSourceDialog from '../../views/settings/sections/AskSourceDialog.tsx'

const STATUS = {
  pending: { icon: Clock, key: 'requests.pending' },
  accepted: { icon: Check, key: 'catalogue.requests.accepted' },
  refused: { icon: X, key: 'catalogue.requests.refused' }
} as const

// One request: the source asked for, and where its parents are with it.
const RequestCard = ({ request }: { request: SourceRequest }) => {
  const { t } = useTranslation()
  const { icon: Icon, key } = STATUS[request.status]
  return (
    <SourceCard
      sourceId=""
      name={request.source.name}
      host={hostOf(request.source)}
      topic={null}
      moreTopics={0}
      start={
        <span className={cardStyles.footerNote} data-status={request.status}>
          <Icon size={14} aria-hidden="true" />
          <span>{t(key)}</span>
        </span>
      }
    />
  )
}

// A teen's Mes demandes: every request and its parents' answer, the newest first; the dashed card asks for one more.
const RequestsPart = () => {
  const { t } = useTranslation()
  // The waiting ones, shared with Réglages and refreshed by each new request: the list follows them.
  const pending = useMyRequests(true)
  const [requests, setRequests] = useState<SourceRequest[] | null>(null)
  useEffect(() => {
    void getLatestSourceRequests()
      .then(setRequests)
      .catch(() => setRequests([]))
  }, [pending])
  const [asking, setAsking] = useState(false)
  const dialog = <AskSourceDialog open={asking} onClose={() => setAsking(false)} />
  if (requests && requests.length === 0)
    return (
      <>
        <EmptyState
          icon={<Inbox size={24} />}
          title={t('catalogue.requests.empty.title')}
          compact
          actions={
            <Button icon={Send} onClick={() => setAsking(true)}>
              {t('requests.ask')}
            </Button>
          }
        >
          {t('catalogue.requests.empty.text')}
        </EmptyState>
        {dialog}
      </>
    )
  return (
    <>
      <ul className={cardStyles.grid}>
        <AddSourceCard
          title={t('sourceCard.askTitle')}
          text={t('sourceCard.askText')}
          label={t('sourceCard.ask')}
          tour="ask-source"
          onAdd={() => setAsking(true)}
        />
        {(requests ?? []).map(request => (
          <RequestCard key={request.id} request={request} />
        ))}
      </ul>
      {dialog}
    </>
  )
}

export default RequestsPart
