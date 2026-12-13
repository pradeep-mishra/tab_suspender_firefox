const LABEL = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?'
const HOSTNAME = new RegExp(`^(?:${LABEL}\\.)*${LABEL}$`)
const WILDCARD_PREFIX = '*.'

/**
 * Turns user input ("Example.com", "https://example.com/path", "*.example.com",
 * "localhost:3000") into a stored pattern, or null when it is not a host.
 * Non-ASCII hosts are converted to punycode, matching what tabs report.
 */
export function normalizeHostPattern(input: string): string | null {
  const trimmed = input.trim().toLowerCase()
  const isWildcard = trimmed.startsWith(WILDCARD_PREFIX)
  const rest = isWildcard ? trimmed.slice(WILDCARD_PREFIX.length) : trimmed
  if (!rest) return null

  let hostname: string
  try {
    hostname = new URL(rest.includes('://') ? rest : `http://${rest}`).hostname
  } catch {
    return null
  }
  hostname = hostname.replace(/\.$/, '')
  if (!HOSTNAME.test(hostname)) return null
  return isWildcard ? `${WILDCARD_PREFIX}${hostname}` : hostname
}

/**
 * Returns the pattern that covers `hostname`, if any. "*.example.com" covers
 * example.com and every subdomain.
 */
export function findMatchingPattern(
  hostname: string,
  patterns: readonly string[]
): string | undefined {
  const host = hostname.toLowerCase()
  return patterns.find((pattern) => {
    if (!pattern.startsWith(WILDCARD_PREFIX)) return host === pattern
    const base = pattern.slice(WILDCARD_PREFIX.length)
    return host === base || host.endsWith(`.${base}`)
  })
}

export function addPattern(
  patterns: readonly string[],
  pattern: string
): readonly string[] {
  return patterns.includes(pattern) ? patterns : [...patterns, pattern]
}

export function removePattern(
  patterns: readonly string[],
  pattern: string
): readonly string[] {
  return patterns.filter((p) => p !== pattern)
}

/** Normalizes and de-duplicates a list, dropping anything invalid. */
export function sanitizePatterns(
  values: readonly unknown[]
): readonly string[] {
  const result: string[] = []
  for (const value of values) {
    if (typeof value !== 'string') continue
    const pattern = normalizeHostPattern(value)
    if (pattern && !result.includes(pattern)) result.push(pattern)
  }
  return result
}
