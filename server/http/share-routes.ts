import express from 'express'
import type { GameStore } from '../db/game-store.ts'
import { SHARES_RETENTION_MS } from '../db/user-store.ts'
import { textsIn } from '../i18n.ts'
import type { FollowedAlerts } from '../news/followed-alerts.ts'
import type { NewsService } from '../news/news-service.ts'
import { profileIdOf } from './profile-routes.ts'
import { type HandleLookups, handleLookups } from './share-lookups.ts'
import { type SharePeople, type SharePeopleOptions, sharePeople } from './share-people.ts'
import { CONFIG } from '../fixed-config.ts'

// How many @usernames a profile may look up in a minute: enough to type a few, too few to list the server's people.
const LOOKUPS_PER_MINUTE = CONFIG.shares.lookupsPerMinute

// People one share goes to at most.
const MAX_RECIPIENTS = CONFIG.shares.maxRecipients

// The word sent with a share.
const MAX_SHARE_NOTE_LENGTH = CONFIG.shares.noteMaxLength
// No word, or a word short enough.
const noteOk = (note: unknown) =>
  note === undefined || note === null || (typeof note === 'string' && note.length <= MAX_SHARE_NOTE_LENGTH)

// What the reader of a shared article can send back.
const REACTIONS = ['👍', '❤️', '😂', '😮']

interface ShareRoutesOptions extends SharePeopleOptions {
  news: NewsService
  game?: GameStore
  alerts?: FollowedAlerts
  now: () => number
}

// "Partages": articles sent between people, and the emoji sent back.
export const shareRoutes = (options: ShareRoutesOptions) => {
  const router = express.Router()
  const people = sharePeople(options)
  const lookups = handleLookups(LOOKUPS_PER_MINUTE)
  mountPeopleRoutes(router, options, people, lookups)
  mountShareRoutes(router, options, people, lookups)
  mountReactionRoutes(router, options, people)
  return router
}

const mountPeopleRoutes = (
  router: express.Router,
  { users, profiles }: ShareRoutesOptions,
  people: SharePeople,
  lookups: HandleLookups
) => {
  const meOf = (response: express.Response) => profiles?.get(profileIdOf(response)) ?? null

  // "Envoyer à…": the people offered at once, and whether others can be found by their @username (an adult's own).
  router.get('/me/share-targets', (request, response) => {
    const me = meOf(response)
    const offered = me ? people.offered(me, request) : []
    const byHandle = me !== null && people.findsByHandle(me)
    response.json({ people: offered.map(people.personOf), byHandle })
  })

  // An @username typed in "Envoyer à…": the same null for nobody, sharing off and a young one outside the family.
  router.get('/me/share-targets/:handle', lookups.middleware, (request, response) => {
    const me = meOf(response)
    const to = me && people.findsByHandle(me) ? people.byHandle(me, String(request.params.handle)) : null
    response.json({ person: to ? people.personOf(to) : null })
  })

  // Réglages › Partages: the people whose shares this profile can turn off, those it turned off included.
  router.get('/me/share-senders', (request, response) => {
    const me = meOf(response)
    if (!me) {
      response.json({ people: [] })
      return
    }
    const known = new Set([...people.mutedBy(me.id), ...users(me.id).sharedWith()])
    const offered = new Set(people.offered(me, request).map(profile => profile.id))
    const senders = (profiles?.everyone() ?? []).filter(
      profile => profile.id !== me.id && (offered.has(profile.id) || known.has(profile.id))
    )
    response.json({ people: senders.map(people.personOf) })
  })
}

