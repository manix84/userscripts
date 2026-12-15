# 🗄️ Amazon Instant Video, Mass Licence Deleter

**Deprecated · Version 0.3.4**

The original script added bulk deletion controls to the legacy Amazon Instant Video library. Those controls could permanently remove purchased video licences.

## 🔒 Security changes

The retired version has no runtime behaviour. It removes the legacy deletion form, background requests, account ID and CSRF token extraction, and page-derived HTML insertion. The metadata is restricted to HTTPS on the original library hosts.

## 📦 Existing installations

Disable or uninstall any older copy in your userscript manager. Copies installed from the gist may still use that update source.

See the [changelog](./CHANGELOG.md).
