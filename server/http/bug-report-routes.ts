import express from 'express'
import { type BugReportStore, MESSAGE_MAX_LENGTH, detailsOf } from '../db/bug-report-store.ts'
import { idParam } from './id-param.ts'

interface BugReportOptions {
  reports: BugReportStore
  // The account asking and the name it reads under; null: no account reads here.
  askerOf: (response: express.Response) => { id: number; name: string } | null
  // À traiter hears of it.
  onReported: (id: number, from: string) => void
  now: () => number
}

// Réglages › Signaler un problème: who a report goes to and this account's own, then a new one.
export const bugReportRoutes = ({ reports, askerOf, onReported, now }: BugReportOptions) => {
  const router = express.Router()
  router.get('/reports', (_request, response) => {
    const asker = askerOf(response)
    if (!asker) {
      response.status(403).json({ error: 'account_only' })
      return
    }
    response.set('Cache-Control', 'no-store')
    response.json({
      admin: reports.adminFor(asker.id),
      reports: reports
        .mine(asker.id, now())
        .map(({ id, message, createdAt, state }) => ({ id, message, createdAt, state }))
    })
  })
  router.post('/reports', (request, response) => {
    const asker = askerOf(response)
    const { message, details } = (request.body ?? {}) as Record<string, unknown>
    if (!asker) {
      response.status(403).json({ error: 'account_only' })
      return
    }
    const text = typeof message === 'string' ? message.trim() : ''
    if (text.length === 0 || text.length > MESSAGE_MAX_LENGTH) {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    const outcome = reports.report(
      { userId: asker.id, from: asker.name, message: text, details: detailsOf(details) },
      now()
    )
    if (outcome === 'too_many') {
      response.status(429).json({ error: 'too_many' })
      return
    }
    onReported(outcome.id, asker.name)
    response.status(201).json(outcome)
  })
  return router
}

interface BugDecisionOptions {
  reports: BugReportStore
  // It leaves À traiter.
  onHandled: (id: number) => void
  now: () => number
}

// À traiter's problem reports, for the server's admin: who sent it, the message and the details. Opening one marks it
// read; « Marquer comme traité » ends it.
export const bugDecisionRoutes = ({ reports, onHandled, now }: BugDecisionOptions) => {
  const router = express.Router()
  router.get('/', (_request, response) => {
    response.set('Cache-Control', 'no-store')
    response.json({ reports: reports.waiting() })
  })
  router.post('/:id/:step', (request, response) => {
    const id = idParam(request.params.id)
    const step = request.params.step
    if (step !== 'read' && step !== 'handled') {
      response.status(400).json({ error: 'bad_request' })
      return
    }
    if (!Number.isInteger(id) || !reports.waiting().some(report => report.id === id)) {
      response.status(404).json({ error: 'not_found' })
      return
    }
    if (step === 'read') reports.read(id, now())
    else if (reports.handle(id, now())) onHandled(id)
    response.status(204).end()
  })
  return router
}
