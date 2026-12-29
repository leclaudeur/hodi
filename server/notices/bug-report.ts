import { textsIn } from '../i18n.ts'
import type { Language } from '../../shared/i18n.ts'
import type { ServerNotice } from './server-notifier.ts'

// A problem someone reported: it waits in À traiter for the admin to read it, pass it on to Hodi's team, and mark it.
export const BUG_REPORT = 'core:bug-report'

export const bugReportKey = (id: number) => `bug-report:${id}`

// Who sent it stays out of e-mails and pushes; À traiter shows it.
export const bugReportNotice = (id: number, language: Language): ServerNotice => {
  const t = textsIn(language)
  return {
    from: t('mail.bugReport.eyebrow'),
    title: t('mail.bugReport.title'),
    text: t('mail.bugReport.text'),
    url: `#/server/inbox/bug-${id}`
  }
}
