import { useTranslation } from 'react-i18next'
import type { TopicSummary } from '../../../api.ts'
import ChoiceField from '../../../ui/ChoiceField.tsx'
import TopicIcon from '../../../ui/TopicIcon.tsx'
import { CONFIG } from '../../../lib/config.ts'

// As many as the server takes for one source.
export const MAX_SOURCE_TOPICS = CONFIG.sources.topicsMax

interface TopicFieldProps {
  topics: TopicSummary[]
  selected: string[]
  onChange: (ids: string[]) => void
  label: string
  // A channel goes under one topic only.
  max?: number
}

// A source's topics, as tags in their colours.
const TopicField = ({ topics, selected, onChange, label, max = MAX_SOURCE_TOPICS }: TopicFieldProps) => {
  const { t, i18n } = useTranslation()
  // A-Z in the reader's language, as every other list of themes to pick from.
  const sorted = [...topics].sort((a, b) => a.label.localeCompare(b.label, i18n.language))
  const choices = sorted.map(topic => ({
    id: topic.id,
    label: topic.label,
    topic: topic.id,
    icon: <TopicIcon topicId={topic.id} size={14} />
  }))
  return (
    <ChoiceField
      choices={choices}
      selected={selected}
      onChange={onChange}
      label={label}
      placeholder={t('addSource.typeTopic')}
      morePlaceholder={t('addSource.anotherTopic')}
      max={max}
    />
  )
}

export default TopicField
