import { describe, expect, it } from 'vitest'
import { isBackgroundRequest } from '@/core/messages'

describe('isBackgroundRequest', () => {
  it('accepts well-formed requests', () => {
    expect(isBackgroundRequest({ type: 'suspend-tab', tabId: 1 })).toBe(true)
    expect(isBackgroundRequest({ type: 'suspend-window', windowId: 2 })).toBe(
      true
    )
  })

  it('rejects anything else', () => {
    expect(isBackgroundRequest(null)).toBe(false)
    expect(isBackgroundRequest({ type: 'suspend-tab', windowId: 1 })).toBe(
      false
    )
    expect(isBackgroundRequest({ type: 'suspend-window', windowId: '2' })).toBe(
      false
    )
    expect(isBackgroundRequest({ type: 'delete-all' })).toBe(false)
  })
})
