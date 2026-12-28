import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { SourceRequest } from '../../api.ts'
import { siteOf } from '../../lib/source-host.ts'
import RoundButton from '../../ui/RoundButton.tsx'

// The site, in a new tab, as on every source card.
const OpenSite = ({ request }: { request: SourceRequest }) => {
  const { t } = useTranslation()
  const site = siteOf(request.source)
  if (!site) return null
  return (
    <RoundButton
      size={34}
      icon={ExternalLink}
      label={t('addSource.seeSite', { name: request.source.name })}
      title={t('catalogue.openSite')}
      href={site}
      external
    />
  )
}

export default OpenSite
