import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  parseHexColor,
  parseCssColor,
  channelToLinear,
  relativeLuminance,
  contrastRatio,
  classifyWcagLevel,
  evaluateContrastPair,
  auditDesignPayload
} from '../src/shared/wcag-contrast.js';
import {
  generateTailwindV4Theme,
  generateDesignSpecMarkdown
} from '../src/shared/design-spec-export.js';
import {
  createSnapshotQueue,
  exportQueueAsMarkdown,
  exportQueueAsJson
} from '../src/shared/snapshot-queue.js';
import { createMemoryStorageAdapter } from '../src/shared/polar-license-client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('WCAG 2.1 sRGB math verifies AAA, AA, and FAIL pairs accurately', () => {
  // Exact boundary math
  assert.equal(channelToLinear(0), 0);
  assert.equal(channelToLinear(255), 1);
  assert.equal(relativeLuminance([0, 0, 0]), 0);
  assert.equal(Number(relativeLuminance([255, 255, 255]).toFixed(4)), 1);

  // Max contrast (AAA)
  assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(classifyWcagLevel(21), 'AAA');

  // Exact AA / AAA thresholds
  const aaaPair = evaluateContrastPair('#111827', '#FFFFFF', { selector: 'h1', sampleText: 'Heading' });
  assert.ok(aaaPair.ratio >= 17);
  assert.equal(aaaPair.level, 'AAA');
  assert.equal(aaaPair.passesAA, true);
  assert.equal(aaaPair.passesAAA, true);

  const aaPair = evaluateContrastPair('#767676', '#FFFFFF', { selector: 'p.muted', sampleText: 'Muted copy' });
  assert.equal(aaPair.ratio, 4.54);
  assert.equal(aaPair.level, 'AA');
  assert.equal(aaPair.passesAA, true);
  assert.equal(aaPair.passesAAA, false);

  const failPair = evaluateContrastPair('#999999', '#FFFFFF', { selector: '.low-contrast', sampleText: 'Hard to read' });
  assert.equal(failPair.ratio, 2.85);
  assert.equal(failPair.level, 'FAIL');
  assert.equal(failPair.passesAA, false);

  // Alpha compositing over white background
  const semiTransparent = evaluateContrastPair('rgba(0, 0, 0, 0.5)', 'rgb(255, 255, 255)');
  assert.equal(semiTransparent.fg, '#808080');
  assert.equal(semiTransparent.bg, '#FFFFFF');
  assert.equal(semiTransparent.level, 'FAIL');

  // Malformed colors return null cleanly
  assert.equal(parseHexColor('not-a-hex'), null);
  assert.equal(parseCssColor('rgb(invalid)'), null);
  assert.equal(contrastRatio('bogus', '#FFFFFF'), null);
  assert.equal(evaluateContrastPair(null, undefined), null);
});

