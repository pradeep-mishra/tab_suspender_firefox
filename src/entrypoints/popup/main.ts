import './style.css'
import { browser, type Browser } from 'wxt/browser'
import type {
  SuspendTabRequest,
  SuspendTabResult,
  SuspendWindowRequest,
  SuspendWindowResult
} from '@/core/messages'
import type { Settings } from '@/core/settings'
import { describeStatus, type Notice } from '@/core/status'
import {
  getProtection,
  getWebHostname,
  isSuspendableUrl
} from '@/core/suspender'
import { TIMEOUT_OPTIONS, timeoutLabel } from '@/core/timeouts'
import {
  addPattern,
  findMatchingPattern,
  normalizePattern,
  removePattern
} from '@/core/whitelist'
import { getFaviconSrc } from '@/lib/favicon'
import { localizeDocument, t } from '@/lib/i18n'
import { keepAwakeStore } from '@/lib/keep-awake'
import {
  loadSettings,
  updateSettings,
  watchSettings
} from '@/lib/settings-store'

interface PopupState {
  readonly settings: Settings
  readonly tab: Browser.tabs.Tab | undefined
  readonly keptAwake: boolean
  readonly view: 'main' | 'whitelist'
  readonly notice: Notice | null
  /** Result of "Suspend other tabs", shown in place of its label. */
  readonly windowSuspended: number | null
}

function byId<T extends HTMLElement>(
  id: string,
  type: abstract new () => T
): T {
  const element = document.getElementById(id)
  if (!(element instanceof type)) throw new Error(`Popup is missing #${id}`)
  return element
}

const ui = {
  mainView: byId('main-view', HTMLDivElement),
  settingsBody: byId('settings-body', HTMLElement),
  enabledLabel: byId('enabled-label', HTMLSpanElement),
  enabledSwitch: byId('enabled-switch', HTMLButtonElement),
  siteFavicon: byId('site-favicon', HTMLImageElement),
  siteLetter: byId('site-letter', HTMLSpanElement),
  siteHost: byId('site-host', HTMLParagraphElement),
  siteTitle: byId('site-title', HTMLParagraphElement),
  suspendNow: byId('suspend-now', HTMLButtonElement),
  status: byId('status', HTMLParagraphElement),
  statusText: byId('status-text', HTMLSpanElement),
  tabControls: byId('tab-controls', HTMLDivElement),
  keepAwakeSwitch: byId('keep-awake-switch', HTMLButtonElement),
  neverSuspendLabel: byId('never-suspend-label', HTMLSpanElement),
  neverSuspendSwitch: byId('never-suspend-switch', HTMLButtonElement),
  otherTabsLabel: byId('other-tabs-label', HTMLSpanElement),
  suspendWindow: byId('suspend-window', HTMLButtonElement),
  timeoutSelect: byId('timeout-select', HTMLSelectElement),
  skipPinnedSwitch: byId('skip-pinned-switch', HTMLButtonElement),
  skipAudibleSwitch: byId('skip-audible-switch', HTMLButtonElement),
  showBadgeSwitch: byId('show-badge-switch', HTMLButtonElement),
  openWhitelist: byId('open-whitelist', HTMLButtonElement),
  whitelistView: byId('whitelist-view', HTMLDivElement),
  closeWhitelist: byId('close-whitelist', HTMLButtonElement),
  whitelistForm: byId('whitelist-form', HTMLFormElement),
  whitelistInput: byId('whitelist-input', HTMLInputElement),
  whitelistAdd: byId('whitelist-add', HTMLButtonElement),
  whitelistList: byId('whitelist-list', HTMLUListElement),
  whitelistEmpty: byId('whitelist-empty', HTMLParagraphElement),
  whitelistItem: byId('whitelist-item', HTMLTemplateElement)
}

let state: PopupState
/** Favicon URL that failed to load; render() keeps showing the letter for it. */
let failedFavicon: string | null = null

function setState(patch: Partial<PopupState>): void {
  state = { ...state, ...patch }
  render()
}

// ---------------------------------------------------------------- rendering

function render(): void {
  renderHeader()
  renderThisTab()
  renderAllTabs()
  renderWhitelist()
  ui.mainView.hidden = state.view !== 'main'
  ui.whitelistView.hidden = state.view !== 'whitelist'
}

function setSwitch(button: HTMLButtonElement, checked: boolean): void {
  button.setAttribute('aria-checked', String(checked))
}

function renderHeader(): void {
  const { enabled } = state.settings
  setSwitch(ui.enabledSwitch, enabled)
  ui.enabledLabel.textContent = t(enabled ? 'on' : 'off')
  ui.settingsBody.classList.toggle('opacity-55', !enabled)
}

