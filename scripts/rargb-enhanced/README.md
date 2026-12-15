# 📜 RARGB Enhanced

Version **0.4.0** — a configurable userscript that enhances RARGB browsing with category-aware adult-content filtering, infinite scrolling, server-side sorting and script-menu preferences.

> [!IMPORTANT]
> Live compatibility is currently unverified. On 15 December 2026, automated inspection of `https://rargb.to` received a Cloudflare challenge rather than the results DOM. The implementation uses conservative adapters based on representative RARBG-style markup, keeps native pagination visible, and fails safely when expected structures are absent.

## ✨ Features

- Hides rows whose category metadata explicitly identifies them as Adult, XXX or Porn; title text is not used as the primary signal.
- Allows adult results when an adult option is explicitly selected in the page's category control.
- Loads same-origin result pages near the bottom of the list, with request throttling, deduplication, safe HTML insertion, a loading state and retries.
- Uses the website's sortable headers so the chosen default field and direction apply server-side and persist across appended pages.
- Respects a different manual sort for the rest of the browser tab's session.
- Provides a settings dialog in the userscript manager menu and prefixed debug logs.

## 📥 Installation

1. Install Tampermonkey, Violentmonkey or Greasemonkey.
2. [Install RARGB Enhanced](https://raw.githubusercontent.com/manix84/userscripts/main/scripts/rargb-enhanced/rargb-enhanced.user.js).
3. Review and confirm the permissions shown by your userscript manager.

The script runs on `rargb.to` and the 36 HTTPS mirror hosts listed in the [userscript metadata](./rargb-enhanced.user.js). It updates from the repository's `main` branch. Mirrors must expose compatible results markup for the features to work. Live mirror compatibility is unverified, and pagination stays on the origin of the current page.

## ⚙️ Configuration

With continuous pagination enabled, the top page numbers jump within the results and the duplicate bottom pager is hidden. Selecting an unloaded page loads the intervening pages in order, with an option to cancel the jump. Ctrl-click or Command-click still opens the mirror's original link in a new tab.

**Thumbnails** controls when previews load. **Thumbnail interaction** offers five modes: click to zoom, hover to zoom, click to open the detail page, zoom on hover with details on click, and no action. Each mode assigns at most one action to a click.

Check **Packs only** above the right side of the results table to show likely TV and movie packs. With continuous pagination enabled, the script checks up to five additional pages to fill a page's worth of matches. **Find more packs** checks another batch. The checkbox resets on a new search or page jump and stays checked through a settings reload on the same page. Pack highlighting can be disabled in settings.

Under **Previews**, choose whether clicking a loaded thumbnail opens the original image in a modal, opens the result details, or does nothing. Under **Downloads**, independently enable the magnet and `.torrent` icons. The Downloads column appears when either option is on. If a link is missing from the listing, the first click looks it up on the same-origin detail page and the second opens the resolved link. Entries without a matching link show an unavailable icon.

The download controls use [Material Design Icons](https://github.com/Templarian/MaterialDesign) under the [Apache 2.0 licence](./LICENSE-MDI.txt).

Choose **Open RARGB Enhanced settings** in Tampermonkey’s script menu. The dialog groups previews, result filters, browsing, and diagnostics. Saving reloads the page. Thumbnail previews appear in the **Thumb** column after **Cat.** If a result has no image in the listing, the script reuses a matching recommended poster or looks for a poster on the same-origin detail page. Detail lookups run on click or when a row nears the viewport in **Always show** mode. Some entries have no recognised poster. A minimum of 0 disables the seeder filter. Unknown counts stay visible.

| Setting                        | Default             | Behaviour                                                                                    |
| ------------------------------ | ------------------- | -------------------------------------------------------------------------------------------- |
| Hide adult content             | Enabled             | Removes results identified by category metadata as adult.                                    |
| Respect explicit adult filters | Enabled             | Leaves adult results visible when an adult category is intentionally selected.               |
| Infinite scrolling             | Enabled             | Appends subsequent same-origin result pages near the bottom of the list.                     |
| Default sorting and direction  | Seeders, descending | Chooses a sortable header and direction. Choose Site default to leave sorting to the mirror. |
| Debug logging                  | Disabled            | Writes `[RARGB Enhanced]` diagnostic messages to the browser console.                        |

The dialog’s **Reset to defaults** button clears stored preferences. Setting changes are saved through modern `GM.*` or legacy `GM_*` storage APIs. A reload may be required for changes affecting pagination or sorting.

## 🧩 Supported managers

The compatibility layer supports both asynchronous `GM.*` APIs and legacy synchronous `GM_*` APIs used by Tampermonkey, Violentmonkey and Greasemonkey. Automated tests cover both API styles; manual live-browser verification is still outstanding.

## 🔍 Known limitations

- Current RARGB DOM selectors, category identifiers and sorting query parameters could not be verified because the site returned a Cloudflare challenge during development.
- Adult filtering deliberately prefers false negatives over hiding legitimate results. A category without recognisable textual metadata is left visible.
- Infinite scrolling only uses links exposed by native pagination and never requests another origin. Native pagination remains visible as a fallback.
- Default sorting uses native links with a recognised sort field and direction. Headers without a sort link are omitted.

## 🔍 Troubleshooting

If the script does not recognise the current results page, use the website normally through its native controls. Enable **Debug logging**, reload, and check the browser console for messages prefixed with `[RARGB Enhanced]`. Include the page URL with private search terms removed, browser, userscript manager, script version and relevant HTML structure in a [bug report](https://github.com/manix84/userscripts/issues/new/choose).

## 🔒 Privacy and security

Preferences stay in userscript-manager storage. The script includes no analytics, tracking or credentials. Pagination and thumbnail detail lookups make same-origin requests. HTTPS preview URLs supplied directly by listing rows may use a separate image host and are requested without a referrer. Fetched rows are parsed as HTML, dangerous elements and inline event handlers are removed, and fetched scripts are never executed.

See the [changelog](./CHANGELOG.md) for release history.
