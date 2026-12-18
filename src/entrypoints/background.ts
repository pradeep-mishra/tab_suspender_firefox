import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'
import { isSuspendTabRequest, type SuspendTabResult } from '@/core/messages'
import { pickTabToActivate } from '@/core/suspender'
import { sweep } from '@/core/sweep'
import {
  forgetAudio,
  lastAudibleTimes,
  recordAudioStopped
} from '@/lib/audio-history'
import { initBadgeStyle, refreshBadge } from '@/lib/badge'
import { keepAwakeStore } from '@/lib/keep-awake'
import { loadSettings, migrateLegacyStorage } from '@/lib/settings-store'

const SWEEP_ALARM = 'sweep'
/** Chrome's floor for alarms; the effective delay is timeout + up to 30 s. */
const SWEEP_PERIOD_MINUTES = 0.5

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    migrateLegacyStorage().catch(logError('migration'))
  })

  // Alarms outlive the background, but are lost on some updates; recreate if missing.
  ensureSweepAlarm().catch(logError('alarm setup'))
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SWEEP_ALARM) runSweep().catch(logError('sweep'))
  })

  initBadgeStyle().catch(logError('badge style'))
  updateBadge()
  browser.tabs.onCreated.addListener(updateBadge)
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

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Only our own pages may ask; there are no content scripts or external connections.
    if (sender.id !== browser.runtime.id || !isSuspendTabRequest(message)) {
      return false
    }
    void suspendTab(message.tabId).then(sendResponse)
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
