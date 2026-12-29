import { EyeOff, Plus, Rss, Search } from 'lucide-react'
import EmptyState from '../../../ui/EmptyState.tsx'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SourceStatus, TopicInfo } from '../../../api.ts'
import { type CatalogueSort, NEW_SORTS } from '../../../lib/catalogue.ts'
import { setMySources, usePreferences } from '../../../lib/preferences.ts'
import { SortMenu } from '../../../pages/catalogue/CatalogueGrid.tsx'
import LanguageMenu from '../../../pages/catalogue/LanguageMenu.tsx'
import { getLanguage } from '../../../lib/i18n.ts'
import { languagesOf } from '../../../lib/languages.ts'
import { showSaved } from '../../../lib/toast.ts'
import { isYoung, useProfiles } from '../../../lib/profiles.ts'
import { useSourceEngagement, useSourceStatuses } from '../../../lib/settings-data.ts'
import AddSourceCard from '../../../ui/AddSourceCard.tsx'
import Button from '../../../ui/Button.tsx'
import StatusLine from '../../../ui/StatusLine.tsx'
import TextField from '../../../ui/TextField.tsx'
import SectionPage from '../SectionPage.tsx'
import RowsSkeleton from '../SettingsSkeleton.tsx'
import AddSourceDialog, { type AddSourceRequest } from './AddSourceDialog.tsx'
import AskSourceDialog from './AskSourceDialog.tsx'
import sourceStyles from './SourcesSection.module.css'
import { type SourceFilter, StatusSelect, TopicFilter } from './SourceFilters.tsx'
import MySourceCard from './MySourceCard.tsx'
import { GridSection } from './SourceGrids.tsx'
import SourceTopicsDialog, { type TopicsEdit } from './SourceTopicsDialog.tsx'
import { filterSources, gridsOf } from './sources-model.ts'
import { useSourceActions } from './use-source-actions.tsx'

interface SourcesSectionProps {
  // In the catalogue's Mes sources, without Réglages' page around it: everyone's but a child's.
  bare?: boolean
  topics: TopicInfo[]
  layout: 'desktop' | 'phone'
  onUnauthorized: () => void
}

// The profile reading the list: a young one reads the sources its parents gave it and adds, changes and removes none.
// A teen asks for one.
const useReader = () => {
  const household = useProfiles({ onError: () => {} })
  const current = household?.current
  const me = household?.profiles.find(profile => profile.id === current)
  const young = me ? isYoung(me) : false
  const teen = me?.kind === 'teen'
  return { current, admin: household?.serverAdmin === true, young, teen }
}

// The page's state: the sources, the profile reading them, the filters and the dialogs.
const useSourcesPage = (topics: TopicInfo[], onUnauthorized: () => void, bare: boolean) => {
  const { t } = useTranslation()
  const { value: sources, failed, replace } = useSourceStatuses(onUnauthorized)
  const { value: engagement } = useSourceEngagement(onUnauthorized)
  const preferences = usePreferences()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SourceFilter>('all')
  // Some topics' sources only: a long list is easier to go through.
  const [topicFilter, setTopicFilter] = useState<string[]>([])
  const [adding, setAdding] = useState<AddSourceRequest | null>(null)
  const reader = useReader()
  const [asking, setAsking] = useState(false)
  const hiddenSources = preferences.hiddenSources
  const actions = useSourceActions({ replace, adding, setAdding, onUnauthorized })
  const [editing, setEditing] = useState<TopicsEdit | null>(null)
  const [sort, setSort] = useState<CatalogueSort>('az')
  const [lang, setLang] = useState<string | null>(null)

  // « Mes sources » only: the others are in the catalogue.
  const mine = sources?.filter(source => !hiddenSources.includes(source.id))
  const list = filterSources({ sources: mine, topics, hiddenSources, engagement, search, filter, topicFilter, lang })
  const languages = languagesOf(mine ?? [], getLanguage())
  const grids = gridsOf(list.shown, sort, id => list.topicsOf(id)[0]?.label ?? '')
  const browsing = list.chosen === 'all' && list.chosenTopics.length === 0 && !list.wanted && lang === null

  const takeOut = (source: SourceStatus) => {
    setMySources([source.id], false, { quiet: true })
    showSaved(t('catalogue.removed', { name: source.name }))
  }
  const add = () => setAdding({ topicId: list.chosenTopics[0] ?? null, replacing: null })

  return {
    ...{ bare, sources, failed, search, setSearch, setFilter, setTopicFilter, adding, setAdding, add, sort, setSort },
    ...{
      reader,
      asking,
      setAsking,
      actions,
      editing,
      setEditing,
      list,
      grids,
      browsing,
      takeOut,
      lang,
      setLang,
      languages
    }
  }
}

type SourcesPage = ReturnType<typeof useSourcesPage>

// One card per source, its other actions as rounds: none for a young profile, which only takes one out.
const cardOf = (page: SourcesPage) => (source: SourceStatus) => {
  const { reader, list, actions } = page
  const sourceTopics = list.topicsOf(source.id)
  const mine = reader.admin || (source.addedBy !== undefined && source.addedBy === reader.current)
  const low = list.lowOf(source.id) !== null
  const replace =
    low && !reader.young
      ? () => page.setAdding({ topicId: sourceTopics[0]?.id ?? null, replacing: { id: source.id, name: source.name } })
      : null
  const retopic =
    mine && !reader.young && source.kind === 'article' && sourceTopics.length > 0
      ? () => page.setEditing({ id: source.id, name: source.name, topicIds: sourceTopics.map(topic => topic.id) })
      : null
  return (
    <MySourceCard
      key={source.id}
      source={source}
      topics={sourceTopics}
      chosenTopics={list.chosenTopics}
      low={low}
      replace={replace}
      retopic={retopic}
      // Deleting takes it from everyone who reads it: the server's admin's call. The others take it out of theirs.
      deletable={reader.admin && source.addedBy !== undefined}
      removing={actions.removing === source.id}
      onRemove={() => actions.remove(source)}
      onTakeOut={() => page.takeOut(source)}
    />
  )
}

