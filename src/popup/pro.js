/**
 * PageSnap Pro Popup Controller.
 *
 * Manages:
 *  - Polar.sh license key activation, validation, deactivation, and Upgrade CTA
 *  - Pro 1: Live Design Tokens & Mathematical WCAG 2.1 Contrast Audit
 *  - Pro 2: 1-Click DESIGN_SPEC.md & Tailwind v4 @theme export
 *  - Pro 3: Multi-Page Snapshot Queue & Bundle export (Markdown / JSON)
 *
 * Security invariant: NEVER injects raw HTML strings into the DOM.
 * Every dynamic DOM node is constructed with `document.createElement` and
 * populated solely through `textContent`.
 */

import { appState } from './state.js';
import { ensureInjected } from './inject.js';
import { downloadFile } from './extract.js';
import { ACTIONS } from '../shared/constants.js';
import { POLAR_CONFIG } from '../shared/polar-config.js';
import {
  activateLicense,
  validateLicense,
  deactivateLicense,
  getProStatus,
  isProActive
} from '../shared/polar-license-client.js';
import { auditDesignPayload } from '../shared/wcag-contrast.js';
import {
  generateDesignSpecMarkdown,
  generateTailwindV4Theme
} from '../shared/design-spec-export.js';
import {
  listSnapshots,
  addSnapshot,
  removeSnapshot,
  clearSnapshots,
  exportQueueAsMarkdown,
  exportQueueAsJson
} from '../shared/snapshot-queue.js';

const HEX_COLOR_RE = /^#[0-9A-F]{6}$/i;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function makeSafeFilenameSlug(title, fallback) {
  const slug = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return slug || fallback;
}

function openExternalCheckout(url) {
  const target = typeof url === 'string' && /^https:\/\//i.test(url)
    ? url
    : POLAR_CONFIG.checkoutUrl;
  if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.create === 'function') {
    chrome.tabs.create({ url: target });
    return;
  }
  window.open(target, '_blank', 'noopener,noreferrer');
}

async function copyTextWithFeedback(button, text, doneLabel = 'Copied!') {
  if (!text) return;
  const original = button ? button.textContent : '';
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      button.textContent = doneLabel;
      setTimeout(() => {
        button.textContent = original;
      }, 1800);
    }
  } catch (err) {
    console.error('[PageSnap Pro] Clipboard copy failed:', err);
  }
}

function requestLiveDesignAudit(tabId, frameId) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(
      tabId,
      { action: ACTIONS.EXTRACT_DESIGN_AUDIT },
      { frameId },
      (response) => {
        if (chrome.runtime.lastError) {
          resolve({ success: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response || { success: false, error: 'No response from page.' });
      }
    );
  });
}

function setBannerMessage(bannerEl, message, tone = 'info') {
  if (!bannerEl) return;
  bannerEl.classList.remove('hidden', 'pro-msg-error', 'pro-msg-success', 'pro-msg-info');
  if (!message) {
    bannerEl.classList.add('hidden');
    bannerEl.textContent = '';
    return;
  }
  bannerEl.classList.add(`pro-msg-${tone}`);
  bannerEl.textContent = String(message);
}

function formatGraceDays(ms) {
  const days = Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
  return `${days}d offline grace left`;
}

/**
 * Initializes the PageSnap Pro popup tab and Settings license panel.
 */