function renderThisTab(): void {
  const { settings, tab, keptAwake, notice } = state
  const hostname = getWebHostname(tab?.url)
  const suspendable = isSuspendableUrl(tab?.url)

  ui.siteHost.textContent = hostname ?? tab?.url ?? ''
  ui.siteTitle.textContent = tab?.title ?? ''
  ui.siteLetter.textContent = (hostname ?? tab?.title ?? '?')
    .charAt(0)
    .toUpperCase()
  // Letter fallback when there is no safe favicon or it failed to load.
  const favicon = tab ? getFaviconSrc(tab) : null
  const showFavicon = favicon !== null && favicon !== failedFavicon
  ui.siteFavicon.hidden = !showFavicon
  ui.siteLetter.hidden = showFavicon
  if (showFavicon && ui.siteFavicon.src !== favicon)
    ui.siteFavicon.src = favicon

  const protection = tab
    ? getProtection(tab, settings, keptAwake)
    : 'restricted'
  const status = describeStatus(protection, notice)
  ui.status.dataset.tone = status.tone
  ui.statusText.textContent = t(
    status.message,
    t(timeoutLabel(settings.timeoutMs)).toLowerCase()
  )

  ui.suspendNow.disabled =
    !settings.enabled || !suspendable || notice === 'suspending'
  ui.tabControls.hidden = !suspendable
  setSwitch(ui.keepAwakeSwitch, keptAwake)

  // Wildcard and path entries are managed in the whitelist view, not here.
  const sitePattern = getSitePattern(tab?.url)
  const match = findMatchingPattern(tab?.url, settings.whitelist)
  ui.neverSuspendLabel.textContent = t('neverSuspendHost', hostname ?? '')
  setSwitch(ui.neverSuspendSwitch, match !== undefined)
  ui.neverSuspendSwitch.disabled =
    !sitePattern || (match !== undefined && match !== sitePattern)
  ui.neverSuspendSwitch.title = match && match !== sitePattern ? match : ''
}

function renderAllTabs(): void {
  const { settings, windowSuspended } = state
  ui.otherTabsLabel.textContent =
    windowSuspended === null
      ? t('otherTabs')
      : t('tabsSuspendedCount', String(windowSuspended))
  ui.suspendWindow.disabled = !settings.enabled
  ui.timeoutSelect.value = String(settings.timeoutMs)
  setSwitch(ui.skipPinnedSwitch, settings.skipPinned)
  setSwitch(ui.skipAudibleSwitch, settings.skipAudible)
  setSwitch(ui.showBadgeSwitch, settings.showBadge)

  const count = settings.whitelist.length
  const countText =
    count === 1 ? t('siteCountOne') : t('siteCountMany', String(count))
  for (const element of document.querySelectorAll('.whitelist-count')) {
    element.textContent = countText
  }
}

function renderWhitelist(): void {
  const { whitelist } = state.settings
  const query = ui.whitelistInput.value.trim().toLowerCase()
  const candidate = normalizePattern(ui.whitelistInput.value)
  const canAdd = candidate !== null && !whitelist.includes(candidate)
  ui.whitelistAdd.disabled = !canAdd

  const visible = whitelist.filter((pattern) =>
    pattern.toLowerCase().includes(query)
  )
  ui.whitelistList.replaceChildren(...visible.map(createWhitelistItem))
  ui.whitelistList.hidden = visible.length === 0

  ui.whitelistEmpty.hidden = visible.length > 0
  ui.whitelistEmpty.textContent = !query
    ? t('whitelistEmpty')
    : canAdd
      ? t('whitelistNoMatchAdd', candidate)
      : t('whitelistNoMatch')
}

function createWhitelistItem(pattern: string): HTMLLIElement {
  const fragment = ui.whitelistItem.content.cloneNode(true) as DocumentFragment
  const item = fragment.querySelector('li')
  const icon = fragment.querySelector('.site-icon')
  const host = fragment.querySelector('.host')
  const remove = fragment.querySelector('.remove')
  if (!item || !icon || !host || !(remove instanceof HTMLButtonElement)) {
    throw new Error('Whitelist item template is malformed')
  }
  icon.textContent = pattern.replace(/^\*\./, '').charAt(0).toUpperCase()
  host.textContent = pattern
  remove.setAttribute('aria-label', t('removeHost', pattern))
  remove.addEventListener('click', () => {
    run(() =>
      updateSettings({
        whitelist: removePattern(state.settings.whitelist, pattern)
      })
    )
  })
  return item
}

// ------------------------------------------------------------------ actions

/** Runs an async handler; failures are logged rather than lost. */
function run(action: () => Promise<unknown>): void {
  action().catch((error: unknown) => {
    console.error('[New Tab Suspender] popup action failed:', error)
  })
}

async function saveSettings(patch: Partial<Settings>): Promise<void> {
  setState({ settings: await updateSettings(patch), notice: null })
}

/** The whitelist entry for the tab's whole site, stored the way the list keeps it. */
function getSitePattern(url: string | undefined): string | null {
  const hostname = getWebHostname(url)
  return hostname ? normalizePattern(hostname) : null
}

