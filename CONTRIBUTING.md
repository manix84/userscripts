# 🤝 Contributing

Thank you for helping improve these userscripts. Keep changes focused, readable and compatible with Tampermonkey, Violentmonkey and Greasemonkey wherever practical. Documentation and user-facing text use British English.

## 🛠️ Set up the repository

Install Node.js 22 or newer, then run:

```sh
npm ci
npm run validate
```

The pre-commit hook checks staged JavaScript, JSON, Markdown and YAML files. Run `npm run lint:fix` or `npm run format` when you intentionally want files changed automatically.

## 🤝 Add or change a userscript

Each userscript lives in `scripts/<script-name>/` and includes one kebab-case `.user.js` file, a README, a changelog and meaningful tests. Start from `templates/`, replace every placeholder and add the script to the root catalogue.

Userscripts must remain standalone vanilla JavaScript with no build step or runtime dependency. Keep configuration local to the userscript manager, avoid browser globals, analytics, tracking, credentials and unnecessary external requests. Treat fetched HTML as untrusted.

## 📋 Metadata and versions

The `@version` value is authoritative and follows semantic versioning. Keep the script README and root catalogue in sync, then run `npm run validate:metadata`.

Release one script at a time:

1. Update its `@version` and changelog.
2. Run `npm ci` and preview the tag with `npm run release -- rargb-enhanced --dry-run`.
3. Merge the change to `main` so the raw update URL serves the new version, then sync your local `main`.
4. Run `npm run release -- rargb-enhanced --push` from the clean checkout. The command validates the repository, checks the local commit against `origin/main`, and creates and pushes an annotated tag such as `rargb-enhanced/v0.2.0`. Omit `--push` to create the tag locally.
5. Add matching GitHub release notes when useful.

A script release does not change any other script's version.

## 🧪 Testing site integrations

Use realistic, minimal fixtures that contain no personal information. Cover missing DOM structures, dynamic updates, unsafe fetched markup and network failures. If a target site cannot be inspected, document the unverified assumptions and do not claim live compatibility.
