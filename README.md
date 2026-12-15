# 📜 Userscripts

A collection of configurable, independently installable browser userscripts that improve websites, automate repetitive tasks and customise the browsing experience. Scripts use vanilla JavaScript, require no build step and have no runtime dependencies.

## 📜 Available userscripts

| Userscript                                                                       | Version | Description                                                                                              | Install                                                                                                                           | Source                                                                       |
| -------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [RARGB Enhanced](./scripts/rargb-enhanced/README.md)                             | 0.2.1   | Adult-content filtering, infinite scrolling, native seed sorting and configurable preferences for RARGB. | [Install](https://raw.githubusercontent.com/manix84/userscripts/main/scripts/rargb-enhanced/rargb-enhanced.user.js)               | [View source](./scripts/rargb-enhanced/rargb-enhanced.user.js)               |
| [GitHub – Open in Visual Studio Code](./scripts/github-open-in-vscode/README.md) | 2.2.3   | Adds a Visual Studio Code option to GitHub's Code menu.                                                  | [Install](https://raw.githubusercontent.com/manix84/userscripts/main/scripts/github-open-in-vscode/github-open-in-vscode.user.js) | [View source](./scripts/github-open-in-vscode/github-open-in-vscode.user.js) |
| [YTS Magnet Buttons](./scripts/yts-magnet-buttons/README.md)                     | 1.2.4   | Converts torrent download buttons to magnet links on YTS movie pages.                                    | [Install](https://raw.githubusercontent.com/manix84/userscripts/main/scripts/yts-magnet-buttons/yts-magnet-buttons.user.js)       | [View source](./scripts/yts-magnet-buttons/yts-magnet-buttons.user.js)       |
| [Amazon Instant Video, Mass Licence Deleter](./scripts/aivyvl/README.md)         | 0.3.4   | **Deprecated.** Former bulk licence deletion tool. Deletion is disabled.                                 | —                                                                                                                                 | [View source](./scripts/aivyvl/aivyvl.user.js)                               |

## 🧩 Supported managers

Scripts are designed for current releases of [Tampermonkey](https://www.tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/) and [Greasemonkey](https://www.greasespot.net/). See each script's documentation for its verified compatibility and known limitations.

## 🛠️ Development

Node.js 22 or newer is required for repository tooling.

```sh
npm ci
npm run validate
```

Useful individual commands include `npm run lint`, `npm run format:check`, `npm run test`, `npm run test:coverage` and `npm run validate:metadata`. There is deliberately no userscript build step: the committed `.user.js` file is the distributable script.

## 🤝 Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md) before proposing a change. Reusable starting points live in [`templates/`](./templates/), while each production script owns its documentation, changelog and tests.

## 📜 Licence

This repository is available under the [MIT Licence](./LICENSE).
