import Chip from '../../ui/Chip.tsx'
import { AlertCircle, ChevronRight, Moon, Search, SearchX, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { type ServerAccount, createInviteCode } from '../../api.ts'
import { SERVER_HREF, serverHref } from '../../lib/use-hash-route.ts'
import { useIsDesktop } from '../../lib/use-media.ts'
import Button from '../../ui/Button.tsx'
import EmptyState from '../../ui/EmptyState.tsx'
import TextField from '../../ui/TextField.tsx'
import ListColumn from '../ListColumn.tsx'
import toolStyles from '../ListTools.module.css'
import MobilePage from '../MobilePage.tsx'
import navStyles from '../settings/SettingsNav.module.css'
import CodeDialog from '../profiles/CodeDialog.tsx'
import serverStyles from './Server.module.css'
import { type People, dateOf, inactiveSince, usePeople } from './server-people.ts'

interface ListRow {
  id: string
  mark: string
  // The account's photo, in the initial's place.
  photo?: string | null
  // The profile's colour, as everywhere else it shows.
  color?: string
  name: string
  hint: string
  // What the search looks in.
  search: string
  // « Code demandé »: the person waits on a code for a new password.
  flag?: string
  // « Inactif depuis… »: no visit for config.yml's accounts.inactive_after, marked on its square.
  inactive?: string
}

// The initial or the photo, in the profile's colour, with the inactive mark on its edge.
const RowMark = ({ row }: { row: ListRow }) => (
  <span className={serverStyles.markWrap}>
    <span className={`${navStyles.icon} ${serverStyles.mark}`} data-topic={row.color || undefined} aria-hidden="true">
      {row.photo ? <img className={serverStyles.markPhoto} src={row.photo} alt="" /> : row.mark}
    </span>
    {row.inactive && (
      <span className={serverStyles.inactiveMark} title={row.inactive}>
        <Moon size={11} aria-label={row.inactive} />
      </span>
    )}
  </span>
)

// The rows of Réglages' list, as they are: the initial, the name, one line under it; the chevron on a phone. A line
// between rows, as between articles: on a phone across the page, as Le fil's.
const Rows = ({ rows, active }: { rows: ListRow[]; active?: string }) => {
  const phone = !useIsDesktop()
  const list = (
    <ul className={`${navStyles.entries} ${phone ? serverStyles.phoneList : serverStyles.lined}`}>
      {rows.map(row => (
        <li key={row.id}>
          <a
            className={`${navStyles.entry} ${row.id === active ? navStyles.active : ''}`}
            href={`${serverHref('accounts')}/${row.id}`}
            aria-current={row.id === active ? 'page' : undefined}
          >
            <RowMark row={row} />
            <span className={navStyles.text}>
              <span className={navStyles.label}>{row.name}</span>
              <span className={navStyles.hint}>{row.hint}</span>
            </span>
            {row.flag && (
              <Chip tone="warning" size="row">
                {row.flag}
              </Chip>
            )}
            {phone && <ChevronRight size={16} aria-hidden="true" className={navStyles.chevron} />}
          </a>
        </li>
      ))}
    </ul>
  )
  if (phone) return list
  return (
    <div className={`${navStyles.nav} ${navStyles.desktop}`}>
      <div className={navStyles.group}>{list}</div>
    </div>
  )
}

const accountRow = (account: ServerAccount, t: TFunction): ListRow => ({
  id: String(account.id),
  mark: (account.profile?.name ?? account.email).charAt(0).toUpperCase(),
  photo:
    !account.profile || account.profile.photoVersion === null
      ? null
      : `/api/server/accounts/photos/${account.profile.id}?v=${account.profile.photoVersion}`,
  color: account.profile?.color,
  name: account.email,
  // Its name, then the server's admin's role when it has it: who is who at a glance.
  hint: account.profile
    ? [account.profile.name, account.serverAdmin ? t('server.people.account.serverAdmin') : null]
        .filter(Boolean)
        .join(' · ')
    : t('server.people.noProfile'),
  search: `${account.email} ${account.profile?.name ?? ''}`,
  ...(account.codeAskedAt ? { flag: t('server.people.account.codeAsked') } : {}),
  ...(account.suspended ? { flag: t('server.people.account.suspendedFlag') } : {}),
  ...inactiveOf(account, t)
})

const inactiveOf = (account: ServerAccount, t: TFunction) => {
  const since = inactiveSince(account)
  return since === null ? {} : { inactive: t('server.people.account.inactiveSince', { date: dateOf(since) }) }
}

const rowsOf = (loaded: People | null, t: TFunction): ListRow[] =>
  loaded ? loaded.accounts.map(account => accountRow(account, t)) : []

interface SearchProps {
  phone: boolean
  label: string
  query: string
  onQuery: (query: string) => void
}

const PeopleSearch = ({ phone, label, query, onQuery }: SearchProps) => (
  <div className={phone ? toolStyles.phone : toolStyles.desktop}>
    <div className={toolStyles.field} role="search">
      <TextField
        icon={Search}
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={event => onQuery(event.target.value)}
        onClear={() => onQuery('')}
        enterKeyHint="search"
        autoComplete="off"
      />
    </div>
  </div>
)

// Under the accounts, full width; on a phone floating at the screen's bottom, as Le fil's « Charger ».
const InviteButton = () => {
  const { t } = useTranslation()
  const phone = !useIsDesktop()
  const [inviting, setInviting] = useState(false)
  return (
    <div className={serverStyles.invite}>
      <Button icon={UserPlus} look={phone ? 'glass' : 'neutral'} wide={!phone} onClick={() => setInviting(true)}>
        {t('profiles.code.invite')}
      </Button>
      <CodeDialog target={inviting ? null : undefined} onClose={() => setInviting(false)} make={createInviteCode} />
    </div>
  )
}

// What the list shows in place of its rows, if anything.
interface ListState {
  failed: boolean
  empty: boolean
  query: string
}

const listOf = ({ failed, empty, query }: ListState, t: TFunction) => {
  // As every list of the app that cannot load: an empty state in red, at the column's middle.
  if (failed)
    return (
      <EmptyState tone="danger" icon={<AlertCircle size={28} />} title={t('server.people.failed')}>
        {t('common.serverDown')}
      </EmptyState>
    )
  if (empty)
    return (
      <EmptyState icon={<SearchX size={28} />} title={t('lists.nothingFor', { query: query.trim() })}>
        {t('server.people.noMatchAccounts')}
      </EmptyState>
    )
  return null
}

// Comptes: the app's list column on a computer, its list page on a phone, with its search on top as
// Enregistrés and Historique have theirs.
const PeopleList = ({ active }: { active?: string }) => {
  const { t } = useTranslation()
  const phone = !useIsDesktop()
  const { people: loaded, failed: loadFailed } = usePeople()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()

  const all = rowsOf(loaded, t)
  const rows = needle ? all.filter(row => row.search.toLowerCase().includes(needle)) : all

  const title = t('server.titles.accounts')
  const label = t('server.people.searchAccounts')
  const meta = loaded ? t('server.people.accountsMeta', { count: all.length }).toUpperCase() : undefined
  const search = <PeopleSearch phone={phone} label={label} query={query} onQuery={setQuery} />
  // At the column's foot on a computer, as « Charger <jour> » under the articles; under the list on a phone.
  const invite = loaded && !needle && !loadFailed ? <InviteButton /> : null
  const list = listOf(
    { failed: loadFailed, empty: loaded !== null && rows.length === 0 && needle !== '', query },
    t
  ) ?? <Rows rows={rows} active={active} />

  return phone ? (
    <MobilePage
      title={title}
      meta={meta}
      backHref={SERVER_HREF}
      backLabel={t('server.backToServer')}
      footer={invite ?? undefined}
    >
      {loaded && search}
      <div className={serverStyles.phoneRows}>{list}</div>
    </MobilePage>
  ) : (
    <ListColumn
      title={title}
      meta={meta}
      footer={invite ?? undefined}
      pinned={loaded ? search : undefined}
      busy={!loaded && !loadFailed}
    >
      {list}
    </ListColumn>
  )
}

export default PeopleList
