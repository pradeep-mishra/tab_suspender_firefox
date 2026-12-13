import { browser } from 'wxt/browser'

/** "Keep this tab awake" flags, per tab. */
export interface KeepAwakeStore {
  isKeptAwake(tabId: number): Promise<boolean>
  setKeptAwake(tabId: number, keptAwake: boolean): Promise<void>
  /** Drops the flag of a closed tab. */
  forget(tabId: number): Promise<void>
}

/** Firefox-only API, missing from the Chrome-based typings. */
interface FirefoxSessions {
  getTabValue(tabId: number, key: string): Promise<unknown>
  setTabValue(tabId: number, key: string, value: unknown): Promise<void>
  removeTabValue(tabId: number, key: string): Promise<void>
}

/** v1.x's key and value, kept so existing choices survive the update. */
const SESSION_KEY = 'live'
const SESSION_ON = '1'

/** Firefox: stored on the tab itself, so it survives browser restarts. */
function createFirefoxStore(): KeepAwakeStore {
  const sessions = browser.sessions as unknown as FirefoxSessions
  return {
    async isKeptAwake(tabId) {
      return (await sessions.getTabValue(tabId, SESSION_KEY)) === SESSION_ON
    },
    async setKeptAwake(tabId, keptAwake) {
      await (keptAwake
        ? sessions.setTabValue(tabId, SESSION_KEY, SESSION_ON)
        : sessions.removeTabValue(tabId, SESSION_KEY))
    },
    async forget() {
      // The browser drops tab values with the tab.
    }
  }
}

const STORAGE_KEY = 'keepAwakeTabIds'

/**
 * Chrome has no per-tab storage. storage.session lives until the browser
 * quits, which is also how long tab ids stay valid.
 */
function createSessionStorageStore(): KeepAwakeStore {
  const area = browser.storage.session
  const read = async (): Promise<number[]> => {
    const value: unknown = (await area.get(STORAGE_KEY))[STORAGE_KEY]
    return Array.isArray(value)
      ? value.filter((id): id is number => typeof id === 'number')
      : []
  }
  const write = (ids: number[]) => area.set({ [STORAGE_KEY]: ids })
  return {
    async isKeptAwake(tabId) {
      return (await read()).includes(tabId)
    },
    async setKeptAwake(tabId, keptAwake) {
      const others = (await read()).filter((id) => id !== tabId)
      await write(keptAwake ? [...others, tabId] : others)
    },
    async forget(tabId) {
      const ids = await read()
      if (ids.includes(tabId)) await write(ids.filter((id) => id !== tabId))
    }
  }
}

export const keepAwakeStore: KeepAwakeStore = import.meta.env.FIREFOX
  ? createFirefoxStore()
  : createSessionStorageStore()
