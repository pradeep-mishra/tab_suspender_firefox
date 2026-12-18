import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '@/core/settings'
import { describeStatus } from '@/core/status'
import {
  getProtection,
  getWebHostname,
  isDueForSuspension,
  pickTabsToSuspendNow,
  pickTabToActivate,
  type TabSnapshot
} from '@/core/suspender'

const NOW = 10_000_000
const settings: Settings = { ...DEFAULT_SETTINGS, timeoutMs: 60_000 }
const idleTab: TabSnapshot = {
  id: 1,
  active: false,
  discarded: false,
  pinned: false,
  audible: false,
  url: 'https://example.com/page',
  lastAccessed: NOW - 120_000
}

describe('getProtection', () => {
  it('is null for an ordinary web tab', () => {
    expect(getProtection(idleTab, settings, false)).toBeNull()
  })

  it.each<[string, Partial<TabSnapshot>, Partial<Settings>, boolean, string]>([
    ['paused', {}, { enabled: false }, false, 'paused'],
    ['browser page', { url: 'about:addons' }, {}, false, 'restricted'],
    ['chrome page', { url: 'chrome://settings' }, {}, false, 'restricted'],
    ['kept awake', {}, {}, true, 'keepAwake'],
    ['whitelisted', {}, { whitelist: ['*.example.com'] }, false, 'whitelisted'],
    ['on a call', { sharingState: { microphone: true } }, {}, false, 'sharing'],
    ['camera on', { sharingState: { camera: true } }, {}, false, 'sharing'],
    [
      'sharing screen',
      { sharingState: { screen: 'Screen' } },
      {},
      false,
      'sharing'
    ],
    ['pinned', { pinned: true }, {}, false, 'pinned'],
    ['audible', { audible: true }, {}, false, 'audible']
  ])('%s', (_name, tab, overrides, keptAwake, expected) => {
    expect(
      getProtection(
        { ...idleTab, ...tab },
        { ...settings, ...overrides },
        keptAwake
      )
    ).toBe(expected)
  })

  it('ignores pinned and audible when those options are off', () => {
    const tab = { ...idleTab, pinned: true, audible: true }
    const off = { ...settings, skipPinned: false, skipAudible: false }
    expect(getProtection(tab, off, false)).toBeNull()
  })

  it('protects a call even when skipping audio is off and it is silent', () => {
    const tab = {
      ...idleTab,
      sharingState: { microphone: true, camera: false }
    }
    const off = { ...settings, skipAudible: false }
    expect(getProtection(tab, off, false)).toBe('sharing')
    expect(isDueForSuspension(tab, off, NOW)).toBe(false)
  })

  it('treats an idle sharingState as not sharing', () => {
    const tab = {
      ...idleTab,
      sharingState: { camera: false, microphone: false, screen: undefined }
    }
    expect(getProtection(tab, settings, false)).toBeNull()
  })
})

describe('isDueForSuspension', () => {
  it('is due once idle past the timeout', () => {
    expect(isDueForSuspension(idleTab, settings, NOW)).toBe(true)
    expect(
      isDueForSuspension(
        { ...idleTab, lastAccessed: NOW - 59_000 },
        settings,
        NOW
      )
    ).toBe(false)
  })

  it.each<[string, Partial<TabSnapshot>]>([
    ['active', { active: true }],
    ['already discarded', { discarded: true }],
    ['no lastAccessed', { lastAccessed: undefined }],
    ['pinned', { pinned: true }]
  ])('never when %s', (_name, tab) => {
    expect(isDueForSuspension({ ...idleTab, ...tab }, settings, NOW)).toBe(
      false
    )
  })
})

describe('getWebHostname', () => {
  it('returns hosts for web pages only', () => {
    expect(getWebHostname('https://a.example.com:8080/x')).toBe('a.example.com')
    expect(getWebHostname('file:///tmp/a.html')).toBeNull()
    expect(getWebHostname('about:blank')).toBeNull()
    expect(getWebHostname(undefined)).toBeNull()
  })
})

describe('pickTabToActivate', () => {
  const tab = (
    id: number,
    lastAccessed: number,
    discarded = false
  ): TabSnapshot => ({
    ...idleTab,
    id,
    lastAccessed,
    discarded
  })

  it('prefers the most recent loaded tab', () => {
    expect(
      pickTabToActivate([tab(1, 500), tab(2, 100), tab(3, 900, true)], 1)
    ).toBe(2)
  })

  it('falls back to discarded tabs', () => {
    expect(pickTabToActivate([tab(1, 500), tab(3, 900, true)], 1)).toBe(3)
  })

  it('returns undefined when the tab is alone', () => {
    expect(pickTabToActivate([tab(1, 500)], 1)).toBeUndefined()
  })
})

describe('describeStatus', () => {
  it('prefers notices, then protection, then the countdown message', () => {
    expect(describeStatus('pinned', 'onlyTab').message).toBe('statusOnlyTab')
    expect(describeStatus('pinned', null)).toEqual({
      message: 'statusPinned',
      tone: 'ok'
    })
    expect(describeStatus(null, null).message).toBe('statusWillSuspend')
  })
})

describe('pickTabsToSuspendNow', () => {
  const t = (id: number, extra: Partial<TabSnapshot> = {}): TabSnapshot => ({
    id,
    active: false,
    discarded: false,
    pinned: false,
    audible: false,
    url: `https://site${id}.com/`,
    lastAccessed: NOW,
    ...extra
  })
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    enabled: false,
    whitelist: ['site5.com']
  }

  it('picks loaded background tabs, ignoring the timeout', () => {
    expect(pickTabsToSuspendNow([t(1), t(2)], settings, new Set())).toEqual([
      1, 2
    ])
  })

  it('skips the active, discarded, protected and browser tabs', () => {
    const tabs = [
      t(1, { active: true }),
      t(2, { discarded: true }),
      t(3, { pinned: true }),
      t(4, { audible: true }),
      t(5),
      t(6),
      t(7, { url: 'about:config' }),
      t(8)
    ]
    expect(pickTabsToSuspendNow(tabs, settings, new Set([6]))).toEqual([8])
  })
})
