/** Popup → background requests. The popup may close mid-way, so the background does the work. */
export interface SuspendTabRequest {
  readonly type: 'suspend-tab'
  readonly tabId: number
}

export type SuspendTabResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'onlyTab' | 'failed' }

/** Suspends every unprotected background tab in a window. */
export interface SuspendWindowRequest {
  readonly type: 'suspend-window'
  readonly windowId: number
}

export interface SuspendWindowResult {
  readonly count: number
}

export type BackgroundRequest = SuspendTabRequest | SuspendWindowRequest

export function isBackgroundRequest(
  message: unknown
): message is BackgroundRequest {
  if (typeof message !== 'object' || message === null) return false
  const { type, tabId, windowId } = message as Record<string, unknown>
  return (
    (type === 'suspend-tab' && typeof tabId === 'number') ||
    (type === 'suspend-window' && typeof windowId === 'number')
  )
}
