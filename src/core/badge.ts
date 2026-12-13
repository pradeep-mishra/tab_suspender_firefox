/** Toolbar badge colours: the brand orange with dark text for contrast. */
export const BADGE_BACKGROUND = '#ff7200'
export const BADGE_TEXT_COLOR = '#18181b'

/** Badge label for a suspended-tab count. Empty hides the badge. */
export function badgeText(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return ''
  return count > 999 ? '999+' : String(Math.floor(count))
}
