// The site of a source asked for, shown under its name: its first domain, else its feed's host, else nothing.
export const hostOf = (source: { domains: string[]; url: string }) =>
  source.domains[0] ?? (URL.canParse(source.url) ? new URL(source.url).hostname : '')
