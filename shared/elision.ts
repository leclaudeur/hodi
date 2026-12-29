import type { i18n } from 'i18next'

// French writes « d’Alex », never « de Alex »: before a vowel or a mute h, « de » loses its e. A name only known at
// run time takes it through the `de` format: « les partages {{name, de}} ». In bold, only the name is: Trans puts a
// value in as text, so `deBefore` gives « de » or « d’ » alone, before the tag: « {{name, deBefore}}<b>{{name}}</b> ».
const ELIDES = /^[aeiouyàâäéèêëîïôöùûüœh]/i

export const deBefore = (value: unknown, language?: string): string => {
  if (language !== undefined && !language.startsWith('fr')) return ''
  return ELIDES.test(String(value)) ? 'd’' : 'de '
}

export const withDe = (value: unknown, language?: string): string => `${deBefore(value, language)}${String(value)}`

export const addFormats = (instance: i18n) => {
  instance.services.formatter?.add('de', (value: unknown, language?: string) => withDe(value, language))
  instance.services.formatter?.add('deBefore', (value: unknown, language?: string) => deBefore(value, language))
}
