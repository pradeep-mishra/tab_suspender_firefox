/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const dir = join(import.meta.dirname, '../public/_locales')
const read = (lang: string) =>
  JSON.parse(readFileSync(join(dir, lang, 'messages.json'), 'utf8')) as Record<
    string,
    { message: string }
  >
const english = read('en')

describe.each(readdirSync(dir).filter((lang) => lang !== 'en'))(
  'locale %s',
  (lang) => {
    it('has exactly the English keys and placeholders', () => {
      const messages = read(lang)
      expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort())
      for (const [key, { message }] of Object.entries(english)) {
        const placeholders = message.match(/\$[A-Z]+\$/g) ?? []
        for (const placeholder of placeholders) {
          expect(messages[key]?.message, `${lang}.${key}`).toContain(
            placeholder
          )
        }
      }
    })
  }
)
