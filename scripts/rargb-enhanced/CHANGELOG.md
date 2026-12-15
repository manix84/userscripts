# 📋 Changelog

All notable changes to RARGB Enhanced are documented here. Versions follow [Semantic Versioning](https://semver.org/).

## 📋 [Unreleased]

- Added HTTPS match rules for 36 listed mirrors and enforced same-origin mode for pagination fetches.

## 📋 [0.4.0] - 2026-12-15

- Retry failed continuous pagination with increasing delays and a five-minute cutoff. The retry control switches from cancel to manual retry when automatic attempts stop.
- Hide the duplicate bottom pager while infinite scrolling is active and use the top page numbers to jump within the results.
- Move settings into a single userscript-manager menu command and place reset in the dialog.
- Replace the automatic seeder checkbox with a default sort field and direction drawn from native sortable headers.
- Highlight likely TV and movie packs and add a page-scoped **Packs only** checkbox.
- Fill the pack view from subsequent pages in bounded batches when continuous pagination is enabled.
- Give pack rows a green tint while preserving the saturation and lightness of the native row shading.
- Expand the full-size preview over its thumbnail without blurring the page, shifting the image inward at viewport edges.
- Combine thumbnail zoom and detail navigation into one interaction setting, independent of when thumbnails load.
- Let hover zoom load an unopened thumbnail without a preliminary click, while keeping its detail link available.

## 📋 [0.3.0] - 2026-12-15

- Move settings into a grouped dialog with a blurred backdrop.
- Keep settings accessible through a userscript-manager command and a fallback when the browser cannot open a native modal.
- Recognise thumbnail URLs in title-cell images, image links and static hover markup, including on appended results.
- Reuse matching recommended posters and look up missing previews on same-origin detail pages on click or near the viewport.
- Give thumbnails a compact **Thumb** column after **Cat.** and match the site's table-cell styling for both added headers.
- Add configurable thumbnail click actions and optional magnet and `.torrent` icons in a Downloads column.
- Use borderless MDI download icons, with a smaller magnet glyph and a consistent 2 px gap.
- Time out stalled detail requests so later thumbnail and download lookups can continue.

## 📋 [0.2.1]

- Read adult categories from the category column and icon metadata on appended results.
- Retain advertised numbered page links across requests and show a retry when the next advertised page cannot be resolved.

## 📋 [0.2.0]

- Recognise numbered pagination and offer a manual Load more mode with retry.
- Add thumbnail previews and a configurable minimum seeder filter.

## 📋 [0.1.0] - 2026-12-15

### ➕ Added

- Configurable category-metadata adult filtering.
- Same-origin infinite scrolling with deduplication, safe DOM insertion and retry support.
- Native server-side seed sorting with session-scoped manual overrides.
- Persistent script-menu preferences and optional debug logging.
