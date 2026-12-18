import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  migrateLegacySettings,
  resolveLegacySettings,
  parseSettings
} from '@/core/settings'
import { normalizeTimeout } from '@/core/timeouts'

describe('parseSettings', () => {
  it('returns defaults for missing or garbage data', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('nope')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings([])).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps valid fields and repairs invalid ones', () => {
    expect(
      parseSettings({
        enabled: false,
        timeoutMs: 61_000,
        skipPinned: 'yes',
        whitelist: ['A.com', 7]
      })
    ).toEqual({
      ...DEFAULT_SETTINGS,
      enabled: false,
      timeoutMs: 60_000,
      whitelist: ['a.com']
    })
  })
})

describe('normalizeTimeout', () => {
  it('snaps to the nearest option and enforces the 30 s floor', () => {
    expect(normalizeTimeout(5000)).toBe(30_000)
    expect(normalizeTimeout('600000')).toBe(600_000)
    expect(normalizeTimeout(NaN)).toBe(300_000)
    expect(normalizeTimeout(-1)).toBe(300_000)
  })

  it('keeps the long options and caps at 7 days', () => {
    expect(normalizeTimeout(8 * 3_600_000)).toBe(8 * 3_600_000)
    expect(normalizeTimeout(86_400_000)).toBe(86_400_000)
    expect(normalizeTimeout(30 * 86_400_000)).toBe(7 * 86_400_000)
  })
})

describe('migrateLegacySettings', () => {
  it('returns null for fresh installs', () => {
    expect(migrateLegacySettings({})).toBeNull()
  })

  it('converts every v1 key', () => {
    expect(
      migrateLegacySettings({
        whitelisted: 'github.com;localhost:3000;;',
        timeoutCount: '10000',
        suspendApp: 'true',
        audible: 'true',
        pinned: 'false'
      })
    ).toEqual({
      enabled: false,
      timeoutMs: 30_000,
      skipPinned: false,
      skipAudible: true,
      showBadge: true,
      whitelist: ['github.com', 'localhost']
    })
  })

  it('keeps v1 defaults for keys the user never set', () => {
    expect(migrateLegacySettings({ timeoutCount: '900000' })).toEqual({
      enabled: true,
      timeoutMs: 900_000,
      skipPinned: false,
      skipAudible: false,
      showBadge: true,
      whitelist: []
    })
  })
})

describe('showBadge', () => {
  it('defaults to on and reads a stored choice', () => {
    expect(parseSettings({}).showBadge).toBe(true)
    expect(parseSettings({ showBadge: false }).showBadge).toBe(false)
    expect(parseSettings({ showBadge: 'no' }).showBadge).toBe(true)
  })
})

describe('resolveLegacySettings', () => {
  it('does nothing without v1 data', () => {
    expect(resolveLegacySettings(undefined, {})).toBeNull()
    expect(resolveLegacySettings({ enabled: false }, {})).toBeNull()
  })

  it('migrates fully when there are no v2 settings yet', () => {
    expect(
      resolveLegacySettings(undefined, {
        whitelisted: 'a.com;',
        timeoutCount: '60000'
      })
    ).toEqual({
      enabled: true,
      timeoutMs: 60_000,
      skipPinned: false,
      skipAudible: false,
      showBadge: true,
      whitelist: ['a.com']
    })
  })

  it('keeps v2 settings but recovers the v1 whitelist (issue #26)', () => {
    const current = {
      ...DEFAULT_SETTINGS,
      enabled: false,
      whitelist: ['b.com', 'a.com']
    }
    expect(
      resolveLegacySettings(current, {
        whitelisted: 'a.com;c.org;',
        timeoutCount: '5000',
        suspendApp: 'true'
      })
    ).toEqual({ ...current, whitelist: ['b.com', 'a.com', 'c.org'] })
  })
})
