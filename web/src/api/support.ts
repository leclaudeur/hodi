import type { BugDetails } from '../lib/bug-report.ts'
import { getJson, sendJson } from './http.ts'

export interface MyBugReport {
  id: number
  message: string
  createdAt: number
  state: 'sent' | 'read' | 'handled'
}

// Who gets a report from this account (null: this account runs the server), and the ones it sent.
export const getBugReports = () => getJson<{ admin: string | null; reports: MyBugReport[] }>('/support/reports')

export const sendBugReport = (message: string, details: BugDetails | null) =>
  sendJson<{ id: number }>('POST', '/support/reports', { message, details })

export interface BugReportView {
  id: number
  from: string
  message: string
  details: BugDetails | null
  createdAt: number
}

export const getServerBugReports = () => getJson<{ reports: BugReportView[] }>('/server/bug-reports')

// Opening a report tells its sender it was read; « Marquer comme traité » takes it out of À traiter.
export const markBugReport = (id: number, step: 'read' | 'handled') =>
  sendJson<void>('POST', `/server/bug-reports/${id}/${step}`)