test('auditDesignPayload handles empty/malformed payloads and sanitizes XSS strings', () => {
  const emptyReport = auditDesignPayload(null);
  assert.equal(emptyReport.title, 'Untitled Page');
  assert.equal(emptyReport.summary.totalChecked, 0);
  assert.equal(emptyReport.summary.failCount, 0);

  const xssPayload = {
    title: '<script>alert(1)</script>Malicious <b>Title</b>',
    url: 'javascript:alert(1)',
    customProperties: [
      { name: '--brand-primary', value: '#2563EB' },
      { name: '--evil; } body { color: red', value: '#FF0000' },
      { name: '--font-main', value: 'Inter<script>alert(1)</script>, sans-serif' }
    ],
    palette: [{ color: 'rgb(37, 99, 235)', count: 5 }, { color: 'not-a-color', count: 2 }],
    fonts: [{ family: 'Inter<img src=x onerror=alert(1)>, sans-serif', count: 4 }],
    contrastPairs: [
      {
        selector: 'button<script>alert(1)</script>.cta',
        sampleText: '<script>alert(1)</script>Buy Now',
        fg: '#999999',
        bg: '#FFFFFF'
      },
      {
        selector: 'h1.hero',
        sampleText: 'Welcome',
        fg: '#0F172A',
        bg: '#FFFFFF'
      }
    ]
  };

  const report = auditDesignPayload(xssPayload);
  assert.ok(!report.title.includes('<script>'));
  assert.ok(!report.title.includes('alert(1)'));
  assert.equal(report.url, '');
  // Invalid custom property name rejected
  assert.equal(report.customProperties.some((p) => p.name.includes('evil')), false);
  // Failing pair sorted first
  assert.equal(report.contrastChecks.length, 2);
  assert.equal(report.contrastChecks[0].level, 'FAIL');
  assert.equal(report.contrastChecks[1].level, 'AAA');
  assert.ok(!report.contrastChecks[0].selector.includes('<script>'));
  assert.ok(!report.contrastChecks[0].sampleText.includes('alert(1)'));

  // Exporters produce clean Markdown + Tailwind v4 @theme with zero XSS leakage
  const specMd = generateDesignSpecMarkdown(report);
  const themeCss = generateTailwindV4Theme(report);
  assert.match(specMd, /# DESIGN_SPEC/);
  assert.match(specMd, /Mathematical WCAG 2\.1 Contrast Audit/);
  assert.match(specMd, /Remediation Required/);
  assert.match(themeCss, /@theme \{/);
  assert.match(themeCss, /--color-brand-primary: #2563EB;/);

  for (const out of [specMd, themeCss]) {
    assert.ok(!out.includes('<script>'), 'Output must never contain <script>');
    assert.ok(!out.includes('alert(1)'), 'Output must never contain script payload');
    assert.ok(!out.includes('onerror='), 'Output must never contain event handler injection');
    assert.ok(!out.includes('javascript:'), 'Output must never contain javascript: URI');
  }
});

test('content script design-audit.js runs safely in VM, handles empty/malformed DOM, and re-injects cleanly', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src/content/pro/design-audit.js'), 'utf8');
  const handlers = {};
  const PageSnap = {
    registerHandlers(map) {
      Object.assign(handlers, map);
    }
  };

  const styles = new WeakMap();
  const makeNode = (tagName, id, className, text, styleObj, parentElement = null) => {
    const node = {
      nodeType: 1,
      tagName,
      id,
      className,
      parentElement,
      childNodes: text ? [{ nodeType: 3, textContent: text }] : [],
      getBoundingClientRect: () => ({ width: 120, height: 32 })
    };
    styles.set(node, styleObj);
    return node;
  };

  const rootBody = makeNode('BODY', '', '', '', {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    color: 'rgb(17, 24, 39)',
    backgroundColor: 'rgb(255, 255, 255)',
    fontFamily: 'Inter, sans-serif'
  });

  const heading = makeNode(
    'H1',
    'hero-title',
    'title',
    'Design System',
    {
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      color: 'rgb(17, 24, 39)',
      backgroundColor: 'rgba(0, 0, 0, 0)',
      fontFamily: 'Inter, sans-serif',
      fontSize: '32px',
      fontWeight: '700',
      lineHeight: '40px'
    },
    rootBody
  );

  const hiddenEl = makeNode(
    'P',
    'secret',
    '',
    'Hidden text',
    {
      display: 'none',
      visibility: 'visible',
      opacity: '1',
      color: 'rgb(200, 200, 200)',
      backgroundColor: 'rgb(255, 255, 255)'
    },
    rootBody
  );

  const extOverlay = makeNode(
    'DIV',
    'pagesnap-overlay-badge',
    '',
    'Overlay text',
    {
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      color: 'rgb(255, 0, 0)',
      backgroundColor: 'rgb(0, 0, 0)'
    },
    rootBody
  );

  const document = {
    title: 'Demo App',
    documentElement: {
      style: { length: 0 }
    },
    styleSheets: [
      // Cross-origin stylesheet throwing SecurityError
      {
        get cssRules() {
          throw new Error('SecurityError');
        }
      },
      {
        cssRules: [
          {
            selectorText: ':root',
            style: {
              0: '--surface-bg',
              length: 1,
              getPropertyValue: (k) => (k === '--surface-bg' ? '#FFFFFF' : '')
            }
          }
        ]
      }
    ],
    body: {
      querySelectorAll: () => [heading, hiddenEl, extOverlay]
    }
  };

  const context = {
    PageSnap,
    document,
    window: {
      location: { href: 'https://example.com/design' },
      getComputedStyle: (el) => {
        if (el === document.documentElement) {
          return { getPropertyValue: (k) => (k === '--surface-bg' ? '#FFFFFF' : '') };
        }
        return styles.get(el) || { display: 'block', visibility: 'visible', opacity: '1' };
      }
    }
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'design-audit.js' });
  // Re-injection must not throw
  vm.runInContext(source, context, { filename: 'design-audit.js' });

  const extracted = PageSnap.extractDesignAudit();
  assert.equal(extracted.customProperties.length, 1);
  assert.equal(extracted.customProperties[0].name, '--surface-bg');
  assert.equal(extracted.contrastPairs.length, 1);
  assert.equal(extracted.contrastPairs[0].selector, 'h1#hero-title');
  assert.equal(extracted.contrastPairs[0].bg, 'rgb(255, 255, 255)');

  // Malformed/empty DOM must never throw
  document.body = null;
  document.styleSheets = null;
  const emptyExtracted = PageSnap.extractDesignAudit();
  assert.equal(emptyExtracted.contrastPairs.length, 0);
  assert.equal(emptyExtracted.customProperties.length, 0);
});

test('Multi-Page Snapshot Queue persists, deduplicates by URL, and exports Markdown & JSON bundles', async () => {
  const storage = createMemoryStorageAdapter();
  let tick = 1_700_000_000_000;
  const queue = createSnapshotQueue({ storage, now: () => (tick += 1000), maxItems: 3 });

  await queue.addSnapshot({
    title: 'Docs Intro <script>alert(1)</script>',
    url: 'https://example.com/docs/intro',
    markdown: '# Intro\n\nWelcome to docs.'
  });
  await queue.addSnapshot({
    title: 'API Reference',
    url: 'https://example.com/docs/api',
    markdown: '# API\n\nEndpoints list.'
  });
  // Re-queuing same URL updates instead of duplicating
  await queue.addSnapshot({
    title: 'Docs Intro v2',
    url: 'https://example.com/docs/intro',
    markdown: '# Intro v2\n\nUpdated body.'
  });

  const list = await queue.listSnapshots();
  assert.equal(list.length, 2);
  assert.equal(list[0].title, 'Docs Intro v2');

  const mdBundle = exportQueueAsMarkdown(list);
  assert.match(mdBundle, /Multi-Page Snapshot Bundle/);
  assert.match(mdBundle, /## Table of Contents/);
  assert.match(mdBundle, /Docs Intro v2/);
  assert.match(mdBundle, /API Reference/);
  assert.ok(!mdBundle.includes('<script>'));

  const jsonBundle = JSON.parse(exportQueueAsJson(list));
  assert.equal(jsonBundle.format, 'pagesnap-bundle/v1');
  assert.equal(jsonBundle.count, 2);
  assert.equal(jsonBundle.pages[0].url, 'https://example.com/docs/intro');

  // Remove & clear
  const afterRemove = await queue.removeSnapshot(list[0].id);
  assert.equal(afterRemove.length, 1);
  const afterClear = await queue.clearSnapshots();
  assert.equal(afterClear.length, 0);
});

test('Security & bundle invariants: zero unsafe innerHTML in pro.js, minimal manifest, zero secrets or local paths in dist/', () => {
  // 1. Strict XSS check on src/popup/pro.js
  const proPopupSource = fs.readFileSync(path.join(ROOT, 'src/popup/pro.js'), 'utf8');
  assert.ok(!proPopupSource.includes('innerHTML'), 'src/popup/pro.js must NEVER use innerHTML');
  assert.ok(!proPopupSource.includes('outerHTML'), 'src/popup/pro.js must NEVER use outerHTML');
  assert.ok(!proPopupSource.includes('insertAdjacentHTML'), 'src/popup/pro.js must NEVER use insertAdjacentHTML');

  // 2. Minimal manifest permissions
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.ok(!manifest.permissions.includes('<all_urls>'), 'permissions must not contain <all_urls>');
  assert.ok(!manifest.permissions.includes('cookies'), 'permissions must not contain cookies');
  assert.deepEqual(manifest.host_permissions, ['https://api.polar.sh/*']);

  // 3. Build/verify dist package and scan for forbidden tokens / personal paths
  const forbiddenTokens = [
    ['polar', 'oat', ''].join('_'),
    ['', 'Users', ''].join('/'),
    ['Memory', 'Grid'].join(''),
    ['Tech', 'Pulse'].join(''),
    ['Ad', 'Pul'].join('')
  ];

  // Scan all runtime files directly
  const runtimeFiles = ['manifest.json', 'popup.html', 'popup.css'];
  const walkSrc = (dir) => {
    for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) walkSrc(rel);
      else runtimeFiles.push(rel);
    }
  };
  walkSrc('src');

  for (const rel of runtimeFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const token of forbiddenTokens) {
      assert.ok(!content.includes(token), `Forbidden token "${token}" found in ${rel}`);
    }
  }

  // If dist/pagesnap-store-ready.zip exists, inspect every text entry inside it too
  const zipPath = path.join(ROOT, 'dist', 'pagesnap-store-ready.zip');
  if (fs.existsSync(zipPath)) {
    const listOut = execSync(`unzip -Z1 "${zipPath}"`, { encoding: 'utf8' });
    const entries = listOut
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s && /\.(js|json|html|css|ts|md)$/i.test(s));
    for (const entry of entries) {
      const content = execSync(`unzip -p "${zipPath}" "${entry}"`, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
      for (const token of forbiddenTokens) {
        assert.ok(!content.includes(token), `Forbidden token "${token}" found in dist zip entry: ${entry}`);
      }
    }
  }
});
