import { describe, expect, it } from 'vitest'
import {
  addPattern,
  findMatchingPattern,
  globMatch,
  normalizePattern,
  removePattern,
  sanitizePatterns
} from '@/core/whitelist'

describe('normalizePattern', () => {
  it.each([
    ['Example.COM', 'example.com'],
    ['  example.com  ', 'example.com'],
    ['https://mail.google.com/', 'mail.google.com'],
    ['https://mail.google.com/inbox?x=1#top', 'mail.google.com/inbox'],
    ['localhost:3000', 'localhost'],
    ['example.com.', 'example.com'],
    ['*.Notion.so', '*.notion.so'],
    ['192.168.1.10', '192.168.1.10'],
    ['bücher.de', 'xn--bcher-kva.de'],
    // #15: paths keep their case, lose trailing slashes, are percent-encoded.
    ['GitHub.com/Pradeep-Mishra/Repo/', 'github.com/Pradeep-Mishra/Repo'],
    ['*.stackexchange.com/questions/*', '*.stackexchange.com/questions/*'],
    ['example.com/a b', 'example.com/a%20b'],
    ['example.com/a%20b', 'example.com/a%20b'],
    ['*', '*'],
    ['*/login', '*/login'],
    ['file:///*', 'file:///*'],
    ['file:///', 'file:///*'],
    ['FILE:///Users/Me/My Notes/', 'file:///Users/Me/My%20Notes'],
    ['file:///C:/Users/x/*', 'file:///C:/Users/x/*'],
    // Local paths pasted without file://.
    ['/Users/me/notes/', 'file:///Users/me/notes'],
    ['C:\\Users\\me\\notes', 'file:///C:/Users/me/notes'],
    ['c:/Users/me', 'file:///C:/Users/me'],
    ['//example.com/docs', 'example.com/docs'],
    ['file:///C:\\Users\\me', 'file:///C:/Users/me'],
    // IPv6 addresses.
    ['[::1]', '[::1]'],
    ['http://[::1]:3000/app', '[::1]/app'],
    ['[2001:DB8::1]', '[2001:db8::1]']
  ])('%s → %s', (input, expected) => {
    expect(normalizePattern(input)).toBe(expected)
  })

  it.each([
    '',
    '   ',
    '*.',
    'not a host',
    'exa_mple.com',
    '-bad.com',
    'http://',
    'ftp://example.com',
    'foo*.com',
    `example.com/${'a'.repeat(2048)}`,
    // A backslash is never part of a site address; don't cut the input there.
    'example.com\\docs',
    '\\\\server\\share',
    '*.[::1]',
    // Fits before encoding, too long after: would vanish on the next load.
    `example.com/${'é'.repeat(700)}`
  ])('rejects %j', (input) => {
    expect(normalizePattern(input)).toBeNull()
  })

  it('is idempotent on stored patterns', () => {
    for (const p of [
      'example.com/a%20b',
      '*.x.com/q/*',
      'file:///Users/Me/My%20Notes',
      'file:///C:/Users/me',
      '[::1]/app',
      '*'
    ]) {
      expect(normalizePattern(p)).toBe(p)
    }
  })
})

