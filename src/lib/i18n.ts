import { browser } from 'wxt/browser'
import type { MessageKey } from '@/core/i18n-keys'

export function t(key: MessageKey, ...substitutions: string[]): string {
  return browser.i18n.getMessage(key, substitutions)
}

function isMessageKey(value: string): value is MessageKey {
  return browser.i18n.getMessage(value as MessageKey) !== ''
}

/**
 * Fills static markup: data-i18n sets text, data-i18n-<attr> sets that
 * attribute (e.g. data-i18n-aria-label, data-i18n-placeholder).
 */
export function localizeDocument(root: ParentNode = document): void {
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    for (const { name, value } of Array.from(element.attributes)) {
      if (!name.startsWith('data-i18n') || !isMessageKey(value)) continue
      const text = t(value)
      if (name === 'data-i18n') element.textContent = text
      else element.setAttribute(name.slice('data-i18n-'.length), text)
    }
  }
}
