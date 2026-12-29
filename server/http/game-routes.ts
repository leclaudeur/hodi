import express from 'express'
import type { GameStore } from '../db/game-store.ts'
import type { ProfileStore } from '../db/profile-store.ts'
import type { UserAccountStore } from '../db/user-account-store.ts'
import { familyOf } from './family.ts'
import type { NewsService } from '../news/news-service.ts'
import { profileIdOf, requireServerAdmin } from './profile-routes.ts'
import { idParam } from './id-param.ts'

// What the server knows of an article or a video read, for the game: its kind, its theme, when it came out.
export const readFactsOf = (news: NewsService) => (id: string) => {
  const [item] = news.history([id])
  if (!item) return null
  const published = item.publishedAt === null ? NaN : Date.parse(item.publishedAt)
  return {
    kind: item.kind === 'article' ? ('article' as const) : ('video' as const),
    topicId: item.kind === 'article' ? item.topicId : null,
    publishedAt: Number.isFinite(published) ? published : null
  }
}

interface GameRoutesOptions {
  game: GameStore
  news: NewsService
  profiles?: ProfileStore
  // The accounts and their families; absent in tests without accounts.
  accounts?: UserAccountStore
  now: () => number
}

// The profiles the ranking shows the one asking: itself and its family's, wherever they read. Never another adult's
// who only shares the device. A profile with no account is the household of before: the device's profiles.
const rankedOf = ({ profiles, accounts }: GameRoutesOptions, profileId: number) => {
  const account = accounts?.ofProfile(profileId)
  if (!accounts || !account) return profiles?.list() ?? []
  const ids = [account.id, ...familyOf(accounts)(account.id)].map(id => accounts.profileOf(id))
  return ids.flatMap(id => (typeof id === 'number' ? (profiles?.find(id) ?? []) : []))
}

// The themes the all-rounder badge asks for: those with sources.
const gameTopicsOf = (news: NewsService) => () =>
  news.catalog.topics.filter(topic => topic.sources.length > 0).map(topic => topic.id)

// The household game: this profile's points, level, week and badges; the badge on its avatar.
export const gameRoutes = (options: GameRoutesOptions) => {
  const router = express.Router()
  mountOwnGameRoutes(router, options)
  mountHouseholdGameRoutes(router, options)
  return router
}

// The profile asking: its sheet, its badge, what it has seen.
const mountOwnGameRoutes = (router: express.Router, { game, news, now }: GameRoutesOptions) => {
  const gameTopics = gameTopicsOf(news)

  router.get('/me/game', (_request, response) => {
    const profileId = profileIdOf(response)
    const language = news.languageOf(profileId)
    response.json({
      ...game.summary(profileId, now(), language),
      badges: game.badges(profileId, gameTopics(), language),
      badge: game.wornBadge(profileId, gameTopics()),
      news: game.news(profileId, gameTopics(), now())
    })
  })

  // The sheet showed what was new: celebrated, no longer new.
  router.post('/me/game/seen', (_request, response) => {
    game.markSeen(profileIdOf(response), gameTopics(), now())
    response.status(204).end()
  })

  router.put('/me/game/badge', (request, response) => {
    const { badge } = (request.body ?? {}) as { badge?: unknown }
    if (
      !(badge === null || typeof badge === 'string') ||
      !game.wear(profileIdOf(response), badge, gameTopics(), now())
    ) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    response.json({ badge })
  })

  // Opened from a notification of a followed subject.
  router.post('/me/game/alerts', (request, response) => {
    const { articleId } = (request.body ?? {}) as { articleId?: unknown }
    if (typeof articleId !== 'string' || articleId === '' || articleId.length > 200) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    // Only an article the server listed: a made-up id earns the badge nothing.
    if (news.history([articleId]).length > 0) game.recordAlert(profileIdOf(response), articleId, now())
    response.status(204).end()
  })
}

const mountHouseholdGameRoutes = (router: express.Router, options: GameRoutesOptions) => {
  const { game, news, now } = options
  const gameTopics = gameTopicsOf(news)

  // Statistiques > Foyer: the week's challenge and ranking, each profile with its level and badge.
  router.get('/game', (_request, response) => {
    const profileId = profileIdOf(response)
    const language = news.languageOf(profileId)
    const ranking = rankedOf(options, profileId).map(profile => {
      const { week, level, name, progress } = game.summary(profile.id, now(), language)
      return { profileId: profile.id, week, level, name, progress, badge: game.wornBadge(profile.id, gameTopics()) }
    })
    response.json({
      enabled: game.enabled(),
      challenge: game.challenge(profileId, now()),
      ranking: ranking.sort((a, b) => b.week - a.week),
      // The profile asking: what its avatar has to show as new.
      news: game.news(profileId, gameTopics(), now())
    })
  })

  // Another profile's sheet: its level and the badges it earned.
  router.get('/game/profiles/:id', (request, response) => {
    const id = idParam(request.params.id)
    if (!rankedOf(options, profileIdOf(response)).some(profile => profile.id === id)) {
      response.status(404).json({ error: 'not_found' })
      return
    }
    const language = news.languageOf(profileIdOf(response))
    response.json({
      ...game.summary(id, now(), language),
      badges: game.badges(id, gameTopics(), language).filter(badge => badge.tier > 0),
      badge: game.wornBadge(id, gameTopics())
    })
  })

  router.put('/game/enabled', requireServerAdmin, (request, response) => {
    const { enabled } = (request.body ?? {}) as { enabled?: unknown }
    if (typeof enabled !== 'boolean') {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    game.setEnabled(enabled)
    response.json({ enabled })
  })
}
