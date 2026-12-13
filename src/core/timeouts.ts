import type { MessageKey } from './i18n-keys'

export interface TimeoutOption {
  readonly ms: number
  readonly label: MessageKey
}

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/**
 * Choices offered in the popup. 30 seconds is the floor: Chrome's MV3 alarms
 * cannot fire more often than that.
 */
export const TIMEOUT_OPTIONS: readonly TimeoutOption[] = [
  { ms: 30 * SECOND, label: 'timeout_30s' },
  { ms: 1 * MINUTE, label: 'timeout_1m' },
  { ms: 2 * MINUTE, label: 'timeout_2m' },
  { ms: 3 * MINUTE, label: 'timeout_3m' },
  { ms: 5 * MINUTE, label: 'timeout_5m' },
  { ms: 10 * MINUTE, label: 'timeout_10m' },
  { ms: 15 * MINUTE, label: 'timeout_15m' },
  { ms: 20 * MINUTE, label: 'timeout_20m' },
  { ms: 30 * MINUTE, label: 'timeout_30m' },
  { ms: 1 * HOUR, label: 'timeout_1h' },
  { ms: 2 * HOUR, label: 'timeout_2h' },
  { ms: 5 * HOUR, label: 'timeout_5h' },
  { ms: 8 * HOUR, label: 'timeout_8h' },
  { ms: 12 * HOUR, label: 'timeout_12h' },
  { ms: 1 * DAY, label: 'timeout_1d' },
  { ms: 3 * DAY, label: 'timeout_3d' },
  { ms: 7 * DAY, label: 'timeout_7d' }
]

export const DEFAULT_TIMEOUT_MS = 5 * MINUTE

/** Snaps any stored value to the nearest offered option. */
export function normalizeTimeout(value: unknown): number {
  const ms = typeof value === 'string' ? Number(value) : value
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
    return DEFAULT_TIMEOUT_MS
  }
  let best = DEFAULT_TIMEOUT_MS
  for (const option of TIMEOUT_OPTIONS) {
    if (Math.abs(option.ms - ms) < Math.abs(best - ms)) best = option.ms
  }
  return best
}

export function timeoutLabel(ms: number): MessageKey {
  return (
    TIMEOUT_OPTIONS.find((option) => option.ms === ms)?.label ?? 'timeout_5m'
  )
}
