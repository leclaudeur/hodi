import type { UserAccountStore } from '../db/user-account-store.ts'

// An account's family: its parents, its children, the children of its parents and the other parents of its children.
// Sharing keeps a teen or a child within it, and the game's ranking shows only it.
export const familyOf = (accounts: UserAccountStore) => (accountId: number) => {
  const childrenOf = (parentId: number) => accounts.young.childrenOf(parentId).map(child => child.accountId)
  const parentsOf = (childId: number) => accounts.young.invitations.parentsOf(childId)
  const parents = parentsOf(accountId)
  const children = childrenOf(accountId)
  const family = [...parents, ...children, ...parents.flatMap(childrenOf), ...children.flatMap(parentsOf)]
  return new Set(family.filter(id => id !== accountId))
}
