import { browser } from 'wxt/browser'
import {
  LEGACY_KEYS,
  migrateLegacySettings,
  parseSettings,
  type Settings
} from '@/core/settings'

const SETTINGS_KEY = 'settings'

export async function loadSettings(): Promise<Settings> {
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

/** One-time move from v1.x's per-key strings to the single settings object. */
export async function migrateLegacyStorage(): Promise<void> {
  const keys = [SETTINGS_KEY, ...LEGACY_KEYS]
  const stored: Record<string, unknown> = await browser.storage.local.get(keys)
  if (stored[SETTINGS_KEY] === undefined) {
    const migrated = migrateLegacySettings(stored)
    if (migrated) await browser.storage.local.set({ [SETTINGS_KEY]: migrated })
  }
  await browser.storage.local.remove([...LEGACY_KEYS])
}
