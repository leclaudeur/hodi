import { ChevronDown } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { YouthTopic } from '../../api.ts'
import Menu, { MenuItem } from '../../ui/Menu.tsx'
import cardStyles from '../../ui/SourceCard.module.css'
import styles from './AnswersPart.module.css'

interface AnswerTopicProps {
  topics: YouthTopic[]
  topic: string
  onTopic: (topic: string) => void
}

// The theme an accepted source goes under, as the card's theme: a capsule that opens the teen's other themes.
const AnswerTopic = ({ topics, topic, onTopic }: AnswerTopicProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const chosen = topics.find(entry => entry.id === topic)
  if (!chosen) return null
  if (topics.length < 2)
    return (
      <span className={cardStyles.topic} data-topic={chosen.id}>
        {chosen.label}
      </span>
    )
  return (
    <span className={styles.pick}>
      <button
        ref={button}
        type="button"
        className={`${cardStyles.topic} ${styles.trigger}`}
        data-topic={chosen.id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('catalogue.answers.topic', { topic: chosen.label })}
        onClick={() => setOpen(!open)}
      >
        {chosen.label}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <Menu
        open={open}
        align="stretch"
        onClose={refocus => {
          setOpen(false)
          if (refocus) button.current?.focus()
        }}
        label={t('requests.topic')}
      >
        {topics.map(entry => (
          <MenuItem
            key={entry.id}
            checked={entry.id === topic}
            onClick={() => {
              setOpen(false)
              onTopic(entry.id)
            }}
          >
            {entry.label}
          </MenuItem>
        ))}
      </Menu>
    </span>
  )
}

export default AnswerTopic
