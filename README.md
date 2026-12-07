# NoteRelay

[简体中文说明](README.zh-CN.md)

![Obsidian](https://img.shields.io/badge/Obsidian-Desktop-7C3AED?logo=obsidian&logoColor=white)
![Version](https://img.shields.io/badge/version-0.1.10-blue)
![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-green)

NoteRelay is an Obsidian desktop plugin for Markdown creators. It turns the active note into platform-specific previews and clipboard content for WeChat Official Accounts, Toutiao, Xiaohongshu, and X. It does not sign in to social platforms, store publishing credentials, or publish content automatically.

## Features

| Platform | Preview and formatting | Output |
| --- | --- | --- |
| WeChat Official Accounts | Six built-in themes, validated AI-generated JSON themes, Markdown rich text, account variables, images, and code blocks | Copy inline-styled HTML with a plain-text fallback |
| Toutiao | A fixed native preview modeled on the official editor, account variables, and an ending signature | Copy structured HTML with a plain-text fallback |
| Xiaohongshu | 3:4 HD cards, automatic pagination, eleven built-in themes, reusable custom themes, and editable dates, backgrounds, and image styles | Copy or download the current page as PNG, or export all pages as a ZIP archive |
| X | Long-form rich-text preview, title handling, table-to-list conversion, media position markers, and a media checklist | Copy rich text and plain text; upload images, GIFs, and videos natively in X |

All four platforms support multiple creator profiles. Account details are used only for previews, signatures, and `{{variable}}` replacement.

## Product boundaries

- NoteRelay does not provide one-click publishing, scheduled publishing, or automated login.
- It does not read or store platform passwords, cookies, or tokens.
- It does not call the publishing APIs of WeChat, Toutiao, Xiaohongshu, or X.
- It does not attempt to bypass platform risk controls.
- The user always reviews and completes the final publishing action in the destination editor.

## Screenshots

**WeChat Official Accounts · Moyu Green theme**

![NoteRelay WeChat Official Accounts tab with a formatted article preview](assets/screenshots/wechat-preview.png)

**Toutiao · Native-style preview**

![NoteRelay Toutiao tab with a native-style article preview](assets/screenshots/toutiao-preview.png)

**Xiaohongshu · Forest Morning theme**

![NoteRelay Xiaohongshu tab with card preview, theme controls, and image export](assets/screenshots/xiaohongshu-editor.png)

**X · Long-form preview and media checklist**

![NoteRelay X tab with a long-form article preview and a media checklist](assets/screenshots/x-preview.png)

## Installation

### Manual installation

1. Download or build `main.js`, `manifest.json`, and `styles.css`.

2. Create this directory in your Vault:

   ```text
   .obsidian/plugins/noterelay/
   ```

3. Put the three files in that directory.

4. Open Obsidian → Settings → Community plugins and enable NoteRelay.

NoteRelay currently supports Obsidian desktop only.

## Usage

1. Open a Markdown note in Obsidian.
2. Select the paper-plane icon in the left ribbon to open NoteRelay.
3. Choose WeChat, Toutiao, Xiaohongshu, or X.
4. Select an account, theme, or template and inspect the preview.
5. Copy or export the result.
6. Paste the content or upload the exported PNGs in the destination editor, then review the result before publishing.

### WeChat Official Accounts

- Select “Copy WeChat article” to copy rich text.
- After pasting, check images, code blocks, long links, and tables.
- Styles are emitted as inline CSS to reduce style loss in the WeChat editor.

### Toutiao

- The toolbar exposes account selection only; the plugin uses one fixed preview modeled on Toutiao's official editor.
- Headings, blockquotes, lists, tasks, code, and tables are formatted for pasting into Toutiao's ProseMirror editor.
- The output does not rely on external theme colors, complex cards, gradients, or positioned layouts that the platform may filter.
- The account signature is appended as a plain paragraph; avoid contact details, QR codes, or off-platform promotion.
- Select “Copy Toutiao article,” paste into the Toutiao editor, and perform a final check.

### Xiaohongshu

1. Choose an account and the default or memo template. In the default template, you can show today's date, hide it, or pick a date.
2. Pick one of the eleven built-in themes. A theme sets the font family, font size, text colors, card background, and image borders and corners. Use **Manage themes** to create or edit a reusable theme with a live preview and a low-contrast indicator.
3. Expand **Individual adjustments** to override the font, size, color, or background image for the selected account. You can reduce the background image opacity for readability. Choose **Follow the theme for all** to clear those overrides. Set an individual image's width or corner radius under the preview.
4. Review the 3:4 cards, then copy or download the current PNG, or export every page as a ZIP archive. Notes split at level-one or level-two headings, with overflow continuing onto new pages automatically.

Creator profiles support an avatar and bio. Choose a local avatar in Settings to center-crop and compress it to `256 × 256`. The default template footer uses the profile signature and includes the creator ID when provided.

### X

- Copied content includes rich-text and plain-text formats.
- Markdown tables are converted into lists that work better in the X editor.
- Images, GIFs, videos, and X posts generate a media checklist and insertion markers.
- Because the X editor cannot reliably turn HTML images into uploaded media, add media with X's native upload controls.

## Accounts and variables

Each platform can have multiple accounts and shows only the fields used by its renderer:

- WeChat: account name, account description/signature, and custom variables.
- Toutiao: account name, account description/signature, and custom variables.
- Xiaohongshu: creator name, creator ID, avatar, bio/promo text, and custom variables.
- X: display name, username/ID, ending signature, and custom variables.

Enter one variable per line in Settings:

```text
Column=AI Watch
AuthorName=NoteRelay
Closing=Follow me for more practical AI notes
Topics=#AI #Obsidian
```

Use the variables in Markdown:

```markdown
# {{Column}}

Author: {{AuthorName}}

{{Closing}}
```

Variables without configured values remain as `{{VariableName}}`, making omissions easy to spot in the preview.

## Supported Markdown

- Headings, paragraphs, bold, italic, and strikethrough
- Ordered and unordered lists
- Blockquotes, fenced code blocks, and inline code
- Links, images, and horizontal rules
- Tables
- YAML frontmatter
- Obsidian local image links

Each platform applies compatibility handling based on the capabilities of its editor. Always treat the final result in the destination editor as authoritative.

## Local development

Node.js and npm are required.

```bash
npm install
npm run dev
```

Run the release checks before publishing:

```bash
npm run check
node --check main.js
```

Build artifacts:

```text
main.js
manifest.json
styles.css
```

Using a separate test Vault and symlinking the build artifacts into `.obsidian/plugins/noterelay/` can shorten the development loop.

## ☕ Sponsorship and support

If NoteRelay is useful to you and you would like to support its ongoing maintenance, you can send a tip through WeChat Pay.

<p align="center">
  <strong>WeChat Pay</strong><br><br>
  <img src="assets/wechat-sponsor-qr.png" alt="NoteRelay WeChat Pay sponsorship QR code" width="320">
</p>

- [View the supporters list](docs/Support.en.md)

## Releases

The generated `main.js` file is not committed to the repository. When a maintainer pushes a semantic-version tag matching both `manifest.json` and `package.json`, GitHub Actions runs the checks and build, then attaches these files to the GitHub Release:

- `main.js`
- `manifest.json`
- `styles.css`

For example, to release `0.1.10`:

```bash
git tag 0.1.10
git push origin 0.1.10
```

## Project structure

```text
src/
├── core/                  # Shared account variables, images, clipboard, and platform utilities
├── platforms/
│   ├── wechat/           # WeChat parsing, themes, and compatible output
│   ├── toutiao/          # Toutiao rich-text rendering and compatible output
│   ├── rednote/          # Xiaohongshu templates, themes, pagination, and image export
│   └── x/                # X long-form preview, media checklist, and copy output
├── themes/               # Built-in theme registry and lookup
├── ui/                   # Obsidian views, settings, and modals
├── defaults.ts           # Default settings
├── main.ts               # Plugin wiring and lifecycle
└── types.ts              # Shared domain models
```

## Referenced projects and copyright

NoteRelay uses or references the following open-source projects:

- [gzh-design-skill](https://github.com/isjiamu/gzh-design-skill): the primary source for the six WeChat themes and parts of the compatible layout structure; licensed under `AGPL-3.0-or-later`.
- [Note to RED](https://github.com/Yeban8090/note-to-red): the primary source for Xiaohongshu templates, themes, pagination, and preview interactions; licensed under the MIT License.
- [Spider Media](https://github.com/ivanzwb/spider-media): the reference for Toutiao structure, styling, and ProseMirror paste compatibility; licensed under the MIT License.
- [ximen-notetomp](https://github.com/ximencuisu/ximen-notetomp): referenced for its multi-platform product organization; NoteRelay does not directly copy its source code.
- [md-to-x-article-skill](https://github.com/shaom/md-to-x-article-skill): referenced for its X long-form “rich-text copy plus native media upload” workflow; NoteRelay does not directly copy its source code.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for complete copyright notices, modification notes, and third-party license texts.

Runtime dependencies `markdown-it`, `html-to-image`, and `fflate` use open-source licenses compatible with this project.

## License

NoteRelay is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE).

Because the project includes modifications and adaptations of AGPL-3.0-or-later components and theme structures, NoteRelay no longer uses the MIT License for the project as a whole. Distributing a modified version or providing it as a network service requires making the corresponding source code available under the AGPL-3.0-or-later and retaining copyright and license notices.

Third-party components under the MIT License retain their original MIT copyright notices. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Follow the author

### Personal WeChat

<img src="https://blog-oss.x-qu.com/blog/20260723181509936.png" alt="Personal WeChat QR code" width="224">

### WeChat Official Account

<img src="https://raw.githubusercontent.com/x-supermeng/noterelay/main/assets/wechat-official-account.png" alt="Super Meng WeChat Official Account QR code" width="720">
