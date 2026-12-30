import { useState } from 'react'
import type { TopicInfo } from '../../api.ts'
import type { CatalogueEntry } from '../../lib/catalogue.ts'
import { useProfiles } from '../../lib/profiles.ts'
import SourceTopicsDialog, { type TopicsEdit } from '../../views/settings/sections/SourceTopicsDialog.tsx'

interface RetopicOptions {
  topics: TopicInfo[]
  onSaved: () => void
  onUnauthorized: () => void
}

// The server admin changes any source's topics from its card, for everyone who reads it: no need to follow it first.
export const useRetopic = ({ topics, onSaved, onUnauthorized }: RetopicOptions) => {
  const admin = useProfiles({ onError: () => {} })?.serverAdmin === true
  const [editing, setEditing] = useState<TopicsEdit | null>(null)
  const onRetopic = admin
    ? (entry: CatalogueEntry) => setEditing({ id: entry.id, name: entry.name, topicIds: entry.topicIds })
    : undefined
  const dialog = (
    <SourceTopicsDialog
      topics={topics}
      editing={editing}
      onEditing={setEditing}
      onUnauthorized={onUnauthorized}
      onSaved={onSaved}
    />
  )
  return { onRetopic, dialog }
}
