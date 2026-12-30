import { Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { type TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { TopicSummary } from '../api.ts'
import {
  type CatalogueSort,
  MINE_PART,
  NEW_PART,
  REQUESTS_PART,
  NEW_SORTS,
  entriesOf,
  newEntriesOf,
  partsOf
} from '../lib/catalogue.ts'
import { CONFIG } from '../lib/config.ts'
import { getLanguage } from '../lib/i18n.ts'
import { languagesOf } from '../lib/languages.ts'
import { isYoung, useProfiles } from '../lib/profiles.ts'
import { usePendingRequests } from '../lib/requests.ts'
import { backTo } from '../lib/came-from.ts'
import { useIsDesktop } from '../lib/use-media.ts'
import { SETTINGS_HREF, settingsHref, useHashRoute } from '../lib/use-hash-route.ts'
import Copyright from '../ui/Copyright.tsx'
import TextField from '../ui/TextField.tsx'
import { rich } from '../ui/rich.tsx'
import SourcesSection from '../views/settings/sections/SourcesSection.tsx'
import { DAY_MS } from '../../../shared/time.ts'
import { Header } from './AccountPage.tsx'
import AnswersPart from './catalogue/AnswersPart.tsx'
import gridStyles from './catalogue/Catalogue.module.css'
import CatalogueGrid, { SortMenu } from './catalogue/CatalogueGrid.tsx'
import LanguageMenu from './catalogue/LanguageMenu.tsx'
import { Crumb, Side, specialsOf } from './catalogue/CatalogueNav.tsx'
import RequestsPart from './catalogue/RequestsPart.tsx'
import { useCatalogue } from './catalogue/use-catalogue.ts'
import { useRetopic } from './catalogue/use-retopic.tsx'
import styles from './AccountPage.module.css'

// How long a source stays « Nouveau », in days, for Nouveautés' intro.
const NEW_DAYS = Math.round(CONFIG.sources.newFor / DAY_MS)

// The page's explanation under its title.
const introOf = (current: string, teen: boolean, t: TFunction) => {
  if (current === MINE_PART) return t(teen ? 'requests.intro' : 'sources.intro')
  if (current === REQUESTS_PART) return t(teen ? 'catalogue.requests.intro' : 'catalogue.answers.intro')
  if (current === NEW_PART) return t('catalogue.new.intro', { count: NEW_DAYS })
  return t('catalogue.intro')
}

type Catalogue = ReturnType<typeof useCatalogue>

interface GridPartProps {
  catalogue: Catalogue
  parts: TopicSummary[]
  current: string
  label: string
}

// Nouveautés or a topic: its search, its sort, its grid. Par thème only on Nouveautés: in one topic it means A → Z.
const GridPart = ({ catalogue, parts, current, label }: GridPartProps) => {
  const { t } = useTranslation()
  // Each part its own search: a word typed in one does not empty the next.
  const [searches, setSearches] = useState<Record<string, string>>({})
  const [sort, setSort] = useState<CatalogueSort>('az')
  const [lang, setLang] = useState<string | null>(null)
  const retopic = useRetopic({
    topics: catalogue.topics,
    onSaved: () => void catalogue.refresh(),
    onUnauthorized: catalogue.onUnauthorized
  })
  const isNew = current === NEW_PART
  const topicSort = sort === 'topic' ? 'az' : sort
  const search = searches[current] ?? ''
  const topicLabel = (id: string) => parts.find(topic => topic.id === id)?.label ?? id
  const language = getLanguage()
  const shown =
    catalogue.entries &&
    (isNew
      ? newEntriesOf(catalogue.entries, { language, search, sort, topicLabel, lang })
      : entriesOf(catalogue.entries, { topicId: current, language, search, sort: topicSort, lang }))
  // Every language of the catalogue, so a choice stays the same from one topic to the next.
  const languages = languagesOf(catalogue.entries ?? [], language)
  const placeholder = isNew ? t('catalogue.new.search') : t('catalogue.searchIn', { topic: label })
  return (
    <>
      <div className={gridStyles.toolbar}>
        <TextField
          icon={Search}
          type="search"
          value={search}
          onChange={event => setSearches({ ...searches, [current]: event.target.value })}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        <div className={gridStyles.filters}>
          {languages.length > 1 && (
            <LanguageMenu languages={languages} value={lang} onChange={setLang} className={gridStyles.language} />
          )}
          {isNew ? (
            <SortMenu value={sort} onChange={setSort} sorts={NEW_SORTS} />
          ) : (
            <SortMenu value={topicSort} onChange={setSort} />
          )}
        </div>
      </div>
      <CatalogueGrid
        dated={isNew}
        entries={shown}
        topics={parts}
        current={current}
        failed={catalogue.failed}
        busy={catalogue.busy}
        onAdd={catalogue.add}
        onRemove={catalogue.remove}
        onRetopic={retopic.onRetopic}
      />
      {retopic.dialog}
    </>
  )
}

// Who reads: a teen has its sources and its requests here, a parent its teens' requests too; a child stays in Réglages.
const useReader = () => {
  const household = useProfiles({ onError: () => {} })
  const me = household?.profiles.find(profile => profile.id === household.current)
  const teen = me?.kind === 'teen'
  const parent = me?.kind === 'adult' && (household?.profiles.some(isYoung) ?? false)
  const child = me?.kind === 'child'
  useEffect(() => {
    if (child) window.location.replace(settingsHref('sources'))
  }, [child])
  return { teen, parent }
}

// The server's sources, a page apart as Mon compte: Mes sources first, the teens' requests, Nouveautés, then the
// topics, each a grid of cards. It opens on Mes sources, from an address or Réglages; a request's notification opens
// the requests by its own address.
const CataloguePage = () => {
  const { t } = useTranslation()
  const route = useHashRoute()
  const onUnauthorized = useCallback(() => window.location.replace('/'), [])
  const catalogue = useCatalogue(onUnauthorized)
  const { teen, parent } = useReader()
  const waiting = usePendingRequests(parent).length
  const desktop = useIsDesktop()

  // Its topics in alphabetical order, in the sidebar as in the menu. A teen adds none.
  const parts =
    catalogue.entries && !teen
      ? partsOf(catalogue.entries, catalogue.topics).sort((a, b) => a.label.localeCompare(b.label, getLanguage()))
      : []
  const fresh = catalogue.entries ? newEntriesOf(catalogue.entries).length : 0
  const specials = specialsOf({ teen, parent, fresh, waiting }, t)
  const asked = route.name === 'catalogue' ? route.part : null
  const item = route.name === 'catalogue' ? route.item : undefined
  const special = specials.find(entry => entry.id === asked)
  const topic = parts.find(entry => entry.id === asked)
  const current = special?.id ?? topic?.id ?? MINE_PART
  const label = special?.label ?? topic?.label ?? t('catalogue.mine.title')
  const intro = introOf(current, teen, t)

  const body = () => {
    if (current === MINE_PART)
      return (
        <SourcesSection
          bare
          topics={catalogue.topics}
          layout={desktop ? 'desktop' : 'phone'}
          onUnauthorized={onUnauthorized}
        />
      )
    if (current === REQUESTS_PART) return teen ? <RequestsPart /> : <AnswersPart item={item} />
    return <GridPart catalogue={catalogue} parts={parts} current={current} label={label} />
  }

  return (
    <div className={styles.page}>
      <Header back={backTo('#/catalogue', SETTINGS_HREF)} />
      <div className={styles.frame}>
        <div className={styles.view}>
          <div className={styles.wrap}>
            <Side parts={parts} specials={specials} current={current} />
            <main className={`${styles.main} ${gridStyles.wide}`}>
              <Crumb parts={parts} specials={specials} current={current} />
              <div className={styles.head}>
                <span className={styles.kicker}>{t('catalogue.title')}</span>
                <h1 className={styles.title}>
                  {label}
                  <span className={styles.dot} aria-hidden="true" />
                </h1>
              </div>
              <p className={styles.intro}>{rich(intro)}</p>
              {body()}
            </main>
          </div>
        </div>
        <footer className={styles.foot}>
          <Copyright />
        </footer>
      </div>
    </div>
  )
}

export default CataloguePage
