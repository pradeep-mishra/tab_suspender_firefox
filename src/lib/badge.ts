import { browser } from 'wxt/browser'
import { BADGE_BACKGROUND, BADGE_TEXT_COLOR, badgeText } from '@/core/badge'

let pending: Promise<void> | null = null
let rerun = false

/** Shows the number of suspended (discarded) tabs on the toolbar icon. */
export function refreshBadge(): Promise<void> {
  // Tab events arrive in bursts; coalesce them into at most one extra query.
  if (pending) {
    rerun = true
    return pending
  }
  pending = (async () => {
    do {
      rerun = false
      const tabs = await browser.tabs.query({ discarded: true })
      await browser.action.setBadgeText({ text: badgeText(tabs.length) })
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
