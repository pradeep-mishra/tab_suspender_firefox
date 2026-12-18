import { browser } from 'wxt/browser'
import {
  LEGACY_KEYS,
  parseSettings,
  resolveLegacySettings,
  type Settings
} from '@/core/settings'

const SETTINGS_KEY = 'settings'

export async function loadSettings(): Promise<Settings> {
  await ensureMigrated()
  const stored = await browser.storage.local.get(SETTINGS_KEY)
  return parseSettings(stored[SETTINGS_KEY])
}

export async function updateSettings(
  patch: Partial<Settings>
): Promise<Settings> {
  const next: Settings = { ...(await loadSettings()), ...patch }
  await browser.storage.local.set({ [SETTINGS_KEY]: next })
  return next
}

/** Calls `listener` whenever settings change in any context. Returns an unsubscribe function. */
export function watchSettings(
  listener: (settings: Settings) => void
): () => void {
  const onChanged = (
    changes: Record<string, { newValue?: unknown }>,
    area: string
  ): void => {
    const change = changes[SETTINGS_KEY]
    if (area === 'local' && change) listener(parseSettings(change.newValue))
  }
  browser.storage.onChanged.addListener(onChanged)
  return () => {
    browser.storage.onChanged.removeListener(onChanged)
  }
}

let migration: Promise<void> | null = null

/**
 * Moves v1.x data (per-key strings) into the settings object, once per
 * context. Runs before every first read instead of relying on onInstalled,
 * which did not always fire on the update to 2.0 (issue #26).
 */
export function ensureMigrated(): Promise<void> {
  migration ??= migrateLegacyStorage().catch((error: unknown) => {
    migration = null // Retry on the next read.
    throw error
  })
  return migration
}

async function migrateLegacyStorage(): Promise<void> {
  const keys = [SETTINGS_KEY, ...LEGACY_KEYS]
  const stored: Record<string, unknown> = await browser.storage.local.get(keys)
  const resolved = resolveLegacySettings(stored[SETTINGS_KEY], stored)
  if (!resolved) return
  await browser.storage.local.set({ [SETTINGS_KEY]: resolved })
  await browser.storage.local.remove([...LEGACY_KEYS])
}
