# 💻 GitHub – Open in Visual Studio Code

Version **2.2.2** adds **Clone in Visual Studio Code** to the Code menu on GitHub repository pages.

## 📥 Installation

With Tampermonkey, Violentmonkey or Greasemonkey installed, [install the userscript](https://raw.githubusercontent.com/manix84/userscripts/main/scripts/github-open-in-vscode/github-open-in-vscode.user.js). Open a repository's **Code** menu and select **Clone in Visual Studio Code**. Your browser may ask permission to open the desktop app.

If you already installed the gist version, replace it with the repository copy to switch update sources.

## 🔍 Troubleshooting

The option depends on the English **Download ZIP** menu row. GitHub markup or localisation changes can prevent it from appearing. If the option appears but selecting it does nothing, check that desktop Visual Studio Code is installed and your browser can open `vscode://` links.

## 🔒 Privacy

The script reads the repository's clone URL from the page and passes it to Visual Studio Code when you select the menu item. It uses no userscript grants, stores no settings and makes no network requests of its own.

See the [changelog](./CHANGELOG.md).