async function toggleNeverSuspend(): Promise<void> {
  const pattern = getSitePattern(state.tab?.url)
  if (!pattern) return
  const { whitelist } = state.settings
  await saveSettings({
    whitelist: whitelist.includes(pattern)
      ? removePattern(whitelist, pattern)
      : addPattern(whitelist, pattern)
  })
}

async function toggleKeepAwake(): Promise<void> {
  const tabId = state.tab?.id
  if (tabId === undefined) return
  const keptAwake = !state.keptAwake
  await keepAwakeStore.setKeptAwake(tabId, keptAwake)
  setState({ keptAwake, notice: null })
}

async function suspendCurrentTab(): Promise<void> {
  const tabId = state.tab?.id
  if (tabId === undefined) return
  setState({ notice: 'suspending' })
  const request: SuspendTabRequest = { type: 'suspend-tab', tabId }
  // If the background can't be reached, say so rather than stay "suspending".
  const result = await browser.runtime
    .sendMessage<SuspendTabRequest, SuspendTabResult | undefined>(request)
    .catch(() => undefined)
  if (result?.ok) window.close()
  else setState({ notice: result?.reason ?? 'failed' })
}

let windowNoticeTimer: ReturnType<typeof setTimeout> | undefined

async function suspendOtherTabs(): Promise<void> {
  const windowId = state.tab?.windowId
  if (windowId === undefined) return
  ui.suspendWindow.disabled = true
  const request: SuspendWindowRequest = { type: 'suspend-window', windowId }
  const result = await browser.runtime
    .sendMessage<SuspendWindowRequest, SuspendWindowResult | undefined>(request)
    .catch(() => undefined)
  // On failure, show 0 and re-enable the button (render does both).
  setState({ windowSuspended: result?.count ?? 0 })
  clearTimeout(windowNoticeTimer)
  windowNoticeTimer = setTimeout(() => {
    setState({ windowSuspended: null })
  }, 2500)
}

async function addWhitelistEntry(): Promise<void> {
  const pattern = normalizePattern(ui.whitelistInput.value)
  if (!pattern) return
  ui.whitelistInput.value = ''
  await saveSettings({
    whitelist: addPattern(state.settings.whitelist, pattern)
  })
}

function showView(view: PopupState['view']): void {
  setState({ view })
  if (view === 'whitelist') ui.whitelistInput.focus()
  else ui.openWhitelist.focus()
}

function bindEvents(): void {
  const onClick = (
    button: HTMLButtonElement,
    action: () => Promise<unknown>
  ) => {
    button.addEventListener('click', () => {
      run(action)
    })
  }
  onClick(ui.enabledSwitch, () =>
    saveSettings({ enabled: !state.settings.enabled })
  )
  onClick(ui.skipPinnedSwitch, () =>
    saveSettings({ skipPinned: !state.settings.skipPinned })
  )
  onClick(ui.skipAudibleSwitch, () =>
    saveSettings({ skipAudible: !state.settings.skipAudible })
  )
  onClick(ui.showBadgeSwitch, () =>
    saveSettings({ showBadge: !state.settings.showBadge })
  )
  onClick(ui.keepAwakeSwitch, toggleKeepAwake)
  onClick(ui.neverSuspendSwitch, toggleNeverSuspend)
  onClick(ui.suspendNow, suspendCurrentTab)
  onClick(ui.suspendWindow, suspendOtherTabs)

  ui.timeoutSelect.addEventListener('change', () => {
    run(() => saveSettings({ timeoutMs: Number(ui.timeoutSelect.value) }))
  })

  ui.openWhitelist.addEventListener('click', () => {
    showView('whitelist')
  })
  ui.closeWhitelist.addEventListener('click', () => {
    showView('main')
  })
  ui.whitelistInput.addEventListener('input', renderWhitelist)
  ui.whitelistForm.addEventListener('submit', (event) => {
    event.preventDefault()
    run(addWhitelistEntry)
  })
  ui.siteFavicon.addEventListener('error', () => {
    failedFavicon = ui.siteFavicon.src
    render()
  })
}

// --------------------------------------------------------------------- init

function populateTimeoutOptions(): void {
  ui.timeoutSelect.replaceChildren(
    ...TIMEOUT_OPTIONS.map(({ ms, label }) => new Option(t(label), String(ms)))
  )
}

async function init(): Promise<void> {
  document.documentElement.lang = browser.i18n.getUILanguage()
  localizeDocument()
  populateTimeoutOptions()

  const [[tab], settings] = await Promise.all([
    browser.tabs.query({ active: true, currentWindow: true }),
    loadSettings()
  ])
  const keptAwake =
    tab?.id === undefined ? false : await keepAwakeStore.isKeptAwake(tab.id)

  state = {
    settings,
    tab,
    keptAwake,
    view: 'main',
    notice: null,
    windowSuspended: null
  }
  bindEvents()
  render()

  watchSettings((next) => {
    setState({ settings: next })
  })
}

run(init)
