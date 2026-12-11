async function loadScript() {
  // Cache DOM elements
  const elmTimeoutSelect = document.getElementById('timeout_select')
  const elmSuspendAll = document.getElementById('suspend_all')
  const elmCurrentTab = document.getElementById('current_tab')
  const elmAudibleTab = document.getElementById('audible_tabs')
  const elmPinnedTab = document.getElementById('pinned_tabs')
  const elmWhitelistTab = document.getElementById('whitelist_tab')
  const elmWhitelistArrow = document.getElementById('whitelist_arrow')
  const elmWhitelistDiv = document.getElementById('whitelist_div')

  // Set localized UI text
  setLocalizedText()

  // Get current tab
  const tabArray = await browser.tabs.query({
    currentWindow: true,
    active: true
  })
  const currentTabId = tabArray[0]?.id
  if (!currentTabId) return

  // Whitelist accordion toggle
  elmWhitelistArrow.addEventListener('click', () => {
    elmWhitelistDiv.classList.toggle('hidden')
    elmWhitelistArrow.classList.toggle('arrow-down')
    elmWhitelistArrow.classList.toggle('arrow-up')
  })

  // Whitelist checkbox logic
  elmWhitelistTab.addEventListener('change', async (e) => {
    const checked = e.target.checked
    const { whitelisted = '' } = await browser.storage.local.get('whitelisted')
    const [{ url }] = await browser.tabs.query({
      currentWindow: true,
      active: true
    })
    const host = new URL(url).host
    let hosts = whitelisted.split(';').filter(Boolean)
    if (checked) {
      if (!hosts.includes(host)) hosts.push(host)
    } else {
      hosts = hosts.filter((h) => h !== host)
    }
    await browser.storage.local.set({
      whitelisted: hosts.join(';') + (hosts.length ? ';' : '')
    })
  })

  // Pinned, Audible, Timeout, SuspendAll, CurrentTab event listeners
  elmPinnedTab.addEventListener('change', (e) =>
    setStorageFlag('pinned', e.target.checked)
  )
  elmAudibleTab.addEventListener('change', (e) =>
    setStorageFlag('audible', e.target.checked)
  )
  elmTimeoutSelect.addEventListener('change', (e) =>
    browser.storage.local.set({ timeoutCount: e.target.value })
  )
  elmSuspendAll.addEventListener('change', (e) =>
    setStorageFlag('suspendApp', e.target.checked)
  )
  elmCurrentTab.addEventListener('change', async (e) => {
    await browser.sessions.setTabValue(
      currentTabId,
      'live',
      e.target.checked ? '1' : '0'
    )
  })

  // Initialize UI state from storage
  await initializeUIState(
    currentTabId,
    elmTimeoutSelect,
    elmSuspendAll,
    elmAudibleTab,
    elmPinnedTab,
    elmCurrentTab,
    elmWhitelistTab,
    elmWhitelistDiv
  )
}

function setLocalizedText() {
  const ids = [
    ['app_title', 'appTitle'],
    ['suspend_after', 'suspendAfter'],
    ['do_not_suspend_this', 'doNotSuspendThisTab'],
    ['add_to_whitelist', 'addThisToWhitelist'],
    ['ignore_audible', 'ignoreAudible'],
    ['ignore_pinned', 'ignorePinned'],
    ['disable_app', 'disableTabSuspender']
  ]
  ids.forEach(([domId, msgId]) => {
    const el = document.getElementById(domId)
    if (el) el.innerText = browser.i18n.getMessage(msgId)
  })
}

function setStorageFlag(key, checked) {
  browser.storage.local.set({ [key]: checked ? 'true' : 'false' })
}

async function initializeUIState(
  currentTabId,
  elmTimeoutSelect,
  elmSuspendAll,
  elmAudibleTab,
  elmPinnedTab,
  elmCurrentTab,
  elmWhitelistTab,
  elmWhitelistDiv
) {
  const [whitelistedObj, timeoutObj, suspendObj, audibleObj, pinnedObj] =
    await Promise.all([
      browser.storage.local.get('whitelisted'),
      browser.storage.local.get('timeoutCount'),
      browser.storage.local.get('suspendApp'),
      browser.storage.local.get('audible'),
      browser.storage.local.get('pinned')
    ])
  // Whitelist UI
  const whitelisted = whitelistedObj.whitelisted || ''
  elmWhitelistDiv.innerHTML = getWhitelistDivContents(whitelisted)
  const [{ url }] = await browser.tabs.query({
    currentWindow: true,
    active: true
  })
  const host = new URL(url).host
  elmWhitelistTab.checked = whitelisted.split(';').includes(host)
  setTimeout(addClickOnWhitelistDelete, 50, elmWhitelistDiv)
  // Timeout
  if (timeoutObj.timeoutCount) elmTimeoutSelect.value = timeoutObj.timeoutCount
  // Suspend all
  if (suspendObj.suspendApp)
    elmSuspendAll.checked = suspendObj.suspendApp === 'true'
  // Audible
  if (audibleObj.audible) elmAudibleTab.checked = audibleObj.audible === 'true'
  // Pinned
  if (pinnedObj.pinned) elmPinnedTab.checked = pinnedObj.pinned === 'true'
  // Current tab live
  const liveVal = await getTabValue(currentTabId, 'live')
  elmCurrentTab.checked = liveVal === '1'
}

function addClickOnWhitelistDelete(elmWhitelistDiv) {
  const elements = elmWhitelistDiv.getElementsByClassName('whitelist-del-icon')
  Array.from(elements).forEach((element) => {
    element.addEventListener('click', async (e) => {
      const host = e.target.getAttribute('data-host')
      if (host && host.trim()) {
        const { whitelisted = '' } = await browser.storage.local.get(
          'whitelisted'
        )
        let hosts = whitelisted.split(';').filter(Boolean)
        hosts = hosts.filter((h) => h !== host.trim())
        await browser.storage.local.set({
          whitelisted: hosts.join(';') + (hosts.length ? ';' : '')
        })
        elmWhitelistDiv.innerHTML = getWhitelistDivContents(
          hosts.join(';') + (hosts.length ? ';' : '')
        )
        setTimeout(addClickOnWhitelistDelete, 100, elmWhitelistDiv)
      }
    })
  })
}

async function getTabValue(tabId, key) {
  return await browser.sessions.getTabValue(tabId, key)
}

function getWhitelistDivContents(whitelist) {
  let content = '<ul>'
  if (whitelist) {
    const hosts = whitelist.split(';').filter((i) => i.trim())
    for (let i = 0; i < hosts.length; i++) {
      content += `<li><span class="whitelist-item-title">${hosts[i]}</span><span data-host="${hosts[i]}" style="float:right" class="whitelist-del-icon" ><svg data-host="${hosts[i]}" width="12" height="12" viewBox="0 0 12 12" fill="none" class="" name="Delete"><path data-host="${hosts[i]}" d="M1.5 7v3.5c0 .825.675 1.5 1.5 1.5h6c.825 0 1.5-.675 1.5-1.5V7h-9zM9 3V2 1a1 1 0 00-1-1H4a1 1 0 00-1 1v2H0v2h12V3H9zM7 3H5V2h2v1z" fill="#718096"></path></svg></span></li>`
    }
  }
  content += '</ul>'
  return content
}

loadScript()
