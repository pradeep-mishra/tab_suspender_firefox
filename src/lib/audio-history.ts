import { browser } from 'wxt/browser'

/**
 * When each tab last stopped playing audio. One storage.session key per tab,
 * so concurrent updates never overwrite each other. Cleared on restart.
 */
const PREFIX = 'audioStoppedAt:'

export async function recordAudioStopped(tabId: number, at: number) {
  await browser.storage.session.set({ [PREFIX + String(tabId)]: at })
}

export async function forgetAudio(tabId: number) {
  await browser.storage.session.remove(PREFIX + String(tabId))
}

export async function lastAudibleTimes(): Promise<Map<number, number>> {
  const all: Record<string, unknown> = await browser.storage.session.get(null)
  const times = new Map<number, number>()
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(PREFIX) || typeof value !== 'number') continue
    const tabId = Number(key.slice(PREFIX.length))
    if (Number.isInteger(tabId)) times.set(tabId, value)
  }
  return times
}
