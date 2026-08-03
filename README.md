# NoteRelay

> Write once in Markdown, then preview and copy for WeChat Official Accounts, Xiaohongshu, and X.

[简体中文说明](https://github.com/x-supermeng/noterelay/blob/main/README.zh-CN.md)

![Desktop](https://img.shields.io/badge/desktop-supported-7C3AED)
![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-green)

NoteRelay is a desktop content-formatting plugin for Markdown creators. It turns the active note into platform-specific previews and clipboard content without signing in to social platforms or publishing on the user's behalf.

## Features

### WeChat Official Accounts

- Six built-in editorial layouts.
- Markdown headings, lists, quotes, images, links, tables, and code blocks.
- Rich HTML clipboard output with a plain-text fallback.
- Multiple creator profiles and reusable account variables.

### Xiaohongshu

- Fixed 1242 × 1660 output with a 3:4 aspect ratio.
- Automatic pagination for long articles.
- Eleven visual themes plus default and memo templates.
- Custom card backgrounds, creator avatars, names, IDs, and signatures.
- Copy the current card as PNG, download one page, or export every page as a ZIP archive.

### X

- Long-form article preview with optional title handling.
- Markdown tables converted into editor-friendly lists.
- Media position markers and a media checklist.
- Rich-text and plain-text clipboard formats.
- Images, GIFs, and videos remain native X uploads and must be added in the X editor.

## Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release.
2. Create `<vault>/.obsidian/plugins/noterelay/`.
3. Put the three release files in that directory.
4. Reload the app.
5. Open Settings → Community plugins and enable NoteRelay.

NoteRelay currently supports the desktop app.

## Usage

1. Open a Markdown note.
2. Select the paper-plane icon in the left ribbon.
3. Choose WeChat, Xiaohongshu, or X.
4. Select an account, theme, or template.
5. Inspect the preview.
6. Copy or export the result, then paste it into the destination editor.

## Privacy and permissions

NoteRelay reads only the active note needed to produce the preview. Clipboard access occurs only after the user selects a copy action. The plugin does not store social-platform passwords, cookies, or publishing credentials. It does not call publishing APIs, schedule posts, automate logins, or send content automatically.

Always inspect copied text, layout, and images in the destination editor before publishing.

## Development

```bash
npm install
npm run dev
```

Run the complete release checks with:

```bash
npm run check
```

The check command performs TypeScript validation, the official Obsidian plugin lint rules, automated tests, and a production build.

## ☕ Sponsorship and Support

If NoteRelay is useful to you and you would like to support its ongoing maintenance and development, you can send a tip through WeChat Pay.

<p align="center">
  <strong>WeChat Pay</strong><br><br>
  <img src="assets/wechat-sponsor-qr.png" alt="NoteRelay WeChat Pay sponsorship QR code" width="320">
</p>

- [View the supporters list](docs/Support.en.md)

## License

NoteRelay is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). Third-party notices and upstream attribution are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Follow the author

### Personal WeChat

<img src="https://blog-oss.x-qu.com/blog/20260723181509936.png" alt="Personal WeChat QR code" width="224">

### WeChat Official Account

<img src="https://raw.githubusercontent.com/x-supermeng/noterelay/main/assets/wechat-official-account.png" alt="Super Meng WeChat Official Account QR code" width="720">
