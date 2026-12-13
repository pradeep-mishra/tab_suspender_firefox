import { describe, expect, it } from 'vitest'
import {
  addPattern,
  findMatchingPattern,
  normalizeHostPattern,
  removePattern,
  sanitizePatterns
} from '@/core/whitelist'

describe('normalizeHostPattern', () => {
  it.each([
    ['Example.COM', 'example.com'],
    ['  example.com  ', 'example.com'],
    ['https://mail.google.com/inbox?x=1', 'mail.google.com'],
    ['localhost:3000', 'localhost'],
    ['example.com/path', 'example.com'],
    ['example.com.', 'example.com'],
    ['*.Notion.so', '*.notion.so'],
    ['192.168.1.10', '192.168.1.10'],
    ['bücher.de', 'xn--bcher-kva.de']
  ])('%s → %s', (input, expected) => {
    expect(normalizeHostPattern(input)).toBe(expected)
  })

  it.each([
    '',
    '   ',
    '*.',
    'not a host',
    'exa_mple.com',
    '-bad.com',
    'http://'
  ])('rejects %j', (input) => {
    expect(normalizeHostPattern(input)).toBeNull()
  })
})

describe('findMatchingPattern', () => {
  const list = ['github.com', '*.google.com']

  it('matches exact hosts only', () => {
    expect(findMatchingPattern('github.com', list)).toBe('github.com')
    expect(findMatchingPattern('gist.github.com', list)).toBeUndefined()
  })

  it('does not match on substrings (v1 bug)', () => {
    expect(findMatchingPattern('notgithub.com', list)).toBeUndefined()
    expect(findMatchingPattern('hub.com', ['github.com'])).toBeUndefined()
  })

  it('wildcards cover the base domain and all subdomains', () => {
    expect(findMatchingPattern('google.com', list)).toBe('*.google.com')
    expect(findMatchingPattern('a.b.google.com', list)).toBe('*.google.com')
    expect(findMatchingPattern('notgoogle.com', list)).toBeUndefined()
  })
})

describe('list helpers', () => {
  it('adds without duplicates and removes', () => {
    const list = addPattern(addPattern([], 'a.com'), 'a.com')
    expect(list).toEqual(['a.com'])
    expect(removePattern(list, 'a.com')).toEqual([])
  })

  it('sanitizes, normalizes and de-duplicates', () => {
    expect(sanitizePatterns(['A.com', 'a.com', '', 42, 'bad host'])).toEqual([
      'a.com'
    ])
  })
})
