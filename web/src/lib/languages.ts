// The languages sources write in: any two-letter code, named in the reader's language by the browser.

// A language's name ("de" → « Allemand » for a French reader), its code in capitals where the browser knows none.
export const languageName = (code: string, interfaceLanguage: string) => {
  try {
    const name = new Intl.DisplayNames([interfaceLanguage], { type: 'language', fallback: 'none' }).of(code)
    return name ? name.charAt(0).toLocaleUpperCase(interfaceLanguage) + name.slice(1) : code.toUpperCase()
  } catch {
    return code.toUpperCase()
  }
}

// Each language among these sources once, by name.
export const languagesOf = (sources: { lang: string }[], interfaceLanguage: string) =>
  [...new Set(sources.map(source => source.lang))]
    .map(code => ({ code, name: languageName(code, interfaceLanguage) }))
    .sort((a, b) => a.name.localeCompare(b.name, interfaceLanguage))
