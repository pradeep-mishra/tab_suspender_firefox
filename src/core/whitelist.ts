/**
 * Whitelist patterns. Stored forms:
 *
 *   example.com                  the site (http and https)
 *   *.example.com                the site and its subdomains
 *   *                            every website
 *   example.com/docs             that path and everything under it
 *   *.stackexchange.com/q/*      `*` in a path matches any characters
 *   file:///Users/me/notes/*     local files
 *   [::1]                        an IPv6 address
 *
 * Hosts are lowercase; paths keep their case and are percent-encoded the way
 * tabs report them. The query string and #fragment are never compared.
 */

const LABEL = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?'
const HOSTNAME = new RegExp(`^(?:${LABEL}\\.)*${LABEL}$`)
const IPV6 = /^\[[0-9a-f:.]+\]$/
/** "C:\dir" or "C:/dir": a Windows path pasted without file://. */
const WINDOWS_PATH = /^[a-z]:[\\/]/i
/** The same drive path, as a file: URL's path: "/C:/Users". */
const WINDOWS_DRIVE_PATH = /^\/[a-z]:/i
const WILDCARD_PREFIX = '*.'
const ANY_HOST = '*'
const FILE_PREFIX = 'file://'
/** Long enough for real paths; keeps matching cheap. */
export const MAX_PATTERN_LENGTH = 2048

/**
 * Turns user input ("Example.com", "https://example.com/docs?x=1",
 * "*.example.com", "localhost:3000", "file:///Users/me/*") into a stored
 * pattern, or null when it is not valid. Non-ASCII hosts become punycode and
 * paths are percent-encoded, matching what tabs report.
 */
export function normalizePattern(input: string): string | null {
  const pattern = parsePattern(input.trim())
  // Checked after encoding too, or a pattern that grew past the limit would
  // be saved once and then dropped the next time settings load.
  return pattern && pattern.length <= MAX_PATTERN_LENGTH ? pattern : null
}

