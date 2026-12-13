import { getWebHostname } from '@/core/suspender'

interface FaviconSource {
  readonly url?: string | undefined
  readonly favIconUrl?: string | undefined
}

/**
 * A favicon URL the popup can load without contacting the page's server,
 * or null to show the letter fallback. Never loads `tab.favIconUrl` remotely:
 * the page controls that URL, so fetching it would leak that the popup opened.
 */
export function getFaviconSrc(tab: FaviconSource): string | null {
  if (import.meta.env.FIREFOX) {
    // Firefox has no favicon cache API; only inline data: icons are safe.
    return tab.favIconUrl?.startsWith('data:') ? tab.favIconUrl : null
  }
  // Chrome serves its own cached copy via the `favicon` permission.
  if (!tab.url || getWebHostname(tab.url) === null) return null
  const src = new URL('/_favicon/', window.location.origin)
  src.searchParams.set('pageUrl', tab.url)
  src.searchParams.set('size', '32')
  return src.href
}
