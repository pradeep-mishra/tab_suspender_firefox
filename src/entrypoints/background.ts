import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'
import {
  isBackgroundRequest,
  type BackgroundRequest,
  type SuspendTabResult,
  type SuspendWindowResult
} from '@/core/messages'
import {
  isSuspendableUrl,
  pickTabsToSuspendNow,
  pickTabToActivate
} from '@/core/suspender'
import { sweep } from '@/core/sweep'
import {
  forgetAudio,
  lastAudibleTimes,
  recordAudioStopped
} from '@/lib/audio-history'
import { flashTabBadge, initBadgeStyle, refreshBadge } from '@/lib/badge'
import { keepAwakeStore } from '@/lib/keep-awake'
import {
  ensureMigrated,
  loadSettings,
  watchSettings
} from '@/lib/settings-store'

const SWEEP_ALARM = 'sweep'
/** Chrome's floor for alarms; the effective delay is timeout + up to 30 s. */
const SWEEP_PERIOD_MINUTES = 0.5

export default defineBackground(() => {
  ensureMigrated().catch(logError('migration'))

  // Alarms outlive the background, but are lost on some updates; recreate if missing.
  ensureSweepAlarm().catch(logError('alarm setup'))
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SWEEP_ALARM) runSweep().catch(logError('sweep'))
  })

  initBadgeStyle().catch(logError('badge style'))
  updateBadge()
  browser.tabs.onCreated.addListener(updateBadge)
  watchSettings(updateBadge)
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.discarded !== undefined) updateBadge()
    if (changeInfo.audible === false) {
      recordAudioStopped(tabId, Date.now()).catch(logError('audio history'))
    }
  })

  browser.tabs.onRemoved.addListener((tabId) => {
    keepAwakeStore.forget(tabId).catch(logError('keep-awake cleanup'))
    forgetAudio(tabId).catch(logError('audio history cleanup'))
    updateBadge()
  })

  browser.commands.onCommand.addListener((command) => {
    runCommand(command).catch(logError(`shortcut ${command}`))
  })

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Only our own pages may ask; there are no content scripts or external connections.
    if (sender.id !== browser.runtime.id || !isBackgroundRequest(message)) {
      return false
    }
    void handleRequest(message).then(sendResponse)
    return true // Keeps the channel open for the async response.
  })
})

function updateBadge(): void {
  refreshBadge().catch(logError('badge update'))
}

async function ensureSweepAlarm(): Promise<void> {
  if (await browser.alarms.get(SWEEP_ALARM)) return
  await browser.alarms.create(SWEEP_ALARM, {
    periodInMinutes: SWEEP_PERIOD_MINUTES
  })
}

async function runSweep(): Promise<void> {
  await sweep({
    loadSettings,
    queryCandidates: () =>
      browser.tabs.query({ active: false, discarded: false }),
    isKeptAwake: (tabId) => keepAwakeStore.isKeptAwake(tabId),
    lastAudibleTimes,
    discard: async (tabId) => {
      await browser.tabs.discard(tabId)
    },
    now: () => Date.now()
  })
}

/** Keyboard shortcuts, acting on the focused window's current tab. */
async function runCommand(command: string): Promise<void> {
  const [tab] = await browser.tabs.query({
    active: true,
    lastFocusedWindow: true
  })
  if (tab?.id === undefined) return
  // Browser pages (about:, settings) can't be suspended, and the popup hides
  // these controls there. Otherwise "suspend tab" would switch away first.
  // "Suspend other tabs" still works from them.
  if (command !== 'suspend-window' && !isSuspendableUrl(tab.url)) {
    await flashTabBadge(tab.id, '✕')
    return
  }
  if (command === 'toggle-keep-awake') {
    const keptAwake = !(await keepAwakeStore.isKeptAwake(tab.id))
    await keepAwakeStore.setKeptAwake(tab.id, keptAwake)
    await flashTabBadge(tab.id, keptAwake ? '✓' : '✕')
    return
  }
  if (!(await loadSettings()).enabled) return // Paused, as in the popup.
  if (command === 'suspend-tab') {
    const result = await suspendTab(tab.id)
    if (!result.ok) await flashTabBadge(tab.id, '✕')
  } else if (command === 'suspend-window') await suspendWindow(tab.windowId)
}

function handleRequest(
  request: BackgroundRequest
): Promise<SuspendTabResult | SuspendWindowResult> {
  return request.type === 'suspend-tab'
    ? suspendTab(request.tabId)
    : suspendWindow(request.windowId)
}

/** "Suspend other tabs": every background tab in the window no rule protects. */
async function suspendWindow(windowId: number): Promise<SuspendWindowResult> {
  const [tabs, settings] = await Promise.all([
    browser.tabs.query({ windowId }),
    loadSettings()
  ])
  if (!settings.enabled) return { count: 0 }
  const keptAwake = new Set<number>()
  await Promise.all(
    tabs.map(async ({ id }) => {
      if (id !== undefined && (await keepAwakeStore.isKeptAwake(id))) {
        keptAwake.add(id)
      }
    })
  )
  const results = await Promise.allSettled(
    pickTabsToSuspendNow(tabs, settings, keptAwake).map((id) =>
      browser.tabs.discard(id)
    )
  )
  return { count: results.filter((r) => r.status === 'fulfilled').length }
}

/** Manual "Suspend now". Works even on the active tab by switching away first. */
async function suspendTab(tabId: number): Promise<SuspendTabResult> {
  try {
    const tab = await browser.tabs.get(tabId)
    if (tab.active) {
      const windowTabs = await browser.tabs.query({ windowId: tab.windowId })
      const nextTabId = pickTabToActivate(windowTabs, tabId)
      if (nextTabId === undefined) return { ok: false, reason: 'onlyTab' }
      await browser.tabs.update(nextTabId, { active: true })
    }
    await browser.tabs.discard(tabId)
    return { ok: true }
  } catch (error) {
    logError('suspend now')(error)
    return { ok: false, reason: 'failed' }
  }
}

function logError(context: string): (error: unknown) => void {
  return (error) => {
    console.error(`[New Tab Suspender] ${context} failed:`, error)
  }
}
