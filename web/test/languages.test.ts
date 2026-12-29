import { describe, expect, it } from 'vitest'
import { languageName, languagesOf } from '../src/lib/languages.ts'

describe('languages', () => {
  it('names any language in the reader’s, capitalised', () => {
    expect(languageName('de', 'fr')).toBe('Allemand')
    expect(languageName('nl', 'en')).toBe('Dutch')
  })

  it('falls back to the code where the browser knows no name', () => {
    expect(languageName('qq', 'fr')).toBe('QQ')
  })

  it('lists each language of the sources once, by name', () => {
    const sources = [{ lang: 'fr' }, { lang: 'en' }, { lang: 'fr' }, { lang: 'de' }]
    expect(languagesOf(sources, 'fr').map(language => language.code)).toEqual(['de', 'en', 'fr'])
  })
})
