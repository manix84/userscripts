# 🧲 YTS Magnet Buttons

Version **1.2.3** converts supported torrent download links on YTS movie pages into magnet links while retaining the original quality labels and styling.

## 📥 Installation

[Install the userscript](https://raw.githubusercontent.com/manix84/userscripts/main/scripts/yts-magnet-buttons/yts-magnet-buttons.user.js) and open a matching YTS movie page. Magnet links require a registered torrent client. Replace the gist installation to switch to repository updates.

## ⚙️ Configuration

Use **Magnet sounds** in your userscript manager's menu to toggle feedback tones. Sounds are off by default. The script requests modern `GM.*` storage and menu APIs.

## 🔍 Compatibility and limitations

The script uses a regular-expression `@include` rule to follow changing YTS domains. Your manager must support that rule and the requested APIs. Conversion requires recognisable movie markup and a 40-character hexadecimal torrent hash. Live site and manager compatibility are unverified.

## 🔒 Privacy

The script makes no network requests of its own. The sound preference is stored in your userscript manager.

See the [changelog](./CHANGELOG.md).