export function initPro() {
  const proViewWrapper = document.getElementById('pro-view-wrapper');
  const proTabBadge = document.getElementById('pro-tab-badge');
  const proSubDesc = document.getElementById('pro-sub-desc');
  const settingsProRoot = document.getElementById('pro-settings-section');

  if (!proViewWrapper) return;

  let currentAudit = null;
  let queuedSnapshots = [];
  let lastBanner = { text: '', tone: 'info' };

  async function refreshBadgeAndViews() {
    const status = await getProStatus();
    appState.proActive = status.active;
    if (status.active) {
      queuedSnapshots = await listSnapshots();
    } else {
      queuedSnapshots = [];
      currentAudit = null;
    }

    if (proTabBadge) {
      proTabBadge.textContent = status.active ? 'PRO' : 'LOCK';
      proTabBadge.classList.toggle('pro-badge-active', status.active);
    }

    if (proSubDesc) {
      if (status.active) {
        proSubDesc.textContent = status.offlineGrace
          ? `Pro Active (${formatGraceDays(status.graceRemainingMs)})`
          : 'Pro Active — WCAG Audit, DESIGN_SPEC & Queue';
      } else {
        proSubDesc.textContent = 'Unlock WCAG 2.1 Audit, DESIGN_SPEC.md & Multi-Page Queue';
      }
    }

    renderProPanel(status);
    renderSettingsLicensePanel(status);
  }

  async function handleActivate(rawKey, messageEl) {
    setBannerMessage(messageEl, 'Activating license key...', 'info');
    const result = await activateLicense(rawKey, POLAR_CONFIG.defaultLabel);
    if (result.ok && result.active) {
      lastBanner = { text: 'PageSnap Pro activated.', tone: 'success' };
      await refreshBadgeAndViews();
      return;
    }
    const errText = (result.error && result.error.message) || 'Activation failed.';
    lastBanner = { text: errText, tone: 'error' };
    setBannerMessage(messageEl, errText, 'error');
  }

  async function handleRevalidate(messageEl) {
    setBannerMessage(messageEl, 'Validating license with Polar...', 'info');
    const result = await validateLicense();
    if (result.ok && result.active) {
      lastBanner = {
        text: result.offlineGrace
          ? `Offline grace active (${formatGraceDays(result.graceRemainingMs || 0)}).`
          : 'License verified with Polar.',
        tone: 'success'
      };
      await refreshBadgeAndViews();
      return;
    }
    const errText = (result.error && result.error.message) || 'License validation failed.';
    lastBanner = { text: errText, tone: 'error' };
    await refreshBadgeAndViews();
  }

  async function handleDeactivate(messageEl) {
    setBannerMessage(messageEl, 'Deactivating license...', 'info');
    const result = await deactivateLicense();
    if (result.ok) {
      lastBanner = { text: 'License deactivated on this device.', tone: 'info' };
      await refreshBadgeAndViews();
      return;
    }
    const errText = (result.error && result.error.message) || 'Could not deactivate license.';
    lastBanner = { text: errText, tone: 'error' };
    await refreshBadgeAndViews();
  }

  async function handleRunDesignAudit(statusEl) {
    const active = await isProActive();
    if (!active) {
      lastBanner = { text: 'Activate a PageSnap Pro license to run Design Audit.', tone: 'error' };
      await refreshBadgeAndViews();
      return;
    }

    const tabId = appState.activeTabId;
    const frameId = appState.activeFrameId || 0;
    if (!tabId) {
      setBannerMessage(statusEl, 'No active web page tab available to audit.', 'error');
      return;
    }

    setBannerMessage(statusEl, 'Scanning page tokens and WCAG 2.1 contrast...', 'info');
    await ensureInjected(tabId, frameId);
    const res = await requestLiveDesignAudit(tabId, frameId);
    if (!res || !res.success || !res.data) {
      setBannerMessage(
        statusEl,
        (res && res.error) || 'Failed to inspect page styles. Reload the tab and retry.',
        'error'
      );
      return;
    }

    currentAudit = auditDesignPayload(res.data);
    appState.currentDesignAudit = currentAudit;
    lastBanner = {
      text: `Audit complete: ${currentAudit.summary.passCount}/${currentAudit.summary.totalChecked} pairs pass WCAG AA.`,
      tone: currentAudit.summary.failCount > 0 ? 'info' : 'success'
    };
    await refreshBadgeAndViews();
  }

  async function handleQueueCurrentPage(statusEl) {
    const active = await isProActive();
    if (!active) {
      lastBanner = { text: 'Activate a PageSnap Pro license to use Snapshot Queue.', tone: 'error' };
      await refreshBadgeAndViews();
      return;
    }

    if (!appState.currentMarkdown) {
      setBannerMessage(statusEl, 'No extracted page content yet. Refresh extraction first.', 'error');
      return;
    }

    const { items } = await addSnapshot({
      title: appState.articleTitle || 'Untitled Page',
      url: appState.pageUrl || '',
      markdown: appState.currentMarkdown,
      mode: appState.currentSettings && appState.currentSettings.rawMode ? 'raw' : 'article',
      designAudit: currentAudit ? currentAudit.summary : null
    });
    queuedSnapshots = items;
    lastBanner = { text: `Queued page (${items.length} total in bundle).`, tone: 'success' };
    await refreshBadgeAndViews();
  }

  function renderLockedGate(status) {
    const card = el('div', 'pro-gate-card');

    const title = el('h3', 'pro-gate-title', 'PageSnap Pro');
    const subtitle = el(
      'p',
      'pro-gate-subtitle',
      'Design Tokens, Mathematical WCAG 2.1 Audit, DESIGN_SPEC.md + Tailwind v4 @theme, and Multi-Page Snapshot Bundles.'
    );

    const list = el('ul', 'pro-feature-list');
    [
      'Mathematical WCAG 2.1 sRGB contrast audit (AA >= 4.5:1 / AAA >= 7:1)',
      '1-Click DESIGN_SPEC.md + Tailwind v4 @theme CSS export for AI agents',
      'Multi-Page Snapshot Queue with structured Markdown & JSON bundles'
    ].forEach((text) => {
      list.appendChild(el('li', null, text));
    });

    const form = el('div', 'pro-license-form');
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'pro-license-input';
    input.className = 'pro-license-input';
    input.placeholder = 'Paste Polar license key...';
    input.autocomplete = 'off';
    input.spellcheck = false;

    const btnActivate = el('button', 'pro-btn pro-btn-primary', 'Activate');
    btnActivate.type = 'button';
    btnActivate.id = 'btn-pro-activate';

    form.append(input, btnActivate);

    const msgBox = el('div', 'pro-message hidden');
    msgBox.id = 'pro-license-message';
    if (lastBanner.text) {
      setBannerMessage(msgBox, lastBanner.text, lastBanner.tone);
    } else if (status.error && status.error.message) {
      setBannerMessage(msgBox, status.error.message, 'error');
    }

    const actionsRow = el('div', 'pro-gate-actions');
    const btnUpgrade = el('button', 'pro-btn pro-btn-upgrade', 'Upgrade to PageSnap Pro');
    btnUpgrade.type = 'button';
    btnUpgrade.id = 'btn-pro-upgrade';
    btnUpgrade.addEventListener('click', () => openExternalCheckout(status.checkoutUrl));

    actionsRow.appendChild(btnUpgrade);

    btnActivate.addEventListener('click', () => handleActivate(input.value, msgBox));
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') handleActivate(input.value, msgBox);
    });

    card.append(title, subtitle, list, form, msgBox, actionsRow);
    return card;
  }

  function renderAuditSection(msgBox) {
    const section = el('section', 'pro-section');

    const header = el('div', 'pro-section-header');
    header.appendChild(el('h4', 'pro-section-title', '1. Design Tokens & WCAG 2.1 Audit'));

    const btnRun = el('button', 'pro-btn pro-btn-primary pro-btn-sm', 'Run Audit');
    btnRun.type = 'button';
    btnRun.id = 'btn-pro-run-audit';
    btnRun.addEventListener('click', () => handleRunDesignAudit(msgBox));
    header.appendChild(btnRun);
    section.appendChild(header);

    if (!currentAudit) {
      section.appendChild(
        el(
          'p',
          'pro-empty-hint',
          'Click "Run Audit" to extract CSS tokens, palette, fonts, and WCAG 2.1 sRGB contrast ratios on the current page.'
        )
      );
      return section;
    }

    const s = currentAudit.summary;
    const metrics = el('div', 'pro-metrics-grid');
    metrics.append(
      el('span', 'pro-metric-chip', `${s.tokenCount} tokens`),
      el('span', 'pro-metric-chip', `${s.paletteCount} colors`),
      el('span', 'pro-metric-chip', `${s.fontCount} fonts`),
      el(
        'span',
        `pro-metric-chip ${s.failCount > 0 ? 'pro-chip-fail' : 'pro-chip-pass'}`,
        `WCAG ${s.passRate}% (${s.failCount} fail)`
      )
    );
    section.appendChild(metrics);

    // Export row (Pro 2)
    const exportRow = el('div', 'pro-export-grid');
    const specMd = generateDesignSpecMarkdown(currentAudit);
    const themeCss = generateTailwindV4Theme(currentAudit);
    const slug = makeSafeFilenameSlug(currentAudit.title, 'design-spec');

    const btnCopySpec = el('button', 'pro-btn pro-btn-secondary pro-btn-sm', 'Copy DESIGN_SPEC.md');
    btnCopySpec.type = 'button';
    btnCopySpec.id = 'btn-pro-copy-spec';
    btnCopySpec.addEventListener('click', () => copyTextWithFeedback(btnCopySpec, specMd));

    const btnDlSpec = el('button', 'pro-btn pro-btn-secondary pro-btn-sm', 'Download .md');
    btnDlSpec.type = 'button';
    btnDlSpec.id = 'btn-pro-dl-spec';
    btnDlSpec.addEventListener('click', () =>
      downloadFile(specMd, `${slug}-DESIGN_SPEC.md`, 'text/markdown;charset=utf-8')
    );

    const btnCopyTheme = el('button', 'pro-btn pro-btn-secondary pro-btn-sm', 'Copy @theme CSS');
    btnCopyTheme.type = 'button';
    btnCopyTheme.id = 'btn-pro-copy-theme';
    btnCopyTheme.addEventListener('click', () => copyTextWithFeedback(btnCopyTheme, themeCss));

    const btnDlTheme = el('button', 'pro-btn pro-btn-secondary pro-btn-sm', 'Download theme.css');
    btnDlTheme.type = 'button';
    btnDlTheme.id = 'btn-pro-dl-theme';
    btnDlTheme.addEventListener('click', () =>
      downloadFile(themeCss, `${slug}-theme.css`, 'text/css;charset=utf-8')
    );

    exportRow.append(btnCopySpec, btnDlSpec, btnCopyTheme, btnDlTheme);
    section.appendChild(exportRow);

    // Contrast table preview (top 12 pairs, failures first)
    if (currentAudit.contrastChecks.length > 0) {
      const listEl = el('div', 'pro-contrast-list');
      currentAudit.contrastChecks.slice(0, 12).forEach((check) => {
        const row = el('div', 'pro-contrast-row');
        const badgeClass =
          check.level === 'FAIL'
            ? 'pro-wcag-badge pro-wcag-fail'
            : check.level === 'AAA'
              ? 'pro-wcag-badge pro-wcag-aaa'
              : 'pro-wcag-badge pro-wcag-aa';
        row.appendChild(el('span', badgeClass, `${check.level} ${check.ratio}:1`));

        const swatches = el('span', 'pro-swatch-pair');
        const fgSw = el('span', 'pro-swatch');
        if (HEX_COLOR_RE.test(check.fg)) fgSw.style.backgroundColor = check.fg;
        fgSw.title = `FG ${check.fg}`;
        const bgSw = el('span', 'pro-swatch');
        if (HEX_COLOR_RE.test(check.bg)) bgSw.style.backgroundColor = check.bg;
        bgSw.title = `BG ${check.bg}`;
        swatches.append(fgSw, bgSw);
        row.appendChild(swatches);

        row.appendChild(el('span', 'pro-contrast-selector', check.selector));
        listEl.appendChild(row);
      });
      section.appendChild(listEl);
    }

    return section;
  }

  function renderQueueSection(msgBox) {
    const section = el('section', 'pro-section');

    const header = el('div', 'pro-section-header');
    header.appendChild(
      el('h4', 'pro-section-title', `2. Multi-Page Queue (${queuedSnapshots.length})`)
    );

    const btnAdd = el('button', 'pro-btn pro-btn-primary pro-btn-sm', '+ Queue Page');
    btnAdd.type = 'button';
    btnAdd.id = 'btn-pro-queue-add';
    btnAdd.addEventListener('click', () => handleQueueCurrentPage(msgBox));
    header.appendChild(btnAdd);
    section.appendChild(header);

    if (queuedSnapshots.length === 0) {
      section.appendChild(
        el(
          'p',
          'pro-empty-hint',
          'Queue multiple pages as you browse, then export them as one structured Markdown or JSON bundle.'
        )
      );
      return section;
    }

    const listEl = el('div', 'pro-queue-list');
    queuedSnapshots.forEach((item) => {
      const row = el('div', 'pro-queue-row');
      const info = el('div', 'pro-queue-info');
      info.appendChild(el('div', 'pro-queue-title', item.title));
      info.appendChild(
        el(
          'div',
          'pro-queue-meta',
          `${item.url || 'Local page'} · ~${item.tokenCount || 0} tok`
        )
      );

      const btnRemove = el('button', 'pro-queue-remove', '×');
      btnRemove.type = 'button';
      btnRemove.title = 'Remove from queue';
      btnRemove.addEventListener('click', async () => {
        queuedSnapshots = await removeSnapshot(item.id);
        await refreshBadgeAndViews();
      });

      row.append(info, btnRemove);
      listEl.appendChild(row);
    });
    section.appendChild(listEl);

    const bundleRow = el('div', 'pro-export-grid');
    const btnBundleMd = el('button', 'pro-btn pro-btn-secondary pro-btn-sm', 'Export Bundle .MD');
    btnBundleMd.type = 'button';
    btnBundleMd.id = 'btn-pro-export-bundle-md';
    btnBundleMd.addEventListener('click', async () => {
      if (!(await isProActive())) return;
      const md = exportQueueAsMarkdown(queuedSnapshots);
      downloadFile(md, 'pagesnap-bundle.md', 'text/markdown;charset=utf-8');
    });

    const btnBundleJson = el(
      'button',
      'pro-btn pro-btn-secondary pro-btn-sm',
      'Export Bundle .JSON'
    );
    btnBundleJson.type = 'button';
    btnBundleJson.id = 'btn-pro-export-bundle-json';
    btnBundleJson.addEventListener('click', async () => {
      if (!(await isProActive())) return;
      const json = exportQueueAsJson(queuedSnapshots);
      downloadFile(json, 'pagesnap-bundle.json', 'application/json;charset=utf-8');
    });

    const btnClear = el('button', 'pro-btn pro-btn-danger pro-btn-sm', 'Clear Queue');
    btnClear.type = 'button';
    btnClear.id = 'btn-pro-queue-clear';
    btnClear.addEventListener('click', async () => {
      queuedSnapshots = await clearSnapshots();
      lastBanner = { text: 'Snapshot queue cleared.', tone: 'info' };
      await refreshBadgeAndViews();
    });

    bundleRow.append(btnBundleMd, btnBundleJson, btnClear);
    section.appendChild(bundleRow);

    return section;
  }

  function renderProPanel(status) {
    proViewWrapper.replaceChildren();

    if (!status.active) {
      proViewWrapper.appendChild(renderLockedGate(status));
      return;
    }

    const shell = el('div', 'pro-active-shell');

    // Compact License Status Strip
    const strip = el('div', 'pro-status-strip');
    const stripLeft = el('div', 'pro-status-left');
    stripLeft.appendChild(el('span', 'pro-status-pill', 'PRO ACTIVE'));
    stripLeft.appendChild(el('span', 'pro-status-key', status.maskedKey));
    if (status.offlineGrace) {
      stripLeft.appendChild(el('span', 'pro-status-grace', formatGraceDays(status.graceRemainingMs)));
    }

    const stripActions = el('div', 'pro-status-actions');
    const msgBox = el('div', 'pro-message hidden');
    msgBox.id = 'pro-license-message';
    if (lastBanner.text) {
      setBannerMessage(msgBox, lastBanner.text, lastBanner.tone);
    }

    const btnVerify = el('button', 'pro-btn pro-btn-ghost pro-btn-xs', 'Verify');
    btnVerify.type = 'button';
    btnVerify.id = 'btn-pro-verify';
    btnVerify.addEventListener('click', () => handleRevalidate(msgBox));

    const btnDeactivate = el('button', 'pro-btn pro-btn-danger pro-btn-xs', 'Deactivate');
    btnDeactivate.type = 'button';
    btnDeactivate.id = 'btn-pro-deactivate';
    btnDeactivate.addEventListener('click', () => handleDeactivate(msgBox));

    stripActions.append(btnVerify, btnDeactivate);
    strip.append(stripLeft, stripActions);

    shell.append(strip, msgBox, renderAuditSection(msgBox), renderQueueSection(msgBox));
    proViewWrapper.appendChild(shell);
  }

  function renderSettingsLicensePanel(status) {
    if (!settingsProRoot) return;
    settingsProRoot.replaceChildren();

    const card = el('div', 'pro-settings-card');
    const msgBox = el('div', 'pro-message hidden');

    if (status.active) {
      card.appendChild(
        el(
          'div',
          'pro-settings-status',
          `Status: Pro Active (${status.maskedKey})${status.offlineGrace ? ` — ${formatGraceDays(status.graceRemainingMs)}` : ''}`
        )
      );
      const row = el('div', 'pro-settings-actions');
      const btnCheck = el('button', 'pro-btn pro-btn-secondary pro-btn-sm', 'Re-validate');
      btnCheck.type = 'button';
      btnCheck.addEventListener('click', () => handleRevalidate(msgBox));

      const btnDeact = el('button', 'pro-btn pro-btn-danger pro-btn-sm', 'Deactivate');
      btnDeact.type = 'button';
      btnDeact.addEventListener('click', () => handleDeactivate(msgBox));

      row.append(btnCheck, btnDeact);
      card.append(row, msgBox);
    } else {
      card.appendChild(el('div', 'pro-settings-status', 'Status: Free Plan'));
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'pro-license-input';
      input.placeholder = 'Enter Polar license key...';
      input.autocomplete = 'off';
      input.spellcheck = false;

      const row = el('div', 'pro-settings-actions');
      const btnAct = el('button', 'pro-btn pro-btn-primary pro-btn-sm', 'Activate');
      btnAct.type = 'button';
      btnAct.addEventListener('click', () => handleActivate(input.value, msgBox));

      const btnUp = el('button', 'pro-btn pro-btn-upgrade pro-btn-sm', 'Upgrade');
      btnUp.type = 'button';
      btnUp.addEventListener('click', () => openExternalCheckout(status.checkoutUrl));

      row.append(btnAct, btnUp);
      card.append(input, row, msgBox);
    }

    settingsProRoot.appendChild(card);
  }

  // Initial load + non-blocking background validation if a license is stored
  refreshBadgeAndViews().then(async () => {
    const status = await getProStatus();
    if (status.license && status.license.key) {
      await validateLicense();
      await refreshBadgeAndViews();
    }
  });
}
