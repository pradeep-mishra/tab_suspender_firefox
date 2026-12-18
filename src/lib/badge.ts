import { browser } from 'wxt/browser'
import { BADGE_BACKGROUND, BADGE_TEXT_COLOR, badgeText } from '@/core/badge'
import { loadSettings } from './settings-store'

let pending: Promise<void> | null = null
let rerun = false

/** Shows the number of suspended (discarded) tabs on the toolbar icon, if enabled. */
export function refreshBadge(): Promise<void> {
  // Tab events arrive in bursts; coalesce them into at most one extra query.
  if (pending) {
    rerun = true
    return pending
  }
  pending = (async () => {
    do {
      rerun = false
      const { showBadge } = await loadSettings()
      const count = showBadge
        ? (await browser.tabs.query({ discarded: true })).length
        : 0
      await browser.action.setBadgeText({ text: badgeText(count) })
    } while (needsRerun())
  })().finally(() => {
    pending = null
  })
  return pending
}

// A function call, so the compiler doesn't narrow `rerun` across the awaits.
function needsRerun(): boolean {
  return rerun
}

export async function initBadgeStyle(): Promise<void> {
  await Promise.all([
    browser.action.setBadgeBackgroundColor({ color: BADGE_BACKGROUND }),
    browser.action.setBadgeTextColor({ color: BADGE_TEXT_COLOR })
  ])
}

/** Briefly shows `text` on the icon for one tab, then returns to the count. */
export async function flashTabBadge(tabId: number, text: string) {
  await browser.action.setBadgeText({ tabId, text })
  setTimeout(() => {
    // null clears the per-tab text (documented, but missing from the typings).
    browser.action
      .setBadgeText({ tabId, text: null as unknown as string })
      .catch(() => undefined) // The tab may be gone.
  }, 1500)
}
