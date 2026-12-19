# New Tab Suspender

A lightweight extension that suspends inactive tabs using the browser's native
discard API, for **Firefox** and **Chrome** from one TypeScript codebase.

- Suspends background tabs after a chosen idle time (30 seconds to 7 days)
- "Suspend now" for the current tab, or all other tabs in the window
- Keep a single tab awake, or whitelist sites: `example.com`, `*.example.com`
  (with subdomains), `example.com/docs` (a section), `*` as a wildcard
  (`*.example.com/questions/*`, or `*` for every site), `file:///*` (local files)
- Optionally skip pinned tabs and tabs playing audio (a paused video gets a
  fresh timeout, so picture-in-picture isn't cut off)
- Never suspends a tab using your camera, microphone or screen (Firefox)
- Toolbar badge shows how many tabs are suspended (hidden at 0, can be turned off)
- Keyboard shortcuts (change them in Firefox's "Manage Extension Shortcuts" or
  `chrome://extensions/shortcuts`). On Mac, use <kbd>Ctrl</kbd>+<kbd>Shift</kbd>
  instead of <kbd>Alt</kbd>+<kbd>Shift</kbd>:
  - <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> open the popup
  - <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> suspend the current tab
  - <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd> keep the current tab awake (on/off)
  - <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>W</kbd> suspend other tabs in the window
- English, Spanish, French, Hindi, Russian, Portuguese (Brazil and Portugal)

## Requirements

Firefox 115+ or Chrome 121+. Both builds are Manifest V3.

## Development

Requires Node 24 and pnpm (`corepack enable`).

```sh
pnpm install
pnpm dev            # Chrome, with hot reload
pnpm dev:firefox    # Firefox
pnpm check          # typecheck + lint + format check + tests
pnpm build          # .output/chrome-mv3
pnpm build:firefox  # .output/firefox-mv3
pnpm zip && pnpm zip:firefox   # store-ready zips in .output/
```

## How it works

A `sweep` alarm runs every 30 seconds. It queries background tabs and discards
each one whose `lastAccessed` is older than the timeout and that no rule
protects. The background keeps no in-memory state, so it is unaffected by the
MV3 background being stopped. Expect suspension up to 30 seconds after the
timeout.

| Path                            | Purpose                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| `src/core/`                     | Pure logic (rules, settings, whitelist, sweep), unit tested     |
| `src/lib/`                      | Browser-facing helpers: settings storage, keep-awake, i18n      |
| `src/entrypoints/background.ts` | Alarm, migration and "Suspend now" handler                      |
| `src/entrypoints/popup/`        | Popup UI (plain TypeScript + Tailwind)                          |
| `public/_locales/`              | Translations; `tests/locales.test.ts` checks they match English |

"Keep this tab awake" uses `sessions.setTabValue` on Firefox (survives browser
restarts) and `storage.session` on Chrome (cleared when the browser quits).

Settings from v1.x are migrated automatically on update.

## Publishing

- **Chrome Web Store**: upload `.output/*-chrome.zip`.
- **Firefox (AMO)**: upload `.output/*-firefox.zip`. The code is bundled, so
  AMO also asks for the source: upload `.output/*-sources.zip`, created by
  `pnpm zip:firefox`. Build instructions for reviewers: `pnpm install && pnpm build:firefox`
  (Node 24, pnpm via corepack).

Pushing a `v*` tag makes CI attach both zips to the GitHub release.

## FAQ

**I can't find the extension's settings.**
Click the puzzle-piece (Extensions) button in the toolbar, then pin New Tab
Suspender. Its icon then stays on the toolbar; click it to open the settings.

**Suspended tabs have grey, faded icons in Firefox.**
Firefox does this, not the extension. To keep icons in colour, open
`about:config` and set `browser.tabs.fadeOutExplicitlyUnloadedTabs` to `false`.

**Why does a tab reload when I open it?**
Suspending uses the browser's own tab discarding: the page is unloaded to free
memory and loads again when you return. Unsaved form input may be lost, so keep
such tabs awake or whitelist the site.

## License

MIT