// The dashed card that adds a source, first in Mes sources; a teen's asks its parents for one, a child's is none.
const AddCard = ({ page }: { page: SourcesPage }) => {
  const { t } = useTranslation()
  const { reader } = page
  if (reader.young && !reader.teen) return null
  if (reader.teen)
    return (
      <AddSourceCard
        title={t('sourceCard.askTitle')}
        text={t('sourceCard.askText')}
        label={t('sourceCard.ask')}
        tour="ask-source"
        onAdd={() => page.setAsking(true)}
      />
    )
  return (
    <AddSourceCard
      title={t('sourceCard.addTitle')}
      text={t('sourceCard.addText')}
      label={t('sourceCard.add')}
      tour="add-source"
      onAdd={page.add}
    />
  )
}

// The grids, or why there are none: still loading, failed, or nothing matches.
const SourceGrids = ({ page }: { page: SourcesPage }) => {
  const { t } = useTranslation()
  const { list, grids, reader } = page
  if (page.failed) return <StatusLine tone="error">{t('sources.loadFailed')}</StatusLine>
  if (!page.sources) return <RowsSkeleton rows={4} lead="none" hint={false} end="round" />
  if (list.shown.length === 0 && !page.browsing) return <StatusLine tone="info">{t('sources.noMatch')}</StatusLine>
  if (page.bare && list.shown.length === 0)
    return (
      <EmptyState
        icon={<Rss size={24} />}
        title={t('catalogue.mineEmpty.title')}
        compact
        actions={
          reader.teen ? undefined : (
            <Button icon={Plus} onClick={page.add}>
              {t('sourceCard.add')}
            </Button>
          )
        }
      >
        {t('catalogue.mineEmpty.text')}
      </EmptyState>
    )
  const card = cardOf(page)
  const hideLow = (sources: SourceStatus[]) =>
    list.chosen === 'low' &&
    sources.length > 0 && (
      <Button compact look="danger" icon={EyeOff} onClick={() => page.actions.hideLow(sources)}>
        {t('sources.hideAll')}
      </Button>
    )
  return (
    <>
      <GridSection
        title={reader.young ? t('requests.byParents') : t('sources.groups.mine')}
        count={grids.mine.length}
        action={hideLow(grids.mine)}
      >
        {page.browsing && <AddCard page={page} />}
        {grids.mine.map(card)}
      </GridSection>
      {grids.base.length > 0 && (
        <GridSection title={t('sources.groups.base')} count={grids.base.length} action={hideLow(grids.base)}>
          {grids.base.map(card)}
        </GridSection>
      )}
    </>
  )
}

// Every feed as a card, in two grids: the account's own, then the base sources (the first card adds one, by link or
// with the AI). Beside the search, the filters find the little-read, the failing ones, and a topic's, and the sort.
const SourcesSection = ({ bare = false, topics, layout, onUnauthorized }: SourcesSectionProps) => {
  const { t } = useTranslation()
  const page = useSourcesPage(topics, onUnauthorized, bare)
  const { list, reader } = page
  const content = (
    <>
      <div className={sourceStyles.toolbar}>
        <TextField
          icon={Search}
          type="search"
          value={page.search}
          onChange={event => page.setSearch(event.target.value)}
          placeholder={t('sources.search')}
          aria-label={t('sources.searchLabel')}
        />
        {list.counts && (
          <div className={sourceStyles.filters}>
            {page.languages.length > 1 && (
              <LanguageMenu
                languages={page.languages}
                value={page.lang}
                onChange={page.setLang}
                className={sourceStyles.language}
              />
            )}
            <SortMenu value={page.sort} onChange={page.setSort} sorts={NEW_SORTS} />
            <StatusSelect value={list.chosen} counts={list.counts} onChange={page.setFilter} />
            {/* In the catalogue, its sidebar's topics do this. */}
            {!bare && list.filterTopics.length > 1 && (
              <TopicFilter topics={list.filterTopics} selected={list.chosenTopics} onChange={page.setTopicFilter} />
            )}
          </div>
        )}
      </div>

      <SourceGrids page={page} />

      <SourceTopicsDialog
        topics={topics}
        editing={page.editing}
        onEditing={page.setEditing}
        onUnauthorized={onUnauthorized}
      />

      <AskSourceDialog open={page.asking} onClose={() => page.setAsking(false)} />

      <AddSourceDialog
        topics={topics}
        request={page.adding}
        onClose={() => page.setAdding(null)}
        onAdded={page.actions.added}
        onUnauthorized={onUnauthorized}
      />
    </>
  )
  if (bare) return content
  return (
    <SectionPage
      title={t('settings.nav.sources')}
      intro={t(reader.young ? 'requests.intro' : 'sources.intro')}
      layout={layout}
      wide
    >
      {content}
    </SectionPage>
  )
}

export default SourcesSection
