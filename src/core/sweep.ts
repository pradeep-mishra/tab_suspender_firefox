import type { Settings } from './settings'
import { isDueForSuspension, type TabSnapshot } from './suspender'

export interface SweepDeps {
  loadSettings(): Promise<Settings>
  /** Background tabs that are not discarded yet. */
  queryCandidates(): Promise<readonly TabSnapshot[]>
  isKeptAwake(tabId: number): Promise<boolean>
  /** When each tab last stopped playing audio, by tab id. */
  lastAudibleTimes(): Promise<ReadonlyMap<number, number>>
  discard(tabId: number): Promise<void>
  now(): number
}

/**
 * One pass over all tabs: discards every tab idle past the timeout.
 * Stateless, so it survives the background being stopped and restarted.
 * Returns the ids it discarded. One failing tab never stops the others.
 */
export async function sweep(deps: SweepDeps): Promise<number[]> {
  const settings = await deps.loadSettings()
  if (!settings.enabled) return []

  const now = deps.now()
  const [candidates, lastAudible] = await Promise.all([
    deps.queryCandidates(),
    deps.lastAudibleTimes()
  ])
  const due = candidates.filter(
    (tab): tab is TabSnapshot & { id: number } =>
      tab.id !== undefined &&
      isDueForSuspension(
        { ...tab, lastAudible: lastAudible.get(tab.id) },
        settings,
        now
      )
  )

  const results = await Promise.allSettled(
    due.map(async ({ id }) => {
      if (await deps.isKeptAwake(id)) return null
      await deps.discard(id)
      return id
    })
  )
  return results.flatMap((result) =>
    result.status === 'fulfilled' && result.value !== null ? [result.value] : []
  )
}
