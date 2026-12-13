import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

const GECKO_ID = '{477aa089-9abb-438b-ba8b-4a713827289c}'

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
