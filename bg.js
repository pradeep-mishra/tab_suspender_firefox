// Global state for tab management and settings
let tabs = {}
let timeoutCount = 300000 // Default: 5 minutes
let suspendApp = 'false'
let audible = 'false'
let pinned = 'false'
let whitelisted = ''

// --- Utility Functions ---
function updateSettingFromStorage(change) {
  if (change.timeoutCount) {
    timeoutCount = Number(change.timeoutCount.newValue)
  } else if (change.suspendApp) {
    suspendApp = change.suspendApp.newValue === 'true' ? 'true' : 'false'
  } else if (change.audible) {
    audible = change.audible.newValue === 'true' ? 'true' : 'false'
  } else if (change.pinned) {
    pinned = change.pinned.newValue === 'true' ? 'true' : 'false'
  } else if (change.whitelisted) {
    whitelisted = change.whitelisted.newValue
  }
}

async function initializeSettings() {
  const storage = browser.storage.local
  const keys = [
    'whitelisted',
    'timeoutCount',
    'suspendApp',
    'audible',
    'pinned'
  ]
  for (const key of keys) {
    await storage.get(key).then((result) => {
      if (result && result[key] !== undefined) {
        switch (key) {
          case 'timeoutCount':
            timeoutCount = Number(result[key])
            break
          case 'suspendApp':
            suspendApp = result[key] === 'true' ? 'true' : 'false'
            break
          case 'audible':
            audible = result[key] === 'true' ? 'true' : 'false'
            break
          case 'pinned':
            pinned = result[key] === 'true' ? 'true' : 'false'
            break
          case 'whitelisted':
            whitelisted = result[key]
            break
        }
      }
    })
  }
}

function clearTabTimeout(tabId) {
  if (tabs[tabId] && tabs[tabId].timeout) {
    try {
      clearTimeout(tabs[tabId].timeout)
    } catch (e) {}
    tabs[tabId].timeout = null
  }
}

// --- Main Logic ---
async function loadScript() {
  await initializeSettings()

  browser.storage.onChanged.addListener(updateSettingFromStorage)

  // Initialize all tabs and set discard timers
  browser.storage.local.get('timeoutCount').then(async function () {
    const allTabs = await browser.tabs.query({})
    // Use for...of instead of forEach with async
    for (const tab of allTabs) {
      if (!tabs[tab.id]) tabs[tab.id] = {}
      tabs[tab.id].tab = {
        id: tab.id,
        pinned: tab.pinned,
        audible: tab.audible
      }
      if (!tab.active) {
        await setDiscardTimer(tab.id, tab.id)
      }
    }
  })

  // Listen for tab events
  browser.tabs.onCreated.addListener((tab) => {
    if (!tabs[tab.id]) tabs[tab.id] = {}
    tabs[tab.id].tab = tab
  })

  browser.tabs.onRemoved.addListener((tabId) => {
    clearTabTimeout(tabId)
    tabs[tabId] = {}
  })

  browser.tabs.onActivated.addListener(async (tab) => {
    setDiscardTimer(tab.tabId, tab.previousTabId)
  })
}

async function setDiscardTimer(tabId, previousTabId) {
  clearTabTimeout(tabId)
  if (suspendApp === 'true') return true
  if (!previousTabId) return

  let isLive
  try {
    isLive = await getTabValue(previousTabId, 'live')
  } catch (e) {
    // Defensive: session may not exist
    return
  }
  if (isLive === '1') return true

  let tabInfo
  try {
    tabInfo = await browser.tabs.get(previousTabId)
  } catch (e) {
    return
  }
  if (audible === 'true' && tabInfo.audible) return true
  if (pinned === 'true' && tabInfo.pinned) return true

  let host = ''
  try {
    host = String(new URL(tabInfo.url).host)
  } catch (e) {}
  // Use delimiter to avoid partial matches in whitelist
  if (whitelisted && whitelisted.split(';').includes(host)) return true

  if (!tabs[previousTabId]) tabs[previousTabId] = {}
  tabs[previousTabId].timeout = setTimeout(
    async function (tId) {
      if (suspendApp === 'true') return true
      try {
        await browser.tabs.discard(tId)
      } catch (e) {}
    },
    timeoutCount,
    previousTabId
  )
}

async function getCurrentTabId() {
  let tabArray = await browser.tabs.query({ currentWindow: true, active: true })
  return tabArray[0].id
}

async function getTabValue(tabId, key) {
  return await browser.sessions.getTabValue(tabId, key)
}

// Initialize extension
loadScript()
