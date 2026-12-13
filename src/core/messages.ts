/** Popup → background request. The popup may close mid-way, so the background does the work. */
export interface SuspendTabRequest {
  readonly type: 'suspend-tab'
  readonly tabId: number
}

export type SuspendTabResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'onlyTab' | 'failed' }

export function isSuspendTabRequest(
  message: unknown
): message is SuspendTabRequest {
  if (typeof message !== 'object' || message === null) return false
  const { type, tabId } = message as Record<string, unknown>
  return type === 'suspend-tab' && typeof tabId === 'number'
}
