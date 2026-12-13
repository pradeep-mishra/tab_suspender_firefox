Product Requirements Document (PRD)

1. Overview
   New Tab Suspender is a lightweight browser extension for Firefox and Chrome that automatically suspends inactive tabs to reduce overall memory usage. It leverages the browser's native discard API to free up resources without closing tabs.

2. Problem Statement
   Modern browsers often consume significant memory when many tabs are open, leading to slow performance and high resource usage. Users need a way to keep many tabs open without sacrificing browser speed or system memory.

3. Features
   Automatic Tab Suspension: Inactive tabs are suspended after a user-defined period.
   Configurable Timeout: Users can select how long a tab must be inactive before suspension (from 5 seconds to 5 hours).
   Whitelist: Users can add specific website hosts to a whitelist to prevent them from being suspended.
   Do Not Suspend Current Tab: Option to keep the current tab always active.
   Ignore Audible Tabs: Option to prevent suspension of tabs playing audio.
   Ignore Pinned Tabs: Option to prevent suspension of pinned tabs.
   Global Suspend Toggle: Option to enable/disable the suspender globally.
   Multilingual Support: UI supports multiple languages (English, Spanish, French, Hindi, Russian).
4. User Stories
   As a user, I want inactive tabs to be suspended automatically so my browser uses less memory.
   As a user, I want to set how long a tab can be inactive before it is suspended.
   As a user, I want to whitelist certain sites so they are never suspended.
   As a user, I want to prevent tabs with audio or pinned tabs from being suspended.
   As a user, I want to disable the extension temporarily without uninstalling it.
5. Technical Requirements
   Browser Compatibility: Works on Firefox (manifest v2) and Chrome (manifest v3).
   Permissions: Requires access to tabs, storage, and sessions APIs.
   Background Script: Manages tab state, timers, and suspension logic.
   Popup UI: Allows users to configure settings and manage the whitelist.
   Localization: Uses \_locales for language support.
   No External Dependencies: Pure JavaScript, no frameworks.
