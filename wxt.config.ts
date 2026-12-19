import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

const GECKO_ID = '{6a65273e-2b26-40f5-b66e-8eed317307da}'

export default defineConfig({
  srcDir: 'src',
  imports: false,
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: '__MSG_appTitle__',
    description: '__MSG_appDescription__',
    default_locale: 'en',
    homepage_url: 'https://github.com/pradeep-mishra/tab_suspender_firefox',
    icons: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png'
    },
    action: {
      default_title: '__MSG_appTitle__',
      default_icon: {
        16: 'icons/icon-16.png',
        32: 'icons/icon-32.png'
      },
      // Firefox hides new extension icons in the extensions menu; put ours on
      // the toolbar at install so people can find the settings (#22).
      // Chrome has no equivalent.
      ...(browser === 'firefox' ? { default_area: 'navbar' } : {})
    },
    // Mac uses Ctrl+Shift: Option+Shift types characters there (‡, , ...).
    // Users can change these in about:addons → Manage Extension Shortcuts
    // (Firefox) or chrome://extensions/shortcuts (Chrome). #20
    commands: {
      _execute_action: {
        suggested_key: { default: 'Alt+Shift+S', mac: 'MacCtrl+Shift+S' }
      },
      'suspend-tab': {
        suggested_key: { default: 'Alt+Shift+D', mac: 'MacCtrl+Shift+D' },
        description: '__MSG_cmdSuspendTab__'
      },
      'toggle-keep-awake': {
        suggested_key: { default: 'Alt+Shift+K', mac: 'MacCtrl+Shift+K' },
        description: '__MSG_cmdToggleKeepAwake__'
      },
      'suspend-window': {
        suggested_key: { default: 'Alt+Shift+W', mac: 'MacCtrl+Shift+W' },
        description: '__MSG_cmdSuspendWindow__'
      }
    },
    permissions: [
      'tabs',
      'storage',
      'alarms',
      // Firefox: `sessions` backs "Keep this tab awake" (survives restarts).
      // Chrome: `favicon` serves cached icons via /_favicon/ (no network).
      ...(browser === 'firefox' ? ['sessions'] : ['favicon'])
    ],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: GECKO_ID,
              strict_min_version: '115.0',
              // Nothing leaves the browser.
              data_collection_permissions: { required: ['none'] }
            }
          }
        }
      : // 121: tab.lastAccessed. 120: 30-second alarms.
        { minimum_chrome_version: '121' })
  }),
  // AMO reviewers get the source zip; keep local notes out of it.
  zip: { excludeSources: ['project-details.md', '.github/**'] },
  vite: () => ({
    plugins: [tailwindcss()],
    // The polyfill only adds an unused fetch() to the bundle.
    build: { modulePreload: { polyfill: false } }
  })
})
