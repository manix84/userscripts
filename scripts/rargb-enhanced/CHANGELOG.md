# 📋 Changelog

All notable changes to RARGB Enhanced are documented here. Versions follow [Semantic Versioning](https://semver.org/).

## 📋 [Unreleased]

- Added HTTPS match rules for 36 listed mirrors and enforced same-origin mode for pagination fetches.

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
