import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TopicInfo } from '../../../api.ts'
import Button from '../../../ui/Button.tsx'
import Dialog from '../../../ui/Dialog.tsx'
import { useAiAvailable } from '../../../lib/ai-left.ts'
import Segmented from '../../../ui/Segmented.tsx'
import TopicCapsule from '../../../ui/TopicCapsule.tsx'
import styles from '../Settings.module.css'
import AddSource from './AddSource.tsx'
import dialogStyles from './AddSourceDialog.module.css'
import CataloguePicks from './CataloguePicks.tsx'
import SourceSuggestions from './SourceSuggestions.tsx'
import RichText from '../../../ui/RichText.tsx'

export interface AddSourceRequest {
  // The topic picked first.
  topicId: string | null
  // A little-read source the new one replaces: hidden once the new one is in.
  replacing: { id: string; name: string } | null
}

interface AddSourceDialogProps {
  topics: TopicInfo[]
  // null: closed.
  request: AddSourceRequest | null
  onClose: () => void
  onAdded: (id: string) => void
  onUnauthorized: () => void
}

// "Ajouter une source", over the page, one way at a time: a link pasted, or for a topic, the catalogue's first
// sources and, with AI, the sites it finds. The topics show until one is picked, then give way to its sites.
type Way = 'link' | 'topic'

interface WayProps {
  topics: TopicInfo[]
  request: AddSourceRequest
  way: Way
  picked: string | null
  onPick: (id: string | null) => void
  withAi: boolean
  onAdded: (id: string) => void
  onUnauthorized: () => void
}

// The topics to pick from, until one is picked.
const TopicPicker = ({ topics, onPick }: { topics: TopicInfo[]; onPick: (id: string) => void }) => {
  const { t } = useTranslation()
  return (
    <>
      <h3 className={styles.label}>{t('settings.addSource.pickTopic')}</h3>
      <div className={dialogStyles.topics}>
        {topics.map(choice => (
          <TopicCapsule
            key={choice.id}
            topicId={choice.id}
            label={choice.label}
            size="filter"
            onClick={() => onPick(choice.id)}
          />
        ))}
      </div>
    </>
  )
}

// The way picked: a link pasted, or for a topic, the catalogue's sources and the sites the AI finds.
const WayContent = ({ topics, request, way, picked, onPick, withAi, onAdded, onUnauthorized }: WayProps) => {
  const { t } = useTranslation()
  const topic = topics.find(candidate => candidate.id === picked) ?? null
  if (way === 'link') {
    return <AddSource topics={topics} topicHint={picked} onAdded={onAdded} onUnauthorized={onUnauthorized} />
  }
  if (!topic) return <TopicPicker topics={topics} onPick={onPick} />
  return (
    <>
      <div className={dialogStyles.picked}>
        <TopicCapsule topicId={topic.id} label={topic.label} size="filter" selected href={null} />
        <Button onClick={() => onPick(null)}>{t('settings.addSource.changeTopic')}</Button>
      </div>
      <CataloguePicks key={`catalogue-${topic.id}`} topic={topic} onAdded={onAdded} onUnauthorized={onUnauthorized} />
      {withAi && (
        <SourceSuggestions
          // A new topic: the last suggestions go.
          key={picked}
          topic={topic}
          replacing={request.replacing?.id ?? null}
          onAdded={onAdded}
          onUnauthorized={onUnauthorized}
        />
      )}
    </>
  )
}

const AddSourceDialog = ({ topics, request, onClose, onAdded, onUnauthorized }: AddSourceDialogProps) => {
  const { t } = useTranslation()
  const [picked, setPicked] = useState<string | null>(null)
  const [way, setWay] = useState<Way>('link')
  const withAi = useAiAvailable() === true
  // Each opening starts on its own topic (the one of a source being replaced).
  const [opened, setOpened] = useState<AddSourceRequest | null>(null)
  if (request !== opened) {
    setOpened(request)
    if (request) {
      setPicked(request.topicId)
      setWay(request.topicId ? 'topic' : 'link')
    }
  }

  return (
    // Its content starts afresh at each opening, on its own topic.
    <Dialog
      open={request !== null}
      onClose={onClose}
      size="wide"
      title={request?.replacing ? t('settings.addSource.replaceTitle') : t('settings.addSource.title')}
      intro={
        request?.replacing ? (
          <RichText i18nKey="dialogIntro.replaceSource" values={{ name: request.replacing.name }} />
        ) : (
          <RichText i18nKey={withAi ? 'dialogIntro.addSource' : 'dialogIntro.addSourceTopic'} />
        )
      }
    >
      {request && (
        <>
          <Segmented
            label={t('settings.addSource.how')}
            wide
            value={way}
            options={[
              { value: 'link', label: t('settings.addSource.byLink') },
              { value: 'topic', label: t('settings.addSource.forTopic') }
            ]}
            onChange={setWay}
          />
          <WayContent
            topics={topics}
            request={request}
            way={way}
            picked={picked}
            onPick={setPicked}
            withAi={withAi}
            // A link is one source: the dialog closes on its card. A topic's picks stay open for more.
            onAdded={
              way === 'link'
                ? id => {
                    onAdded(id)
                    onClose()
                  }
                : onAdded
            }
            onUnauthorized={onUnauthorized}
          />
        </>
      )}
    </Dialog>
  )
}

export default AddSourceDialog
