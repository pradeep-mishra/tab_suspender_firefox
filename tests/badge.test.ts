import { describe, expect, it } from 'vitest'
import { badgeText } from '@/core/badge'

describe('badgeText', () => {
  it('hides the badge at zero or invalid counts', () => {
    expect(badgeText(0)).toBe('')
    expect(badgeText(-1)).toBe('')
    expect(badgeText(Number.NaN)).toBe('')
  })

  it('shows the count', () => {
    expect(badgeText(1)).toBe('1')
    expect(badgeText(999)).toBe('999')
  })

  it('caps long counts to fit the badge', () => {
    expect(badgeText(1000)).toBe('999+')
  })
})