const mountShareRoutes = (
  router: express.Router,
  { users, profiles, news, game, alerts, now }: ShareRoutesOptions,
  { sharingOn, mutedBy, receiversOf, personOf }: SharePeople,
  lookups: HandleLookups
) => {
  router.get('/me/shares', (_request, response) => {
    const profileId = profileIdOf(response)
    if (!sharingOn(profileId)) {
      response.json({ items: [] })
      return
    }
    const senders = new Map(
      (profiles?.everyone() ?? [])
        .filter(other => other.id !== profileId && sharingOn(other.id))
        .map(other => [other.id, other])
    )
    const muted = mutedBy(profileId)
    // Each with who sent it: often someone whose profile is not on this device.
    response.json({
      items: users(profileId)
        .shares(now() - SHARES_RETENTION_MS)
        .flatMap(share => {
          const sender = senders.get(share.from)
          return sender && !muted.includes(share.from) ? [{ ...share, person: personOf(sender) }] : []
        })
    })
  })

  router.post('/me/shares', async (request, response) => {
    const profileId = profileIdOf(response)
    const { articleId, to, note } = (request.body ?? {}) as { articleId?: unknown; to?: unknown; note?: unknown }
    const handles = Array.isArray(to) ? to.filter(entry => typeof entry === 'string').length : 0
    if (handles > 0 && !(await lookups.spend(response, handles))) {
      lookups.refuse(response)
      return
    }
    const me = profiles?.get(profileId) ?? null
    const receivers = me && Array.isArray(to) && to.length <= MAX_RECIPIENTS ? receiversOf(me, to, request) : null
    if (typeof articleId !== 'string' || !noteOk(note) || !receivers || receivers.length === 0) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    const [item] = news.history([articleId])
    if (!item) {
      response.status(404).json({ error: 'not_found' })
      return
    }
    const sender = users(profileId)
    const word = typeof note === 'string' && note.trim() !== '' ? note.trim() : null
    receivers.forEach(id => sender.shareTo(id, item, now(), word))
    if (word) game?.recordShare(profileId, articleId, now())
    response.json({ ok: true })

    // The other profiles' devices hear of it, each in its profile's language; the share itself is already kept.
    const from = profiles?.find(profileId)?.name
    for (const id of receivers) {
      const video = item.kind === 'video' || item.kind === 'podcast'
      const t = textsIn(news.languageOf(id))
      void alerts?.notifyShare(id, {
        title: t(`push.shared.${item.kind}`, { name: from ?? t('push.someone') }),
        body: word ? t('push.note', { note: word, title: item.title }) : item.title,
        url: video ? `#/videos/${encodeURIComponent(articleId)}` : `#/article/${encodeURIComponent(articleId)}`,
        tag: `share:${articleId}`,
        badge: null
      })
    }
  })
}

const mountReactionRoutes = (
  router: express.Router,
  { users, profiles, news, game, alerts, now }: ShareRoutesOptions,
  { sharingOn, personOf }: SharePeople
) => {
  // An emoji back to whoever sent the article ("Léa a réagi ❤️"), changed or taken back at will.
  router.post('/me/shares/reaction', (request, response) => {
    const profileId = profileIdOf(response)
    const { articleId, from, reaction } = (request.body ?? {}) as {
      articleId?: unknown
      from?: unknown
      reaction?: unknown
    }
    if (
      typeof articleId !== 'string' ||
      typeof from !== 'number' ||
      !(reaction === null || (typeof reaction === 'string' && REACTIONS.includes(reaction)))
    ) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    const result = users(profileId).react(articleId, from, reaction, now())
    if (!result) {
      response.status(404).json({ error: 'not_found' })
      return
    }
    if (result.changed && reaction !== null) game?.recordReaction(from, articleId, profileId, now())
    response.json({ ok: true })

    // Its sender hears of a new one, unless it turned sharing off since.
    if (!result.changed || reaction === null || !sharingOn(from)) return
    const { item } = result
    const name = profiles?.find(profileId)?.name
    const video = item.kind === 'video' || item.kind === 'podcast'
    const t = textsIn(news.languageOf(from))
    void alerts?.notifyShare(
      from,
      {
        title: t('push.reacted', { name: name ?? t('push.someone'), reaction }),
        body: typeof item.title === 'string' ? item.title : '',
        url: video ? `#/videos/${encodeURIComponent(articleId)}` : `#/article/${encodeURIComponent(articleId)}`,
        tag: `reaction:${articleId}:${profileId}`,
        badge: null
      },
      'reactions'
    )
  })

  // The reactions to what this profile sent, until "Partages" shows them, each with who reacted: often someone whose
  // profile is not on this device.
  router.get('/me/shares/reactions', (_request, response) => {
    const profileId = profileIdOf(response)
    const known = new Map((profiles?.everyone() ?? []).map(profile => [profile.id, profile]))
    const reactions = sharingOn(profileId) ? users(profileId).reactions() : []
    response.json({
      items: reactions.flatMap(entry => {
        const to = known.get(entry.to)
        return to ? [{ ...entry, person: personOf(to) }] : []
      })
    })
  })

  router.post('/me/shares/reactions/seen', (request, response) => {
    const { until } = (request.body ?? {}) as { until?: unknown }
    if (typeof until !== 'number' || !Number.isFinite(until)) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    users(profileIdOf(response)).markReactionsSeen(until)
    response.json({ ok: true })
  })
}
