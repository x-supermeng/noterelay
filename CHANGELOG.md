# Changelog

All notable changes to NoteRelay are documented in this file.

## [0.1.11] - 2026-12-07

### Fixed

- NoteRelay settings now appear in Obsidian's settings search on 1.13.0 and later. Selecting a result opens the matching control. The settings page remains available on older supported versions.

[0.1.11]: https://github.com/x-supermeng/noterelay/compare/0.1.10...0.1.11

## [0.1.10] - 2026-12-07

### Added

- Added an option to include or omit the leading H1 when copying an X long-form article, and expanded media detection for the upload checklist.
- Made Xiaohongshu export quality configurable for PNG and ZIP exports.

### Changed

- Preserve the current Xiaohongshu page and preview scroll position when refreshing the same note.
- Compress local Xiaohongshu background images before saving, and keep per-image adjustments with a note when it is renamed.
- Validate saved settings on load, reduce repeated saves during editing, and confirm deletions of accounts and custom WeChat themes.

### Fixed

- Keep code blocks, inline code, and links intact when processing Markdown, including local image paths that contain spaces.
- Improve WeChat inline image and caption rendering, and preserve code line breaks and table columns in Toutiao's plain-text clipboard output.

[0.1.10]: https://github.com/x-supermeng/noterelay/compare/0.1.9...0.1.10

## [0.1.9] - 2026-12-07

### Added

- Added reusable Xiaohongshu themes with a live editor for fonts, text and background colors, image borders, and corner radii. The editor flags low-contrast color combinations.
- Added per-account font color overrides and date controls for the default Xiaohongshu template. The date can show today, use a selected date, or be hidden.

### Changed

- Updated all eleven built-in Xiaohongshu themes to apply typography, readable palettes, and image styling together. Background images now blend with the theme background at an adjustable opacity.
- Reorganized the Xiaohongshu editor around account and template settings, theme selection, collapsible individual adjustments, and visible copy and export actions.
- Removed the automatic follow prompt from the card footer.
- Updated both READMEs with one screenshot for each platform tab and refreshed the Xiaohongshu workflow.

### Fixed

- Fixed local avatar and background image selection when Obsidian opens settings in a separate window.

[0.1.9]: https://github.com/x-supermeng/noterelay/compare/0.1.8...0.1.9

## [0.1.8] - 2026-08-31

### Added

- Added validated AI-generated JSON themes for WeChat, including a documented prompt template, safe palette and typography controls, and per-account theme selection.
- Added a standard configurable footer engagement card for custom WeChat themes, with controlled colors, corner radii, and shadow options.

### Changed

- Changed WeChat Markdown quote blocks to emphasize content without automatically injecting the account name or author signature.
- Improved the custom-theme modal so controls wrap on narrow windows without horizontal scrolling.
- Preserved invalid imported custom-theme JSON as repairable data while excluding it from rendering and theme selection.

[0.1.8]: https://github.com/x-supermeng/noterelay/compare/0.1.7...0.1.8

## [0.1.7] - 2026-08-31

### Added

- Added Toutiao preview and rich-text copy support, with fixed editor-compatible formatting and optional account signatures.
- Added per-platform visibility toggles for the preview tabs.
- Added per-account presentation memory for WeChat themes and Xiaohongshu templates, themes, fonts, font sizes, and background settings.

### Changed

- Updated the interface, documentation, and platform guidance to include Toutiao.
- Kept an article title and its first Xiaohongshu level-two section together when pagination begins.

[0.1.7]: https://github.com/x-supermeng/noterelay/compare/0.1.6...0.1.7

## [0.1.5] - 2026-08-05

### Added

- Added per-image width controls with auto, preset, and slider modes in Xiaohongshu previews.
- Added per-image corner-radius controls, defaulting to square corners.
- Persisted image width and radius overrides independently for each note and image.

### Changed

- Changed the default Xiaohongshu pagination boundary to level-two headings.
- Reduced the spacing between Xiaohongshu card content and signatures.
- Vertically centered table-cell content and introduced compact table styles for dense cards.
- Improved image-width feedback to distinguish configured width from actual rendered width.

### Fixed

- Split oversized Xiaohongshu tables by rows while preserving table headers on continuation cards.
- Prevented long tables and lists from causing runaway pagination or blank card output.
- Recalculated image proportions after pagination and image loading instead of showing a stale default value.
- Focused the card containing the selected image before measuring or adjusting it.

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

[0.1.5]: https://github.com/x-supermeng/noterelay/compare/0.1.4...0.1.5
[0.1.4]: https://github.com/x-supermeng/noterelay/compare/0.1.3...0.1.4
