import type { Settings } from './settings'
import { findMatchingPattern } from './whitelist'

/** The tab fields the rules need; a subset of the browsers' Tab type. */
export interface TabSnapshot {
  readonly id?: number | undefined
  readonly active: boolean
  readonly discarded?: boolean | undefined
  readonly pinned: boolean
  readonly audible?: boolean | undefined
  readonly url?: string | undefined
  readonly lastAccessed?: number | undefined
  /** When the tab last stopped playing audio, if we saw it happen. */
  readonly lastAudible?: number | undefined
  /** Firefox only: camera, microphone or screen in use by the page. */
  readonly sharingState?: SharingState | undefined
}

export interface SharingState {
  readonly camera?: boolean | undefined
  readonly microphone?: boolean | undefined
  readonly screen?: string | undefined
}

/** Why a tab is not eligible for suspension, in display priority order. */
export type Protection =
  | 'paused'
  | 'restricted'
  | 'keepAwake'
  | 'whitelisted'
  | 'sharing'
  | 'pinned'
  | 'audible'

const SUSPENDABLE_PROTOCOLS = new Set(['http:', 'https:', 'file:'])
const WEB_PROTOCOLS = new Set(['http:', 'https:'])

function parseUrl(url: string | undefined): URL | null {
  if (!url) return null
  try {
    return new URL(url)
  } catch {
    return null
  }
}

/** False for browser pages (about:, chrome://, extensions), which cannot be discarded usefully. */
export function isSuspendableUrl(url: string | undefined): boolean {
  const parsed = parseUrl(url)
  return parsed !== null && SUSPENDABLE_PROTOCOLS.has(parsed.protocol)
}

/** Hostname for web pages only; null for everything that cannot be whitelisted. */
export function getWebHostname(url: string | undefined): string | null {
  const parsed = parseUrl(url)
  return parsed && WEB_PROTOCOLS.has(parsed.protocol) && parsed.hostname
    ? parsed.hostname
    : null
}

export function getProtection(
  tab: TabSnapshot,
  settings: Settings,
  keptAwake: boolean
): Protection | null {
  if (!settings.enabled) return 'paused'
  if (!isSuspendableUrl(tab.url)) return 'restricted'
  if (keptAwake) return 'keepAwake'
  if (findMatchingPattern(tab.url, settings.whitelist)) {
    return 'whitelisted'
  }
  // Discarding would drop a call or a screen share, even a muted one.
  if (isSharing(tab.sharingState)) return 'sharing'
  if (settings.skipPinned && tab.pinned) return 'pinned'
  if (settings.skipAudible && tab.audible) return 'audible'
  return null
}

function isSharing(state: SharingState | undefined): boolean {
  return Boolean(state && (state.camera || state.microphone || state.screen))
}

/**
 * True when a background tab has been idle past the timeout and no rule
 * protects it. "Keep awake" is checked separately because it needs an API call.
 */
export function isDueForSuspension(
  tab: TabSnapshot,
  settings: Settings,
  now: number
): boolean {
  if (tab.active || tab.discarded || tab.lastAccessed === undefined) {
    return false
  }
  // With "skip audio" on, a tab that just stopped playing (a paused video,
  // often in picture-in-picture) gets a fresh timeout from that moment.
  const lastAudible = settings.skipAudible ? (tab.lastAudible ?? 0) : 0
  const idleSince = Math.max(tab.lastAccessed, lastAudible)
  if (now - idleSince < settings.timeoutMs) return false
  return getProtection(tab, settings, false) === null
}

/**
 * Tabs that "Suspend other tabs" should discard: every loaded background tab
 * no rule protects. The timeout does not apply; callers handle pause.
 */
export function pickTabsToSuspendNow(
  windowTabs: readonly TabSnapshot[],
  settings: Settings,
  keptAwake: ReadonlySet<number>
): number[] {
  const active = { ...settings, enabled: true }
  return windowTabs.flatMap((tab) =>
    tab.id === undefined ||
    tab.active ||
    tab.discarded ||
    getProtection(tab, active, keptAwake.has(tab.id)) !== null
      ? []
      : [tab.id]
  )
}

/**
 * Browsers refuse to discard the active tab, so "Suspend now" first switches
 * to another tab: the most recently used one, preferring tabs still loaded.
 */
export function pickTabToActivate(
  windowTabs: readonly TabSnapshot[],
  currentTabId: number
): number | undefined {
  let best: TabSnapshot | undefined
  for (const tab of windowTabs) {
    if (tab.id === undefined || tab.id === currentTabId) continue
    if (!best || compareForActivation(tab, best) > 0) best = tab
  }
  return best?.id
}

function compareForActivation(a: TabSnapshot, b: TabSnapshot): number {
  const loadedA = a.discarded ? 0 : 1
  const loadedB = b.discarded ? 0 : 1
  if (loadedA !== loadedB) return loadedA - loadedB
  return (a.lastAccessed ?? 0) - (b.lastAccessed ?? 0)
}
