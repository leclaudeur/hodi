// The site of a source asked for, opened from its card: its first domain, else its feed's own site, else nothing.
// Only a web address opens: a javascript: or data: one gives nothing.
export const siteOf = (source: { domains: string[]; url: string }) => {
  if (source.domains[0]) return `https://${source.domains[0]}/`
  if (!URL.canParse(source.url)) return ''
  const url = new URL(source.url)
  return url.protocol === 'http:' || url.protocol === 'https:' ? `${url.origin}/` : ''
}
