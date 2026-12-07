<!-- markdownlint-disable MD013 MD033 MD045 -->

# <img src="docs/images/pagesnap-logo.svg?v=3" alt="PageSnap Logo" width="38" align="absmiddle" /> PageSnap

> **1-click UI component, interactive CSS motion replay &amp; 3D WebGL clipper for AI coding agents.**
> Stop pasting messy DevTools DOM dumps or flat screenshots into your AI — capture scoped HTML &amp; CSS, measured hover animations, 3D WebGL asset blueprints, or clean Markdown in one click.

Works out of the box with **Cursor**, **Claude Code**, **v0**, **ChatGPT**, and **Obsidian** — 100% local in **Chrome**, **Edge**, and **Brave** (zero telemetry, zero network interference).

[![Add to Chrome](https://img.shields.io/badge/Chrome_Web_Store-Add_to_Chrome-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/npfkcjfemkkonkkhceammjhfkpkbnkke)
[![Download ZIP](https://img.shields.io/badge/Download_Extension-Latest_ZIP-8B5CF6?style=for-the-badge&logo=github&logoColor=white)](https://github.com/HiepLeHoaiNghia/pagesnap/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](LICENSE)

![Hero demo on live linear.app: PageSnap detects interactive SVG plates, exports a standalone offline file, and replays the exact cumulative hover lift with zero original JavaScript](docs/assets/demo-motion-replay.gif)

> **Why I built this:** When referencing a real site's pricing card or hover transition for Cursor/Claude Code, screenshots lose the layout math and DevTools copies bring megabytes of unrelated CSS. I built PageSnap to grab just the isolated component, its measured hover motion, or loaded 3D assets cleanly in one click — 100% locally.

---

## Install (Under 1 Minute)

### Option 1: Chrome Web Store (recommended)

Install directly in one click from the official store:

👉 [**Add PageSnap to Chrome**](https://chromewebstore.google.com/detail/npfkcjfemkkonkkhceammjhfkpkbnkke)

### Option 2: Manual Install (Load Unpacked)

<details>
<summary><strong>Install from GitHub release ZIP (Chrome / Edge / Brave)</strong></summary>

1. Download [**`pagesnap-store-ready.zip`**](https://github.com/HiepLeHoaiNghia/pagesnap/releases/latest) and unzip it into a permanent folder (e.g. `Documents/pagesnap`).
2. Open `chrome://extensions` and toggle **Developer mode** ON (top-right).
3. Click **Load unpacked** (top-left) and select the unzipped `pagesnap` folder.
4. Pin **PageSnap** to your browser toolbar for 1-click access.

![PageSnap extension card loaded in Chrome](docs/images/step-extension-installed.png?v=2)

</details>

---

## What PageSnap Does

### 1. Interactive Motion Capture &amp; Offline Replay (BETA)

Point PageSnap at interactive hover layers, SVG animations, or CSS transitions (see hero demo on live `linear.app` above):

- **Live Motion HUD:** Inspector turns emerald green on animated components and counts measured hover zones and writes in real time.
- **Measured replay, not guesswork:** Captures actual hover relations, cumulative layer lifts, and computed transitions (`cubic-bezier`, `@keyframes`, `:hover`).
- **1-click offline export (`Copy animated (JS)`):** Outputs a standalone HTML file that replays the exact measured interaction offline with zero original site scripts.

### 2. Live Element Inspector &amp; Floating Actions Dock

Hover and click any card, navbar, pricing table, or section on any live website:

![Live PageSnap inspection workflow on linear.app/pricing: hover any UI element, lock the Floating Actions Dock, expand or shrink selection, copy scoped HTML or Markdown, and open Component Studio](docs/assets/demo-inspect-dock.gif)

- **Precision hierarchy controls (`Expand` / `Shrink` / `▲ ▼`)** widen to a parent container or step into a child element without opening DevTools.
- **1-click scoped HTML &amp; CSS (`Copy HTML`)** isolates exact computed Flex/Grid layouts and scoped `.ps-el-*` rules with zero JavaScript and zero global CSS leaks.
- **1-click region Markdown (`Copy Markdown`)** extracts clean GitHub-Flavored Markdown directly from the selected element.
- **Overflow menu (`•••`)** gives instant access to **Download ZIP**, **Copy AI Prompt**, and experimental motion/3D tools.

### 3. Interactive Component Studio Sandbox

Open **Live Studio** from the dock to inspect, browse generated files, and copy structured AI blueprints before exporting:

![PageSnap Component Studio on linear.app/pricing: live isolated preview, multi-file code browser with motion badges, AI Specs blueprint, and multi-format exports](docs/assets/demo-component-studio.gif)

- **Preview tab:** Isolated live sandbox for the captured component with inline direct text editing (`⋯` menu) and hover/keyframe verification.
- **Code tab (`Code ▾`):** Multi-file browser (`index.html`, `styles.css`, `Component.jsx`, `tokens.json`) where each file carries an explicit motion badge (`Animated (JS)`, `CSS motion`, `Markup only`, `Data`).
- **AI Specs tab:** Ready-to-paste `AI-PROMPT.md` reverse-engineering specification with layout measurements, typography, and design tokens.
- **Multi-format footer:** One-click **Copy animated [BETA]**, **Download ZIP** bundle, or **Other formats** (`Copy code · no JS`, `Copy Selection MD`).

### 4. 3D WebGL / Three.js Asset Discovery &amp; Video Lab (BETA)

When inspecting rich WebGL / Three.js experiences (such as `dogstudio.co`), PageSnap surfaces hidden GPU canvases instead of failing silently:

![PageSnap on live 3D Three.js site dogstudio.co: matcap wolf shader transitions, Floating Dock detecting 24 3D assets and 60fps Video Recording, and AI Specs listing WebGL canvas and loaded models](docs/assets/demo-3d-webgl.gif)

- **Automatic 3D asset discovery (`3D Assets`):** Detects and packages loaded `.glb` models, matcaps, normal maps, and scene textures.
- **60fps Canvas Video Recording:** Records smooth WebM loops directly from live `<canvas>` streams via `captureStream()`.
- **Honest AI Specs (`Render surfaces`):** Explicitly documents background WebGL canvas dimensions, Three.js dependencies, and loaded asset URLs inside `AI-PROMPT.md` so AI coding agents never hallucinate missing 3D layers.

### 5. 1-Click Clean Article Markdown &amp; Offline HTML Snapshot

Click the PageSnap toolbar icon on any technical docs page or article to strip navigation, sidebars, and ads automatically:

![PageSnap Popup split view on react.dev: Mozilla Readability strips navigation and sidebars into clean Markdown with YAML frontmatter, token count, and offline HTML snapshot](docs/assets/demo-popup-markdown.gif)

- **Clean Article vs. Full DOM:** Mozilla Readability extracts pure prose, tables, and fenced code blocks—or switch to **Full DOM** when you want everything on the page.
- **LLM-ready metadata:** Automatic YAML frontmatter (`title`, `url`, `date`), live character &amp; token counts, and an **Obsidian-friendly Wikilinks** toggle in Settings (`⚙️`).
- **Offline HTML Snapshot:** Switch to the **HTML Snapshot** tab to preview and export a standalone single-file `.html` archive or `.zip` package that opens offline anywhere.

---

## Use with Cursor, Claude Code &amp; v0 in 30 Seconds

1. **Inspect (`F2`):** Hover any live component and click **🌐 Copy HTML** (or open **🛠️ Live Studio → 🤖 AI Specs** and click **Copy this file**).
2. **Paste into your AI agent:** Open Cursor Composer (`Cmd+I`), Claude Code, or v0:
   > *"Recreate this UI component in React and Tailwind CSS using the extracted layout and design tokens:*
   > *[PASTE COPIED OUTPUT HERE]"*
3. **Ship pixel-accurate UI:** Scoped `.ps-el-*` rules, computed spacing, and `tokens.json` prevent hallucinated layouts and bloated DOM context.

---

## Reference

<details>
<summary><strong>Why PageSnap? (Comparison)</strong></summary>

| Capability | PageSnap | Paid Proprietary Tools ($30–$60+) | Traditional Web Clippers |
| :--- | :--- | :--- | :--- |
| **License &amp; Pricing** | **100% Free &amp; Open Source (MIT)** | Paid license | Free / Freemium |
| **Clean AI Markdown** | ✅ Built-in (Mozilla Readability) | ❌ HTML only | ⚠️ Whole-page dump |
| **Scoped HTML + CSS** | ✅ Isolated (`.ps-el-*`, No-JS) | ✅ Scoped classes | ❌ Full-page CSS |
| **Motion Replay &amp; 3D Lab** | 🧪 Measured replay + 3D asset discovery | ❌ Static only | ❌ None |
| **AI Design Prompt** | ✅ Structured `AI-PROMPT.md` | ❌ None | ❌ None |
| **Privacy &amp; Telemetry** | ✅ 100% Local (Zero Telemetry) | ⚠️ Closed-source | ⚠️ Cloud servers |
| **Network Footprint** | ✅ Strictly passive (Manifest V3) | ⚠️ Active injection | ⚠️ Variable |

</details>

<details>
<summary><strong>Keyboard Shortcuts</strong></summary>

| Shortcut | Action | Description |
| :--- | :--- | :--- |
| `F1` | **Convert Page** | Extract full article as clean Markdown or HTML snapshot |
| `F2` | **Inspect Region** | Hover and click any UI component to open the Floating Actions Dock |
| `F3` | **HTML Snapshot** | Capture a standalone offline HTML snapshot of the active page |
| `▲ / ▼` | **Expand / Shrink** | Expand selection to parent container or shrink to child element |

</details>

<details>
<summary><strong>Permissions &amp; Privacy</strong></summary>

| Permission | Justification |
| :--- | :--- |
| `activeTab` | Read DOM content on the active tab only when you explicitly invoke PageSnap. |
| `scripting` | Inject the inspector and extraction scripts on demand (zero persistent background content scripts). |
| `clipboardWrite` | Copy formatted Markdown, scoped HTML, or AI prompts directly to your clipboard. |
| `storage` | Save your preferred extraction options (YAML frontmatter, Obsidian wikilinks, raw mode). |
| `downloads` | Download `.md`, offline `.html`, component `.zip` bundles, or WebM clips locally. |
| `contextMenus` | Provide the right-click "Copy selection as Markdown" shortcut. |

*PageSnap operates 100% locally inside your browser. It collects zero analytics, sends zero telemetry, and never requests `<all_urls>`.* See [PRIVACY.md](PRIVACY.md).

</details>

<details>
<summary><strong>Development &amp; Testing</strong></summary>

Zero-build Manifest V3 codebase verified with static checks, contract integrity gates, and headless Chromium E2E suites:

```sh
# 13 static architecture checks + contract integrity tests
npm test

# UI contract suite (Floating Dock, Studio tabs, overflow menu)
npm run test:e2e:ui

# Full headless Chromium E2E smoke tests
npm run test:e2e

# Package Chrome Web Store ZIP (dist/pagesnap-store-ready.zip)
npm run package
```

</details>

---

## Pro Add-On (Optional)

All core Markdown, HTML Snapshot, Inspector Dock, and Component Studio features are **100% free and MIT-licensed forever**. If you want mathematical WCAG 2.1 contrast auditing, 1-click `DESIGN_SPEC.md` + Tailwind v4 `@theme` exports, and multi-page AI snapshot bundles right inside the extension, check out **[PageSnap Pro ($9 one-time, up to 3 devices)](https://buy.polar.sh/polar_cl_I0LKiAzQ89Y1QOmZmFCYnaaIMm7VumtkEMSYf0CtckG)**.

---

## License

MIT © [HiepLeHoaiNghia](https://github.com/HiepLeHoaiNghia). See [LICENSE](LICENSE).

Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · Security: [SECURITY.md](SECURITY.md) · Privacy: [PRIVACY.md](PRIVACY.md)

<details>
<summary><strong>Trademark &amp; Distribution Policy</strong></summary>

The name **"PageSnap"**, the official logo, icons, and branding assets are trademarks of the PageSnap maintainers.
- You **MAY** fork, self-host, and inspect the codebase under the terms of the MIT license.
- You **MAY NOT** redistribute, re-upload, or re-publish this extension (or close derivatives) to public browser extension stores (including the Chrome Web Store, Edge Add-ons, or Firefox Add-ons) using the name "PageSnap", the official branding, or misleading naming that implies official affiliation.

</details>
