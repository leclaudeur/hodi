import { useEffect } from 'react'
import { MINE_PART } from '../../lib/catalogue.ts'
import { useProfiles } from '../../lib/profiles.ts'
import { type SettingsSection, catalogueHref } from '../../lib/use-hash-route.ts'

// A child's sources stay in Réglages; everyone else's are the catalogue's Mes sources.
export const useSourcesInSettings = () => {
  const household = useProfiles({ onError: () => {} })
  const me = household?.profiles.find(profile => profile.id === household.current)
  return me?.kind === 'child'
}

// Réglages opens on Sources where they are its own, else on Thèmes.
export const useFirstSection = (): SettingsSection => (useSourcesInSettings() ? 'sources' : 'themes')

// Réglages › Sources from an address or a link of before: the catalogue's Mes sources, for whoever has it there.
export const useSourcesMoved = (section: SettingsSection | null) => {
  const here = useSourcesInSettings()
  const household = useProfiles({ onError: () => {} })
  const moved = household != null && section === 'sources' && !here
  useEffect(() => {
    if (moved) window.location.replace(catalogueHref(MINE_PART))
  }, [moved])
  return moved
}
