import { DEFAULT_TIMEOUT_MS, normalizeTimeout } from './timeouts'
import { sanitizePatterns } from './whitelist'

export interface Settings {
  /** Master switch. When false, nothing is suspended automatically. */
  readonly enabled: boolean
  readonly timeoutMs: number
  readonly skipPinned: boolean
  readonly skipAudible: boolean
  /** Suspended-tab count on the toolbar icon. */
  readonly showBadge: boolean
  /** Site, path and local-file patterns; see core/whitelist.ts. */
  readonly whitelist: readonly string[]
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  timeoutMs: DEFAULT_TIMEOUT_MS,
  skipPinned: true,
  skipAudible: true,
  showBadge: true,
  whitelist: []
}

/** Builds valid settings from untrusted stored data, field by field. */
export function parseSettings(raw: unknown): Settings {
  const record = isRecord(raw) ? raw : {}
  return {
    enabled: readBoolean(record.enabled, DEFAULT_SETTINGS.enabled),
    timeoutMs:
      record.timeoutMs === undefined
        ? DEFAULT_SETTINGS.timeoutMs
        : normalizeTimeout(record.timeoutMs),
    skipPinned: readBoolean(record.skipPinned, DEFAULT_SETTINGS.skipPinned),
    skipAudible: readBoolean(record.skipAudible, DEFAULT_SETTINGS.skipAudible),
    showBadge: readBoolean(record.showBadge, DEFAULT_SETTINGS.showBadge),
    whitelist: Array.isArray(record.whitelist)
      ? sanitizePatterns(record.whitelist)
      : DEFAULT_SETTINGS.whitelist
  }
}

/** Storage keys used by v1.x, each holding a string. */
export const LEGACY_KEYS = [
  'whitelisted',
  'timeoutCount',
  'suspendApp',
  'audible',
  'pinned'
] as const

export type LegacyStorage = Partial<
  Record<(typeof LEGACY_KEYS)[number], unknown>
>

/**
 * Converts v1.x settings. Returns null when none were ever saved, so fresh
 * installs get the new defaults. Keys a v1 user never touched keep v1's
 * defaults (skip pinned/audible off) so behaviour does not change under them.
 */
export function migrateLegacySettings(legacy: LegacyStorage): Settings | null {
  if (LEGACY_KEYS.every((key) => legacy[key] === undefined)) return null
  return {
    // v1's "suspendApp" meant "disable the suspender".
    enabled: legacy.suspendApp !== 'true',
    timeoutMs: normalizeTimeout(legacy.timeoutCount),
    skipPinned: legacy.pinned === 'true',
    skipAudible: legacy.audible === 'true',
    showBadge: DEFAULT_SETTINGS.showBadge,
    whitelist:
      typeof legacy.whitelisted === 'string'
        ? sanitizePatterns(legacy.whitelisted.split(';'))
        : []
  }
}

/**
 * Settings after folding in leftover v1 data, or null when there is none.
 * If v2 settings already exist (the one-time migration was skipped, and the
 * popup then saved defaults), they win, but the v1 whitelist is merged in so
 * no site is lost.
 */
export function resolveLegacySettings(
  current: unknown,
  legacy: LegacyStorage
): Settings | null {
  const migrated = migrateLegacySettings(legacy)
  if (!migrated) return null
  if (current === undefined) return migrated
  const settings = parseSettings(current)
  return {
    ...settings,
    whitelist: sanitizePatterns([...settings.whitelist, ...migrated.whitelist])
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}
