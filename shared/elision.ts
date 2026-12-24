import type { i18n } from 'i18next'

// French writes « d’Alex », never « de Alex »: before a vowel or a mute h, « de » loses its e. A name only known at
// run time takes it through the `de` format: « les partages {{name, de}} », or `deb` for « le profil {{name, deb}} » in bold.
const ELIDES = /^[aeiouyàâäéèêëîïôöùûüœh]/i

const deFor = (text: string, language?: string) => {
  if (language !== undefined && !language.startsWith('fr')) return ''
  return ELIDES.test(text) ? 'd’' : 'de '
}

export const withDe = (value: unknown, language?: string): string => `${deFor(String(value), language)}${String(value)}`

// The same with the name in bold, « de » outside it, for a dialog's text.
export const withDeBold = (value: unknown, language?: string): string =>
  `${deFor(String(value), language)}<b>${String(value)}</b>`

export const addFormats = (instance: i18n) => {
  instance.services.formatter?.add('de', (value: unknown, language?: string) => withDe(value, language))
  instance.services.formatter?.add('deb', (value: unknown, language?: string) => withDeBold(value, language))
}
