import { Inbox, ListTree, Rss, Send, Sparkle } from 'lucide-react'
import { useState } from 'react'
import { type TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { TopicSummary } from '../../api.ts'
import { MINE_PART, NEW_PART, REQUESTS_PART } from '../../lib/catalogue.ts'
import { catalogueHref } from '../../lib/use-hash-route.ts'
import Button from '../../ui/Button.tsx'
import Menu, { MenuItem } from '../../ui/Menu.tsx'
import TopicIcon from '../../ui/TopicIcon.tsx'
import styles from '../AccountPage.module.css'
import Count from '../../ui/Count.tsx'

// The parts above the topics: Mes sources, then a parent's Demandes and Nouveautés, or a teen's Mes demandes.
export interface Special {
  id: string
  icon: typeof Rss
  label: string
  count: number
  isNew?: boolean
}

interface Who {
  teen: boolean
  parent: boolean
  // Sources new this week, and teens' requests waiting for an answer.
  fresh: number
  waiting: number
}

export const specialsOf = ({ teen, parent, fresh, waiting }: Who, t: TFunction): Special[] => {
  const mine = { id: MINE_PART, icon: Rss, label: t('catalogue.mine.title'), count: 0 }
  if (teen) return [mine, { id: REQUESTS_PART, icon: Send, label: t('catalogue.requests.title'), count: 0 }]
  return [
    mine,
    ...(parent ? [{ id: REQUESTS_PART, icon: Inbox, label: t('catalogue.answers.title'), count: waiting }] : []),
    { id: NEW_PART, icon: Sparkle, label: t('catalogue.new.title'), count: fresh, isNew: true }
  ]
}

interface NavProps {
  parts: TopicSummary[]
  specials: Special[]
  current: string
}

export const Side = ({ parts, specials, current }: NavProps) => {
  const { t } = useTranslation()
  return (
    <nav className={styles.side} aria-label={t('catalogue.title')}>
      <span className={styles.group}>{t('catalogue.title')}</span>
      {specials.map(({ id, icon: Icon, label, count, isNew }) => (
        <a key={id} href={catalogueHref(id)} aria-current={current === id ? 'page' : undefined}>
          <span className={isNew ? `${styles.sq} ${styles.topicSq}` : styles.sq} data-new={isNew ? '' : undefined}>
            <Icon size={14} />
          </span>
          {label}
          {count > 0 && <Count>{count}</Count>}
        </a>
      ))}
      {parts.length > 0 && <span className={`${styles.group} ${styles.groupNext}`}>{t('catalogue.new.topics')}</span>}
      {parts.map(topic => (
        <a
          key={topic.id}
          href={catalogueHref(topic.id)}
          aria-current={topic.id === current ? 'page' : undefined}
          data-tour={`catalogue-${topic.id}`}
        >
          <span className={`${styles.sq} ${styles.topicSq}`} data-topic={topic.id}>
            <TopicIcon topicId={topic.id} size={14} />
          </span>
          {topic.label}
        </a>
      ))}
    </nav>
  )
}

// Phone and tablet: the parts in a menu under the header, as Mon compte's.
export const Crumb = ({ parts, specials, current }: NavProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const go = (id: string) => {
    setOpen(false)
    window.location.assign(catalogueHref(id))
  }
  return (
    <div className={styles.crumb}>
      <span className={styles.group}>{t('catalogue.title')}</span>
      <span className={styles.sections}>
        <Button
          compact
          icon={ListTree}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          data-tour="catalogue-parts"
        >
          {t('catalogue.parts')}
          {specials.some(special => special.count > 0 && !special.isNew) && (
            <span className={styles.waiting} aria-hidden="true" />
          )}
        </Button>
        <Menu open={open} onClose={() => setOpen(false)} label={t('catalogue.parts')} align="end">
          {specials.map(({ id, icon, label, count }) => (
            <MenuItem key={id} icon={icon} checked={current === id} count={count || undefined} onClick={() => go(id)}>
              {label}
            </MenuItem>
          ))}
          {parts.map(topic => (
            <MenuItem
              key={topic.id}
              lead={<TopicIcon topicId={topic.id} size={16} />}
              checked={topic.id === current}
              tour={`catalogue-${topic.id}`}
              onClick={() => go(topic.id)}
            >
              {topic.label}
            </MenuItem>
          ))}
        </Menu>
      </span>
    </div>
  )
}
