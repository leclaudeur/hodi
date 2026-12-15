import { SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type AccountView, type ChildAccount, type ParentInvitation, getChildren } from '../../api.ts'
import { showSaved } from '../../lib/toast.ts'
import { youngProfileHref } from '../../lib/use-hash-route.ts'
import ProfileAvatar from '../../ui/ProfileAvatar.tsx'
import StatusLine from '../../ui/StatusLine.tsx'
import CreateChildDialog from '../../views/profiles/CreateChildDialog.tsx'
import ParentInvitations from '../../views/profiles/ParentInvitations.tsx'
import { RowButton } from '../../views/settings/SettingRow.tsx'
import RowsSkeleton from '../../views/settings/SettingsSkeleton.tsx'
import styles from '../../views/settings/Settings.module.css'
import AddChildCard from './AddChildCard.tsx'
import ParentalCodeCard from './ParentalCodeCard.tsx'

const useChildren = () => {
  const [children, setChildren] = useState<ChildAccount[] | null>(null)
  const [invitations, setInvitations] = useState<ParentInvitation[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    getChildren()
      .then(loaded => {
        setChildren(loaded.children)
        setInvitations(loaded.invitations)
      })
      .catch(() => setFailed(true))
  }, [])
  return { children, setChildren, invitations, setInvitations, failed }
}

const ChildRow = ({ child }: { child: ChildAccount }) => {
  const { t } = useTranslation()
  const kind = t(`profileForm.kinds.${child.kind}`)
  return (
    <li className={styles.row}>
      <ProfileAvatar
        profile={{
          id: child.profileId,
          name: child.name,
          color: child.color,
          photoVersion: child.photoVersion,
          avatar: child.avatar
        }}
        size={44}
      />
      <span className={styles.rowText}>
        <span className={styles.rowLabel}>{child.name}</span>
        <span className={styles.rowHint}>{child.handle ? `@${child.handle} · ${kind}` : kind}</span>
      </span>
      <RowButton
        label={t('young.manage')}
        ariaLabel={t('young.manageLabel', { name: child.name })}
        icon={SlidersHorizontal}
        href={youngProfileHref(child.profileId)}
      />
    </li>
  )
}

interface ChildrenPartProps {
  account: AccountView
  onAccount: (next: AccountView) => void
}

// Mon compte › Mes enfants: the teens' and children's accounts this parent runs, a new one, and the adult's own Code
// parental.
const ChildrenPart = ({ account, onAccount }: ChildrenPartProps) => {
  const { t } = useTranslation()
  const { children, setChildren, invitations, setInvitations, failed } = useChildren()
  const [creating, setCreating] = useState(false)
  if (failed) return <StatusLine tone="error">{t('children.loadFailed')}</StatusLine>
  if (!children) return <RowsSkeleton rows={2} lead="round" end="button" />
  return (
    <>
      <ParentInvitations
        invitations={invitations}
        onAnswered={(childId, child) => {
          const left = invitations.filter(invitation => invitation.childId !== childId)
          setInvitations(left)
          // The count on Mes enfants follows.
          onAccount({ ...account, parentInvitations: left.length })
          if (child) setChildren([...children, child])
        }}
      />
      {/* Under the requests, its own label: a request is never read as one of the children. */}
      {invitations.length > 0 && <h2 className={styles.label}>{t('children.listTitle')}</h2>}
      {children.length > 0 && (
        <ul className={styles.card}>
          {children.map(child => (
            <ChildRow key={child.accountId} child={child} />
          ))}
        </ul>
      )}
      <AddChildCard onAdd={() => setCreating(true)} />
      {/* Only for a parent: it guards a device a child is signed in on. Once on, it stays, so it can be turned off. */}
      {(children.length > 0 || account.parentalCode) && <ParentalCodeCard account={account} onAccount={onAccount} />}
      <CreateChildDialog
        open={creating}
        taken={children.map(child => child.color)}
        onClose={() => setCreating(false)}
        onCreated={child => {
          setCreating(false)
          setChildren([...children, child])
          showSaved(t('children.create.done', { name: child.name }))
          window.location.hash = youngProfileHref(child.profileId)
        }}
      />
    </>
  )
}

export default ChildrenPart
