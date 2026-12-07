/**
 * PageSnap Pro — Multi-Page Snapshot Queue & Bundle Exporter.
 * Persists captured pages locally (chrome.storage.local with injectable adapter
 * for unit tests) and exports them as one structured Markdown or JSON bundle.
 */

import { createChromeStorageAdapter } from './polar-license-client.js';
import { sanitizeAuditString } from './wcag-contrast.js';

export const SNAPSHOT_QUEUE_STORAGE_KEY = 'pagesnap_pro_snapshot_queue_v1';
export const MAX_QUEUED_SNAPSHOTS = 50;

function sanitizeUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  return sanitizeAuditString(trimmed, 500);
}

function makeSnapshotId(nowMs) {
  return `snap_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Creates a bounded, locally persisted Multi-Page Snapshot Queue.
 * @param {{
 *   storage?: { get(k: string): Promise<any>, set(k: string, v: any): Promise<void>, remove(k: string): Promise<void> },
 *   storageKey?: string,
 *   maxItems?: number,
 *   now?: () => number
 * }} [options]
 */
export function createSnapshotQueue(options = {}) {
  const storage = options.storage || createChromeStorageAdapter();
  const storageKey = options.storageKey || SNAPSHOT_QUEUE_STORAGE_KEY;
  const maxItems =
    typeof options.maxItems === 'number' && options.maxItems > 0
      ? options.maxItems
      : MAX_QUEUED_SNAPSHOTS;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();

  async function listSnapshots() {
    const raw = await storage.get(storageKey);
    if (!Array.isArray(raw)) return [];
    return raw.filter((item) => item && typeof item === 'object' && typeof item.id === 'string');
  }

  /**
   * Adds or updates (when URL matches an existing queued entry) a page snapshot.
   * @param {{ title?: string, url?: string, markdown?: string, mode?: string, designAudit?: unknown }} entry
   */
  async function addSnapshot(entry) {
    const input = entry && typeof entry === 'object' ? entry : {};
    const markdown = typeof input.markdown === 'string' ? input.markdown : '';
    const title = sanitizeAuditString(input.title || 'Untitled Page', 120) || 'Untitled Page';
    const url = sanitizeUrl(input.url);
    const mode = sanitizeAuditString(input.mode || 'markdown', 32) || 'markdown';
    const nowMs = now();

    const items = await listSnapshots();
    const record = {
      id: makeSnapshotId(nowMs),
      title,
      url,
      mode,
      capturedAt: new Date(nowMs).toISOString(),
      markdown,
      charCount: markdown.length,
      tokenCount: Math.ceil(markdown.length / 4),
      designAudit: input.designAudit || null
    };

    // Replace existing snapshot for the same non-empty URL to keep the queue clean
    const existingIdx = url ? items.findIndex((item) => item.url === url) : -1;
    let updated;
    if (existingIdx >= 0) {
      updated = [...items];
      updated[existingIdx] = { ...record, id: items[existingIdx].id };
    } else {
      updated = [...items, record];
    }

    if (updated.length > maxItems) {
      updated = updated.slice(updated.length - maxItems);
    }

    await storage.set(storageKey, updated);
    return { item: existingIdx >= 0 ? updated[existingIdx] : record, items: updated };
  }

  async function removeSnapshot(id) {
    const items = await listSnapshots();
    const updated = items.filter((item) => item.id !== id);
    await storage.set(storageKey, updated);
    return updated;
  }

  async function clearSnapshots() {
    await storage.remove(storageKey);
    return [];
  }

  return {
    listSnapshots,
    addSnapshot,
    removeSnapshot,
    clearSnapshots
  };
}

/**
 * Exports queued snapshots as one structured Markdown bundle with Table of Contents.
 * @param {Array<Record<string, any>>} snapshots
 * @returns {string}
 */
export function exportQueueAsMarkdown(snapshots) {
  const list = Array.isArray(snapshots) ? snapshots : [];
  const exportedAt = new Date().toISOString();
  const lines = [
    '# PageSnap Pro — Multi-Page Snapshot Bundle',
    '',
    `- **Exported At:** ${exportedAt}`,
    `- **Pages Included:** ${list.length}`,
    ''
  ];

  if (list.length === 0) {
    lines.push('_Snapshot queue is empty._');
    return `${lines.join('\n')}\n`;
  }

  lines.push('## Table of Contents', '');
  list.forEach((item, index) => {
    const title = sanitizeAuditString(item && item.title, 120) || `Page ${index + 1}`;
    const url = sanitizeUrl(item && item.url);
    lines.push(`${index + 1}. **${title}**${url ? ` — ${url}` : ''}`);
  });
  lines.push('');

  list.forEach((item, index) => {
    const title = sanitizeAuditString(item && item.title, 120) || `Page ${index + 1}`;
    const url = sanitizeUrl(item && item.url) || 'N/A';
    const capturedAt = sanitizeAuditString(item && item.capturedAt, 40) || exportedAt;
    const body = typeof (item && item.markdown) === 'string' ? item.markdown.trim() : '';

    lines.push(
      '---',
      '',
      `## ${index + 1}. ${title}`,
      '',
      `- **URL:** ${url}`,
      `- **Captured At:** ${capturedAt}`,
      `- **Stats:** ${body.length} chars (~${Math.ceil(body.length / 4)} tokens)`,
      '',
      body || '_No content captured._',
      ''
    );
  });

  return `${lines.join('\n').trimEnd()}\n`;
}

/**
 * Exports queued snapshots as a structured JSON bundle string.
 * @param {Array<Record<string, any>>} snapshots
 * @returns {string}
 */
export function exportQueueAsJson(snapshots) {
  const list = Array.isArray(snapshots) ? snapshots : [];
  const payload = {
    format: 'pagesnap-bundle/v1',
    exportedAt: new Date().toISOString(),
    count: list.length,
    pages: list.map((item, index) => ({
      index: index + 1,
      id: sanitizeAuditString(item && item.id, 64),
      title: sanitizeAuditString(item && item.title, 120) || `Page ${index + 1}`,
      url: sanitizeUrl(item && item.url),
      mode: sanitizeAuditString(item && item.mode, 32) || 'markdown',
      capturedAt: sanitizeAuditString(item && item.capturedAt, 40),
      charCount: typeof (item && item.markdown) === 'string' ? item.markdown.length : 0,
      tokenCount:
        typeof (item && item.markdown) === 'string' ? Math.ceil(item.markdown.length / 4) : 0,
      markdown: typeof (item && item.markdown) === 'string' ? item.markdown : '',
      designAudit: item && item.designAudit ? item.designAudit : null
    }))
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

const defaultQueue = createSnapshotQueue();

export const listSnapshots = defaultQueue.listSnapshots;
export const addSnapshot = defaultQueue.addSnapshot;
export const removeSnapshot = defaultQueue.removeSnapshot;
export const clearSnapshots = defaultQueue.clearSnapshots;
