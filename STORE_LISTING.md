# Chrome Web Store Listing Package for PageSnap

This document contains all pre-written copy, visual asset mappings, and permission justifications ready to copy-paste directly into the [Chrome Web Store Developer Console](https://chrome.google.com/webstore/devconsole).

---

## 🏷️ 1. Store Metadata

- **Extension Name:** `PageSnap — UI, Motion & 3D Clipper for AI`
- **Category:** `Productivity` (Secondary: `Workflow & Planning`)
- **Language:** `English`
- **Pricing:** `Free`

---

## 📝 2. Descriptions

### Summary / Short Description (121 / 132 chars max)
> Clip live UI components, CSS hover animations, 3D WebGL assets & clean Markdown for Cursor, Claude Code & v0. 100% local.

### Detailed Description
```text
PageSnap — 1-Click UI Component, Motion Replay & 3D WebGL Clipper for AI Coding Agents.

Stop pasting messy DevTools DOM dumps or flat screenshots into Cursor, Claude Code, and v0. Inspect any live UI component, interactive hover animation, 3D WebGL canvas, or technical docs page and export scoped HTML & CSS, measured motion replay, structured AI prompts, or clean Markdown in one click.

Works out of the box with Cursor, Claude Code, v0, ChatGPT, and Obsidian — 100% local in your browser with zero telemetry and zero background network interference.

---

WHAT PAGESNAP DOES

1. Interactive Motion Capture & Offline Replay (BETA)
Hover any interactive component with JS hover layers, SVG animations, or CSS transitions:
• Live Motion HUD: Inspector turns emerald green and reports detected animations automatically.
• Measured Replay: Captures real hover relations, cumulative layer lifts, and computed CSS transitions (cubic-bezier, @keyframes, :hover).
• Copy animated (JS): Exports a self-contained offline HTML file that replays the exact same interaction with zero original site scripts.

2. Live Element Inspector & Floating Actions Dock
Hover and click any card, navbar, pricing table, or button on any live webpage:
• Precision Hierarchy Controls (Expand / Shrink / Arrow Keys): Widen to a parent section or step into a child element without opening DevTools.
• Copy HTML (Scoped, No-JS): Isolates exact computed Flex/Grid layouts and scoped classes (.ps-el-*) with zero global CSS leaks—runs cleanly offline anywhere.
• Copy Markdown: Extracts clean GitHub-Flavored Markdown directly from the selected element.
• Overflow Menu (•••): Quick access to Download ZIP, Copy AI Prompt, and experimental motion/3D tools.

3. Interactive Component Studio Sandbox
Open Live Studio from the dock to inspect and customize components before copying:
• Preview Tab: Live isolated sandbox with on-screen Direct Text Edit and hover/keyframe verification.
• Multi-File Code Browser: Inspect index.html, styles.css, Component.jsx, and tokens.json—each tagged with an explicit motion label (Animated JS, CSS motion, Markup only, Data).
• AI Specs Tab: Copy a ready-to-paste AI-PROMPT.md reverse-engineering blueprint with layout measurements, typography, and design tokens.
• 1-Click Bundle Export: Download a complete component ZIP archive or copy no-JS / Markdown formats from the footer.

4. 3D WebGL / Three.js Asset Discovery & Video Lab (BETA)
When inspecting rich WebGL / Three.js experiences:
• 3D Assets Packaging: Automatically discover and download loaded .glb models, matcaps, normal maps, and textures.
• 60fps Canvas Video Recording: Capture smooth WebM loops directly from live canvas streams.
• Render Surface Blueprints: Explicitly lists WebGL canvas dimensions and loaded asset URLs inside AI-PROMPT.md.

5. 1-Click Clean Article Markdown & Offline HTML Snapshot
Click the PageSnap toolbar icon on any article or technical docs page:
• Clean Article vs. Full DOM: Mozilla Readability automatically strips ads, cookie banners, and sidebars—keeping headings, tables, and fenced code blocks intact.
• LLM-Ready Output: Automatic YAML frontmatter (title, url, date), live character & token counts, and an Obsidian-friendly Wikilinks toggle in Settings.
• Offline HTML Snapshot: Preview and export a standalone single-file .html archive or .zip package with inlined assets.

---

USE WITH CURSOR, CLAUDE CODE & v0 IN 30 SECONDS

1. Press F2 (or click Inspect) and click any live web component.
2. Click Copy HTML—or open Live Studio -> AI Specs and click Copy this file.
3. Paste directly into Cursor Composer, Claude Code, or v0 to generate pixel-accurate React/Tailwind code without style hallucinations.

---

EXPERIMENTAL LAB (BETA)

• Copy animated (JS) [BETA]: Offline replay for pointer-driven SVG animations and CSS keyframes.
• 60fps Canvas Video Recording [BETA]: Record smooth WebM loops of canvas animations.
• 3D WebGL Asset Packaging [BETA]: Discover and bundle loaded .glb models, depth maps, and textures.

---

100% LOCAL & ZERO TELEMETRY

• On-Demand Only: No persistent background content scripts and no <all_urls> permission. PageSnap runs only when you click it.
• Zero Tracking: All DOM extraction and CSS computation happen locally inside your browser. No analytics, no external servers.

OPEN SOURCE (MIT)
Inspect the code, view animated demos, or contribute on GitHub:
https://github.com/HiepLeHoaiNghia/pagesnap
```

---

## 🖼️ 3. Store Visual Assets (1280×800 PNGs & README GIFs)

> **Note for Chrome Web Store:** Google Chrome Web Store accepts static **1280×800 PNG/JPEG** screenshots (up to 5) and an optional YouTube video URL—it does not accept animated `.gif` files directly. Upload the five `1280×800` PNGs below, captured from the exact same scenes as the README GIF demos:

| Order | File (1280×800 PNG) | Recommended Caption / Focus |
| :---: | :--- | :--- |
| 1 | `docs/assets/store-05-motion-replay.png` | Capture live interactive SVG/hover animations on `linear.app` and replay them offline with zero original site JavaScript |
| 2 | `docs/assets/store-01-inspect-dock.png` | Hover & click any live UI component (`linear.app/pricing`) to open the Floating Actions Dock |
| 3 | `docs/assets/store-02-component-studio.png` | Inspect extracted components (`linear.app/pricing` Business card) in the isolated Component Studio live preview sandbox |
| 4 | `docs/assets/store-06-3d-webgl.png` | Discover 3D Three.js assets (`.glb`, matcaps, textures) and 60fps canvas recording on `dogstudio.co` |
| 5 | `docs/assets/store-04-popup-markdown.png` | Extract official docs (`react.dev`) into clean Markdown with YAML frontmatter, live token count, and offline HTML snapshots |

Additional screenshot (optional swap for slot #3): `docs/assets/store-03-code-and-ai-specs.png` (Component Studio multi-file Code dropdown).

Animated GIF demos (used in `README.md`, GitHub Releases, and launch posts):
- `docs/assets/demo-motion-replay.gif` — Hero GIF: Live Motion HUD capture on `linear.app` & side-by-side offline animation replay
- `docs/assets/demo-inspect-dock.gif` — Live Inspector & Floating Actions Dock on `linear.app/pricing`
- `docs/assets/demo-component-studio.gif` — Component Studio preview, file browser, AI Specs & export formats on `linear.app/pricing`
- `docs/assets/demo-3d-webgl.gif` — Live 3D Three.js matcap shaders, 24 3D assets discovery & AI Specs on `dogstudio.co`
- `docs/assets/demo-popup-markdown.gif` — Clean Article Markdown, Full DOM toggle, HTML Snapshot & Settings on `react.dev`

---

## 🛡️ 4. Privacy Practices & Permissions Justification

When submitting to the Chrome Web Store, Google requires a justification for each requested permission. Use the exact answers below:

### Single Purpose Description
> Clip web page articles and selected UI components into clean, AI-ready Markdown, scoped offline HTML & CSS, or structured AI design prompts locally in the browser.

### Permission Justifications

| Permission | Justification Text to Enter into Developer Console |
| :--- | :--- |
| `activeTab` | Required to read the DOM and extract article content or selected UI components from the currently active web page only when the user explicitly clicks the extension popup, shortcut, or context menu. |
| `scripting` | Required to inject the element inspector and extraction scripts on demand into the active tab without requesting persistent host permissions or `<all_urls>`. |
| `clipboardWrite` | Required to allow users to copy generated Markdown, scoped HTML & CSS, or AI design prompts directly to their system clipboard with one click. |
| `storage` | Required to persist user configuration preferences (such as YAML frontmatter, Obsidian wikilinks, raw mode, and onboarding hint dismissal) across browser sessions. |
| `downloads` | Required to allow users to download converted `.md` files, standalone offline `.html` snapshots, component `.zip` archives, or recorded WebM clips directly to their local disk. |
| `contextMenus` | Required to provide a convenient right-click shortcut ("Copy region as Markdown") so users can extract selected page regions without opening the popup. |

### Data Usage Declarations
- Does this extension collect user data? **No**
- Does this extension sell user data? **No**
- Does this extension use data for unrelated purposes? **No**
- Privacy Policy URL: `https://github.com/HiepLeHoaiNghia/pagesnap/blob/main/PRIVACY.md`
