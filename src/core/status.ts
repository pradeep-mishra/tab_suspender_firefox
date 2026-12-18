import type { MessageKey } from './i18n-keys'
import type { Protection } from './suspender'

export type StatusTone = 'accent' | 'ok' | 'neutral'
export type Notice = 'suspending' | 'onlyTab' | 'failed'

export interface Status {
  readonly message: MessageKey
  readonly tone: StatusTone
}

const PROTECTION_STATUS: Record<Protection, Status> = {
  paused: { message: 'statusPaused', tone: 'neutral' },
  restricted: { message: 'statusRestricted', tone: 'neutral' },
  keepAwake: { message: 'statusKeepAwake', tone: 'ok' },
  whitelisted: { message: 'statusWhitelisted', tone: 'ok' },
  sharing: { message: 'statusSharing', tone: 'ok' },
  pinned: { message: 'statusPinned', tone: 'ok' },
  audible: { message: 'statusAudible', tone: 'ok' }
}

const NOTICE_STATUS: Record<Notice, Status> = {
  suspending: { message: 'statusSuspending', tone: 'accent' },
  onlyTab: { message: 'statusOnlyTab', tone: 'neutral' },
  failed: { message: 'statusSuspendFailed', tone: 'neutral' }
}

/** The status line under the current tab. A notice from "Suspend now" wins. */
export function describeStatus(
  protection: Protection | null,
  notice: Notice | null
): Status {
  if (notice) return NOTICE_STATUS[notice]
  if (protection) return PROTECTION_STATUS[protection]
  return { message: 'statusWillSuspend', tone: 'accent' }
}
