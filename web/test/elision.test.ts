import i18next from 'i18next'
import { describe, expect, it } from 'vitest'
import { addFormats, withDe, withDeBold } from '../../shared/elision.ts'
import { I18N_BASE_OPTIONS } from '../../shared/i18n.ts'
import fr from '../../shared/locales/fr.json' with { type: 'json' }

describe('withDe', () => {
  it('elides before a vowel or a mute h', () => {
    expect(withDe('Alex', 'fr')).toBe('d’Alex')
    expect(withDe('Émile', 'fr')).toBe('d’Émile')
    expect(withDe('Hugo', 'fr')).toBe('d’Hugo')
  })

  it('keeps « de » before a consonant', () => {
    expect(withDe('Sam', 'fr')).toBe('de Sam')
  })

  it('adds nothing in another language', () => {
    expect(withDe('Alex', 'en')).toBe('Alex')
  })

  it('keeps « de » out of the bold', () => {
    expect(withDeBold('Alex', 'fr')).toBe('d’<b>Alex</b>')
    expect(withDeBold('Sam', 'fr')).toBe('de <b>Sam</b>')
  })
})

describe('the de formats in the locale files', () => {
  it('elide a name in a text, in bold or not', async () => {
    const instance = i18next.createInstance()
    await instance.init({ ...I18N_BASE_OPTIONS, lng: 'fr', resources: { fr: { translation: fr } } })
    addFormats(instance)
    expect(instance.t('shareReport.muted', { name: 'Alex' })).toBe('Tu ne reçois plus les partages d’Alex')
    expect(instance.t('confirm.cancelInvitation.message', { name: 'Sam' })).toMatch(/^Le code de <b>Sam<\/b> /)
  })
})