function parsePattern(trimmed: string): string | null {
  if (!trimmed || trimmed.length > MAX_PATTERN_LENGTH) return null
  if (/^file:/i.test(trimmed)) return normalizeFilePattern(trimmed)
  // "//example.com" is a scheme-relative web address, not a local path.
  if (/^\/\/[^/]/.test(trimmed)) return parsePattern(trimmed.slice(2))
  // A bare local path: "/Users/me/notes" or "C:\Users\me".
  if (trimmed.startsWith('/') || WINDOWS_PATH.test(trimmed)) {
    return normalizeFilePattern(`file:///${trimmed.replace(/^\/+/, '')}`)
  }
  // Elsewhere a backslash would be read as a "/" and silently cut the input.
  if (trimmed.includes('\\')) return null

  const withoutScheme = trimmed.replace(/^https?:\/\//i, '')
  if (withoutScheme.includes('://')) return null // Other schemes.

  const slash = withoutScheme.indexOf('/')
  const hostPart = (
    slash === -1 ? withoutScheme : withoutScheme.slice(0, slash)
  ).toLowerCase()
  const pathPart = slash === -1 ? '' : withoutScheme.slice(slash)

  const host = normalizeHostPart(hostPart)
  if (host === null) return null
  const path = normalizePath(pathPart)
  if (path === null) return null
  return host + path
}

function normalizeHostPart(hostPart: string): string | null {
  if (hostPart === ANY_HOST) return ANY_HOST
  const isWildcard = hostPart.startsWith(WILDCARD_PREFIX)
  const rest = isWildcard ? hostPart.slice(WILDCARD_PREFIX.length) : hostPart
  if (!rest) return null
  let hostname: string
  try {
    hostname = new URL(`http://${rest}`).hostname
  } catch {
    return null
  }
  if (IPV6.test(hostname)) return isWildcard ? null : hostname
  hostname = hostname.replace(/\.$/, '')
  if (!HOSTNAME.test(hostname)) return null
  return isWildcard ? `${WILDCARD_PREFIX}${hostname}` : hostname
}

/** "" or "/" mean "the whole site". Drops ?query, #fragment, trailing "/". */
function normalizePath(pathPart: string): string | null {
  const path = pathPart.replace(/[?#].*$/, '')
  if (path === '' || path === '/') return ''
  let encoded: string
  try {
    encoded = new URL(`http://h${path}`).pathname
  } catch {
    return null
  }
  return encoded.length > 1 ? encoded.replace(/\/+$/, '') : ''
}

function normalizeFilePattern(input: string): string | null {
  const path = input
    .replace(/\\/g, '/')
    .replace(/^file:\/*/i, '/')
    .replace(/[?#].*$/, '')
  let encoded: string
  try {
    encoded = new URL(`${FILE_PREFIX}${path}`).pathname
  } catch {
    return null
  }
  const trimmed = encoded.length > 1 ? encoded.replace(/\/+$/, '') : '/'
  // Windows drive letters are shown upper case, as browsers report them.
  const drive = trimmed.replace(
    /^\/([a-z]):/,
    (_, letter: string) => `/${letter.toUpperCase()}:`
  )
  return `${FILE_PREFIX}${drive === '/' ? '/*' : drive}`
}

/** Returns the first pattern that covers `url`, if any. */
export function findMatchingPattern(
  url: string | undefined,
  patterns: readonly string[]
): string | undefined {
  if (!url) return undefined
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return undefined
  }
  if (parsed.protocol === 'file:') {
    return patterns.find(
      (pattern) =>
        pattern.startsWith(FILE_PREFIX) &&
        filePathMatches(pattern.slice(FILE_PREFIX.length), parsed.pathname)
    )
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return undefined
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '')
  return patterns.find((pattern) => {
    if (pattern.startsWith(FILE_PREFIX)) return false
    const slash = pattern.indexOf('/')
    const hostPattern = slash === -1 ? pattern : pattern.slice(0, slash)
    const pathPattern = slash === -1 ? '' : pattern.slice(slash)
    return (
      hostMatches(hostPattern, host) &&
      (!pathPattern || pathMatches(pathPattern, parsed.pathname))
    )
  })
}

function hostMatches(pattern: string, host: string): boolean {
  if (pattern === ANY_HOST) return true
  if (!pattern.startsWith(WILDCARD_PREFIX)) return host === pattern
  const base = pattern.slice(WILDCARD_PREFIX.length)
  return host === base || host.endsWith(`.${base}`)
}

/** Windows paths ("/C:/Users") ignore case; other systems' paths do not. */
function filePathMatches(pattern: string, path: string): boolean {
  return WINDOWS_DRIVE_PATH.test(pattern)
    ? pathMatches(pattern.toLowerCase(), path.toLowerCase())
    : pathMatches(pattern, path)
}

/** The path itself, or anything under it ("/docs" covers "/docs/a"). */
function pathMatches(pattern: string, path: string): boolean {
  return globMatch(pattern, path) || globMatch(`${pattern}/*`, path)
}

/**
 * Whole-string match where `*` stands for any run of characters. Greedy with
 * one backtrack point: O(pattern × text) at worst, never exponential.
 */
export function globMatch(pattern: string, text: string): boolean {
  let p = 0
  let t = 0
  let star = -1
  let resume = 0
  while (t < text.length) {
    if (p < pattern.length && pattern[p] === '*') {
      star = p++
      resume = t
    } else if (p < pattern.length && pattern[p] === text[t]) {
      p++
      t++
    } else if (star !== -1) {
      p = star + 1
      t = ++resume
    } else {
      return false
    }
  }
  while (pattern[p] === '*') p++
  return p === pattern.length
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
    const pattern = normalizePattern(value)
    if (pattern && !result.includes(pattern)) result.push(pattern)
  }
  return result
}
