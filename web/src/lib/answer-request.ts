import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type SourceRequest, type YouthTopic, answerSourceRequest, getYouthTopics } from '../api.ts'
import { setPendingRequests } from './requests.ts'
import { showError, showSaved } from './toast.ts'

// Where a new source goes when the teen's themes cannot be read.
const DEFAULT_TOPIC = 'world'

// The teen's themes the source may go under, and the one it goes under.
const useRequestTopics = (profileId: number) => {
  const [topics, setTopics] = useState<YouthTopic[] | null>(null)
  const [topic, setTopic] = useState(DEFAULT_TOPIC)
  useEffect(() => {
    getYouthTopics(profileId)
      .then(all => {
        const shown = all.filter(entry => entry.on)
        setTopics(shown)
        if (!shown.some(entry => entry.id === DEFAULT_TOPIC) && shown[0]) setTopic(shown[0].id)
      })
      .catch(() => setTopics([]))
  }, [profileId])
  return { topics, topic, setTopic }
}

// A teen's request answered from its card: the theme it goes under, then Accepter or Refuser. A channel goes to
// « Vidéos », where the server files it: no theme to choose.
export const useRequestAnswer = (request: SourceRequest, name: string) => {
  const { t } = useTranslation()
  const { topics, topic, setTopic } = useRequestTopics(request.profileId)
  const [busy, setBusy] = useState<'accept' | 'refuse' | null>(null)
  const channel = request.source.kind === 'video'

  const answer = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'refuse')
    try {
      const chosen = accept && !channel && topics?.length ? [topic] : undefined
      setPendingRequests(await answerSourceRequest(request.id, accept, chosen))
      showSaved(accept ? t('requests.accepted', { source: request.source.name, name }) : t('requests.refused'))
    } catch {
      showError(t('requests.answerFailed'))
      setBusy(null)
    }
  }

  return { topics: channel ? null : topics, topic, setTopic, busy, answer }
}

// The site of a source asked for, shown under its name.
export const hostOf = (source: { domains: string[]; url: string }) =>
  source.domains[0] ?? (URL.canParse(source.url) ? new URL(source.url).hostname : '')
