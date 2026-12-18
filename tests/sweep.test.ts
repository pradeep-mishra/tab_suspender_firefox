import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '@/core/settings'
import type { TabSnapshot } from '@/core/suspender'
import { sweep, type SweepDeps } from '@/core/sweep'

const NOW = 1_000_000
const tab = (
  id: number,
  idleMs: number,
  extra: Partial<TabSnapshot> = {}
): TabSnapshot => ({
  id,
  active: false,
  discarded: false,
  pinned: false,
  audible: false,
  url: `https://site${id}.com`,
  lastAccessed: NOW - idleMs,
  ...extra
})

function deps(
  tabs: TabSnapshot[],
  overrides: Partial<SweepDeps> = {},
  settings: Partial<Settings> = {}
) {
  const discard = vi.fn<(id: number) => Promise<void>>(() => Promise.resolve())
  const all: SweepDeps = {
    loadSettings: () =>
      Promise.resolve({ ...DEFAULT_SETTINGS, timeoutMs: 60_000, ...settings }),
    queryCandidates: () => Promise.resolve(tabs),
    isKeptAwake: () => Promise.resolve(false),
    lastAudibleTimes: () => Promise.resolve(new Map()),
    discard,
    now: () => NOW,
    ...overrides
  }
  return { all, discard }
}

describe('sweep', () => {
  it('discards only tabs idle past the timeout', async () => {
    const { all, discard } = deps([tab(1, 120_000), tab(2, 30_000)])
    expect(await sweep(all)).toEqual([1])
    expect(discard).toHaveBeenCalledOnce()
  })

  it('does nothing when paused', async () => {
    const { all, discard } = deps([tab(1, 120_000)], {}, { enabled: false })
    expect(await sweep(all)).toEqual([])
    expect(discard).not.toHaveBeenCalled()
  })

  it('skips tabs kept awake', async () => {
    const { all } = deps([tab(1, 120_000), tab(2, 120_000)], {
      isKeptAwake: (id) => Promise.resolve(id === 1)
    })
    expect(await sweep(all)).toEqual([2])
  })

  it('keeps going when one discard fails', async () => {
    const { all } = deps([tab(1, 120_000), tab(2, 120_000)], {
      discard: (id) =>
        id === 1 ? Promise.reject(new Error('gone')) : Promise.resolve()
    })
    expect(await sweep(all)).toEqual([2])
  })

  it('restarts the timeout when a tab stops playing audio', async () => {
    // Watched for a long time in picture-in-picture, paused 10 s ago.
    const { all } = deps([tab(1, 600_000), tab(2, 600_000)], {
      lastAudibleTimes: () => Promise.resolve(new Map([[1, NOW - 10_000]]))
    })
    expect(await sweep(all)).toEqual([2])
  })

  it('suspends once the timeout passes after audio stopped', async () => {
    const { all } = deps([tab(1, 600_000)], {
      lastAudibleTimes: () => Promise.resolve(new Map([[1, NOW - 90_000]]))
    })
    expect(await sweep(all)).toEqual([1])
  })

  it('ignores recent audio when skip audio is off', async () => {
    const { all } = deps(
      [tab(1, 600_000)],
      { lastAudibleTimes: () => Promise.resolve(new Map([[1, NOW - 10_000]])) },
      { skipAudible: false }
    )
    expect(await sweep(all)).toEqual([1])
  })
})
