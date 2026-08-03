# Changelog

All notable changes to NoteRelay are documented in this file.

## [0.1.4] - 2026-08-03

### Added

- Added WeChat sponsorship sections to the English and Chinese READMEs.
- Added bilingual supporter-list documents and linked them from the About Author page.
- Bundled the WeChat sponsorship QR code so it remains visible without network access.
- Added a compact live avatar preview for account settings that use avatars.

### Changed

- Reworked Xiaohongshu card pagination to use rendered DOM height and semantic element boundaries.
- Improved oversized text splitting, continuation handling, and reflow after fonts and images finish loading.
- Reduced the Xiaohongshu signature bottom offset while keeping the bottom margin stable.
- Kept signatures on one line whenever space permits and allowed multiline signatures to expand upward.
- Removed account settings that are not consumed by the selected platform templates.

### Fixed

- Fixed local images so they can be copied with WeChat rich text into the Official Account editor.
- Fixed local-image rendering in Xiaohongshu and X previews.
- Fixed local and remote images in Xiaohongshu card copy and export.
- Prevented partial text lines and Markdown-rendered elements from being clipped at card boundaries.
- Fixed the sponsorship QR code failing to load in the About Author page.

[0.1.4]: https://github.com/x-supermeng/noterelay/compare/0.1.3...0.1.4
