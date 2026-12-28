// The site of a source asked for, opened from its card: its first domain, else its feed's own site, else nothing.
export const siteOf = (source: { domains: string[]; url: string }) => {
  if (source.domains[0]) return `https://${source.domains[0]}/`
  return URL.canParse(source.url) ? `${new URL(source.url).origin}/` : ''
}
