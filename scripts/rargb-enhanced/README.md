# 📜 RARGB Enhanced

Version **0.3.0** — a configurable userscript that enhances RARGB browsing with category-aware adult-content filtering, infinite scrolling, server-side seed sorting and script-menu preferences.

> [!IMPORTANT]
> Live compatibility is currently unverified. On 15 December 2026, automated inspection of `https://rargb.to` received a Cloudflare challenge rather than the results DOM. The implementation uses conservative adapters based on representative RARBG-style markup, keeps native pagination visible, and fails safely when expected structures are absent.

## ✨ Features

- Hides rows whose category metadata explicitly identifies them as Adult, XXX or Porn; title text is not used as the primary signal.
- Allows adult results when an adult option is explicitly selected in the page's category control.
- Loads same-origin result pages near the bottom of the list, with request throttling, deduplication, safe HTML insertion, a loading state and retries.
- Follows the website's native seed-sort link so sorting happens server-side and persists across appended pages.
- Respects a different manual sort for the rest of the browser tab's session.
- Provides configurable menu commands and prefixed debug logs.

## 📥 Installation

1. Install Tampermonkey, Violentmonkey or Greasemonkey.
2. [Install RARGB Enhanced](https://raw.githubusercontent.com/manix84/userscripts/main/scripts/rargb-enhanced/rargb-enhanced.user.js).
3. Review and confirm the permissions shown by your userscript manager.

The script runs on `rargb.to` and the 36 HTTPS mirror hosts listed in the [userscript metadata](./rargb-enhanced.user.js). It updates from the repository's `main` branch. Mirrors must expose compatible results markup for the features to work. Live mirror compatibility is unverified, and pagination stays on the origin of the current page.

## ⚙️ Configuration

Under **Previews**, choose whether clicking a loaded thumbnail opens the original image in a modal, opens the result details, or does nothing. Under **Downloads**, independently enable the magnet and `.torrent` icons. The Downloads column appears when either option is on. If a link is missing from the listing, the first click looks it up on the same-origin detail page and the second opens the resolved link. Entries without a matching link show an unavailable icon.

The download controls use [Material Design Icons](https://github.com/Templarian/MaterialDesign) under the [Apache 2.0 licence](./LICENSE-MDI.txt).

Open **RARGB Enhanced settings** above the results. The dialog groups previews, result filters, browsing, and diagnostics. Saving reloads the page. Thumbnail previews appear in the **Thumb** column after **Cat.** If a result has no image in the listing, the script reuses a matching recommended poster or looks for a poster on the same-origin detail page. Detail lookups run on click or when a row nears the viewport in **Always show** mode. Some entries have no recognised poster. A minimum of 0 disables the seeder filter. Unknown counts stay visible.

Open the userscript manager's commands menu on RARGB. Each toggle displays its current state.

| Setting                        | Default  | Behaviour                                                                      |
| ------------------------------ | -------- | ------------------------------------------------------------------------------ |
| Hide adult content             | Enabled  | Removes results identified by category metadata as adult.                      |
| Respect explicit adult filters | Enabled  | Leaves adult results visible when an adult category is intentionally selected. |
| Infinite scrolling             | Enabled  | Appends subsequent same-origin result pages near the bottom of the list.       |
| Automatically sort by seeds    | Enabled  | Uses the native descending seeder-sort link when available.                    |
| Debug logging                  | Disabled | Writes `[RARGB Enhanced]` diagnostic messages to the browser console.          |

The **Reset settings to defaults** command clears stored preferences. Setting changes are saved through modern `GM.*` or legacy `GM_*` storage APIs. A reload may be required for changes affecting pagination or sorting.

## 🧩 Supported managers

The compatibility layer supports both asynchronous `GM.*` APIs and legacy synchronous `GM_*` APIs used by Tampermonkey, Violentmonkey and Greasemonkey. Automated tests cover both API styles; manual live-browser verification is still outstanding.

## 🔍 Known limitations

- Current RARGB DOM selectors, category identifiers and sorting query parameters could not be verified because the site returned a Cloudflare challenge during development.
- Adult filtering deliberately prefers false negatives over hiding legitimate results. A category without recognisable textual metadata is left visible.
- Infinite scrolling only uses links exposed by native pagination and never requests another origin. Native pagination remains visible as a fallback.
- Automatic sorting only acts when a native link can be recognised as a seeder sort; it does not guess URL parameters.
- Menu labels can only be removed and re-registered when the userscript manager supplies an unregister API.

## 🔍 Troubleshooting

If the script does not recognise the current results page, use the website normally through its native controls. Enable **Debug logging**, reload, and check the browser console for messages prefixed with `[RARGB Enhanced]`. Include the page URL with private search terms removed, browser, userscript manager, script version and relevant HTML structure in a [bug report](https://github.com/manix84/userscripts/issues/new/choose).

## 🔒 Privacy and security

Preferences stay in userscript-manager storage. The script includes no analytics, tracking or credentials. Pagination and thumbnail detail lookups make same-origin requests. HTTPS preview URLs supplied directly by listing rows may use a separate image host and are requested without a referrer. Fetched rows are parsed as HTML, dangerous elements and inline event handlers are removed, and fetched scripts are never executed.

See the [changelog](./CHANGELOG.md) for release history.