describe('findMatchingPattern', () => {
  const list = ['github.com', '*.google.com']

  it('matches exact hosts only', () => {
    expect(findMatchingPattern('https://github.com/x', list)).toBe('github.com')
    expect(
      findMatchingPattern('https://gist.github.com/', list)
    ).toBeUndefined()
  })

  it('does not match on substrings (v1 bug)', () => {
    expect(findMatchingPattern('https://notgithub.com/', list)).toBeUndefined()
    expect(
      findMatchingPattern('https://hub.com/', ['github.com'])
    ).toBeUndefined()
  })

  it('wildcards cover the base domain and all subdomains', () => {
    expect(findMatchingPattern('http://google.com/', list)).toBe('*.google.com')
    expect(findMatchingPattern('https://a.b.google.com/', list)).toBe(
      '*.google.com'
    )
    expect(findMatchingPattern('https://notgoogle.com/', list)).toBeUndefined()
  })

  it('ignores browser pages and bad input', () => {
    expect(findMatchingPattern('about:config', ['*'])).toBeUndefined()
    expect(findMatchingPattern(undefined, ['*'])).toBeUndefined()
    expect(findMatchingPattern('not a url', ['*'])).toBeUndefined()
  })

  describe('paths (#15)', () => {
    const repo = ['github.com/pradeep-mishra/tab_suspender_firefox']

    it('covers the path and everything under it', () => {
      for (const url of [
        'https://github.com/pradeep-mishra/tab_suspender_firefox',
        'https://github.com/pradeep-mishra/tab_suspender_firefox/',
        'https://github.com/pradeep-mishra/tab_suspender_firefox/issues/15?q=1'
      ]) {
        expect(findMatchingPattern(url, repo)).toBe(repo[0])
      }
    })

    it('respects path segment boundaries and case', () => {
      for (const url of [
        'https://github.com/pradeep-mishra/tab_suspender_firefox-fork',
        'https://github.com/pradeep-mishra',
        'https://github.com/PRADEEP-MISHRA/tab_suspender_firefox',
        'https://gist.github.com/pradeep-mishra/tab_suspender_firefox'
      ]) {
        expect(findMatchingPattern(url, repo)).toBeUndefined()
      }
    })

    it('supports * inside paths with wildcard hosts', () => {
      const se = ['*.stackexchange.com/questions/*']
      expect(
        findMatchingPattern('https://math.stackexchange.com/questions/1/x', se)
      ).toBe(se[0])
      expect(
        findMatchingPattern('https://math.stackexchange.com/users/1', se)
      ).toBeUndefined()
      const anyLogin = ['*/*/login']
      expect(findMatchingPattern('https://a.com/team/login', anyLogin)).toBe(
        anyLogin[0]
      )
    })

    it('matches IPv6 hosts', () => {
      expect(findMatchingPattern('http://[::1]:3000/app/x', ['[::1]'])).toBe(
        '[::1]'
      )
      expect(findMatchingPattern('http://[::2]/', ['[::1]'])).toBeUndefined()
    })

    it('* alone matches every website but not local files', () => {
      expect(findMatchingPattern('https://any.site/x', ['*'])).toBe('*')
      expect(findMatchingPattern('file:///tmp/a.html', ['*'])).toBeUndefined()
    })
  })

  describe('local files (#15)', () => {
    it('ignores case on Windows paths only', () => {
      const typed = normalizePattern('c:\\users\\me') ?? ''
      expect(typed).toBe('file:///C:/users/me')
      expect(
        findMatchingPattern('file:///C:/Users/Me/a%20b.html', [typed])
      ).toBe(typed)
      expect(
        findMatchingPattern('file:///D:/Users/Me/a.html', [typed])
      ).toBeUndefined()
      expect(
        findMatchingPattern('file:///Users/Me/a.html', ['file:///users/me'])
      ).toBeUndefined()
    })

    it('matches file:// patterns only against file URLs', () => {
      const all = ['file:///*']
      expect(findMatchingPattern('file:///Users/me/a.pdf', all)).toBe(all[0])
      expect(findMatchingPattern('https://x.com/', all)).toBeUndefined()
    })

    it('covers a folder and what is under it', () => {
      const docs = [normalizePattern('file:///Users/me/My Notes') ?? '']
      expect(
        findMatchingPattern('file:///Users/me/My%20Notes/a.html', docs)
      ).toBe(docs[0])
      expect(
        findMatchingPattern('file:///Users/me/Other/a.html', docs)
      ).toBeUndefined()
    })
  })
})

describe('globMatch', () => {
  it.each([
    ['/a/*', '/a/b/c', true],
    ['/a/*/c', '/a/b/c', true],
    ['/a/*/c', '/a/b/d', false],
    ['*', '', true],
    ['/a', '/ab', false],
    ['**/x', '/y/x', true]
  ])('%s vs %s → %s', (pattern, text, expected) => {
    expect(globMatch(pattern, text)).toBe(expected)
  })

  it('stays fast on hostile input', () => {
    const start = performance.now()
    globMatch(`${'*a'.repeat(50)}b`, 'a'.repeat(100_000))
    expect(performance.now() - start).toBeLessThan(1000)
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
