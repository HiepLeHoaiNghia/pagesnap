/**
 * Mathematical WCAG 2.1 sRGB Relative Luminance & Contrast Audit utilities.
 * Zero external dependencies. Reuses the exact WCAG 2.1 sRGB linearization and
 * contrast ratio formulas (AA >= 4.5:1, AAA >= 7:1).
 */

/**
 * Strips potentially dangerous HTML/script payloads and control characters from
 * untrusted page strings before storing or exporting them.
 * @param {unknown} raw
 * @param {number} [maxLen]
 * @returns {string}
 */
export function sanitizeAuditString(raw, maxLen = 160) {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);
  // Remove script/style blocks completely including inner payload
  text = text.replace(/<\s*(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  // Remove any remaining HTML tags
  text = text.replace(/<[^>]*>/g, '');
  // Neutralize javascript: / vbscript: / data:text/html URIs
  text = text.replace(/(?:javascript|vbscript)\s*:/gi, '');
  // Strip ASCII control characters and collapse whitespace
  text = text.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (maxLen > 0 && text.length > maxLen) {
    return `${text.slice(0, maxLen - 1)}…`;
  }
  return text;
}

/**
 * Parses a 3-digit or 6-digit hex color string into [r, g, b].
 * @param {string} raw
 * @returns {[number, number, number] | null}
 */
export function parseHexColor(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(cleaned);
  if (!match) return null;
  const hex = match[1];
  if (hex.length === 3) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16)
    ];
  }
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16)
  ];
}

function clampByte(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function clampAlpha(a) {
  if (!Number.isFinite(a)) return 1;
  return Math.max(0, Math.min(1, a));
}

/**
 * Parses hex (#RGB, #RRGGBB, #RRGGBBAA), rgb(), rgba(), or transparent into
 * { r, g, b, a }.
 * @param {string} raw
 * @returns {{ r: number, g: number, b: number, a: number } | null}
 */
export function parseCssColor(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  // #RGB or #RRGGBB
  const directRgb = parseHexColor(cleaned);
  if (directRgb) {
    return { r: directRgb[0], g: directRgb[1], b: directRgb[2], a: 1 };
  }

  // #RGBA or #RRGGBBAA
  const hexAlpha4 = /^#([0-9a-f]{4})$/.exec(cleaned);
  if (hexAlpha4) {
    const h = hexAlpha4[1];
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
      a: parseInt(h[3] + h[3], 16) / 255
    };
  }
  const hexAlpha8 = /^#([0-9a-f]{8})$/.exec(cleaned);
  if (hexAlpha8) {
    const h = hexAlpha8[1];
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: parseInt(h.slice(6, 8), 16) / 255
    };
  }

  // Legacy comma syntax: rgb(r, g, b) / rgba(r, g, b, a)
  const commaMatch = /^rgba?\(\s*([0-9.]+%?)\s*,\s*([0-9.]+%?)\s*,\s*([0-9.]+%?)(?:\s*,\s*([0-9.]+%?))?\s*\)$/.exec(
    cleaned
  );
  if (commaMatch) {
    const parseCh = (tok) =>
      tok.endsWith('%') ? clampByte((parseFloat(tok) / 100) * 255) : clampByte(parseFloat(tok));
    const parseA = (tok) =>
      tok === undefined
        ? 1
        : tok.endsWith('%')
          ? clampAlpha(parseFloat(tok) / 100)
          : clampAlpha(parseFloat(tok));
    return {
      r: parseCh(commaMatch[1]),
      g: parseCh(commaMatch[2]),
      b: parseCh(commaMatch[3]),
      a: parseA(commaMatch[4])
    };
  }

  // Modern CSS Color 4 syntax: rgb(r g b / a)
  const spaceMatch = /^rgba?\(\s*([0-9.]+%?)\s+([0-9.]+%?)\s+([0-9.]+%?)(?:\s*\/\s*([0-9.]+%?))?\s*\)$/.exec(
    cleaned
  );
  if (spaceMatch) {
    const parseCh = (tok) =>
      tok.endsWith('%') ? clampByte((parseFloat(tok) / 100) * 255) : clampByte(parseFloat(tok));
    const parseA = (tok) =>
      tok === undefined
        ? 1
        : tok.endsWith('%')
          ? clampAlpha(parseFloat(tok) / 100)
          : clampAlpha(parseFloat(tok));
    return {
      r: parseCh(spaceMatch[1]),
      g: parseCh(spaceMatch[2]),
      b: parseCh(spaceMatch[3]),
      a: parseA(spaceMatch[4])
    };
  }

  return null;
}

/**
 * Composites a foreground RGBA color over an opaque RGB background.
 * @param {{ r: number, g: number, b: number, a: number }} fg
 * @param {{ r: number, g: number, b: number }} bg
 * @returns {[number, number, number]}
 */
export function compositeOver(fg, bg) {
  const a = clampAlpha(fg.a);
  return [
    clampByte(fg.r * a + bg.r * (1 - a)),
    clampByte(fg.g * a + bg.g * (1 - a)),
    clampByte(fg.b * a + bg.b * (1 - a))
  ];
}

/**
 * Converts [r, g, b] to uppercase #RRGGBB.
 * @param {[number, number, number]} rgb
 * @returns {string}
 */
export function rgbToHex([r, g, b]) {
  const hex = (v) => clampByte(v).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

/**
 * Exact WCAG 2.1 sRGB channel linearization.
 * @param {number} c255
 * @returns {number}
 */
export function channelToLinear(c255) {
  const s = c255 / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/**
 * Exact WCAG 2.1 relative luminance for an sRGB triple [r, g, b].
 * @param {[number, number, number]} rgb
 * @returns {number}
 */
export function relativeLuminance([r, g, b]) {
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

/**
 * Exact WCAG 2.1 contrast ratio between two colors (hex or rgb/rgba).
 * If foreground has alpha < 1, it is composited over the background color.
 * @param {string} fgColor
 * @param {string} bgColor
 * @returns {number | null}
 */
export function contrastRatio(fgColor, bgColor) {
  const parsedFg = parseCssColor(fgColor);
  const parsedBg = parseCssColor(bgColor);
  if (!parsedFg || !parsedBg) return null;

  const effectiveBgRgb =
    parsedBg.a < 1
      ? compositeOver(parsedBg, { r: 255, g: 255, b: 255 })
      : [parsedBg.r, parsedBg.g, parsedBg.b];

  const effectiveFgRgb =
    parsedFg.a < 1
      ? compositeOver(parsedFg, {
          r: effectiveBgRgb[0],
          g: effectiveBgRgb[1],
          b: effectiveBgRgb[2]
        })
      : [parsedFg.r, parsedFg.g, parsedFg.b];

  const lA = relativeLuminance(effectiveFgRgb);
  const lB = relativeLuminance(effectiveBgRgb);
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Classifies a WCAG 2.1 contrast ratio into AAA (>= 7), AA (>= 4.5), or FAIL.
 * @param {number} ratio
 * @returns {'AAA' | 'AA' | 'FAIL'}
 */
export function classifyWcagLevel(ratio) {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return 'FAIL';
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  return 'FAIL';
}

/**
 * Evaluates a single foreground/background color pair and returns normalized
 * hex colors, ratio, and WCAG compliance flags.
 * @param {string} fgColor
 * @param {string} bgColor
 * @param {{ selector?: string, sampleText?: string, fontSizePx?: number, fontWeight?: number }} [meta]
 */
export function evaluateContrastPair(fgColor, bgColor, meta = {}) {
  const parsedFg = parseCssColor(fgColor);
  const parsedBg = parseCssColor(bgColor);
  if (!parsedFg || !parsedBg) return null;

  const bgRgb =
    parsedBg.a < 1
      ? compositeOver(parsedBg, { r: 255, g: 255, b: 255 })
      : [parsedBg.r, parsedBg.g, parsedBg.b];
  const fgRgb =
    parsedFg.a < 1
      ? compositeOver(parsedFg, { r: bgRgb[0], g: bgRgb[1], b: bgRgb[2] })
      : [parsedFg.r, parsedFg.g, parsedFg.b];

  const fgHex = rgbToHex(fgRgb);
  const bgHex = rgbToHex(bgRgb);
  const ratio = contrastRatio(fgHex, bgHex);
  if (ratio === null) return null;

  const level = classifyWcagLevel(ratio);
  const fontSizePx = Number.isFinite(meta.fontSizePx) ? meta.fontSizePx : null;
  const fontWeight = Number.isFinite(meta.fontWeight) ? meta.fontWeight : null;
  const isLargeText =
    fontSizePx !== null &&
    (fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight !== null && fontWeight >= 700));

  return {
    selector: sanitizeAuditString(meta.selector || 'element', 80),
    sampleText: sanitizeAuditString(meta.sampleText || '', 60),
    fg: fgHex,
    bg: bgHex,
    ratio,
    level,
    passesAA: ratio >= 4.5,
    passesAAA: ratio >= 7,
    passesAALarge: ratio >= 3,
    isLargeText,
    fontSizePx,
    fontWeight
  };
}

/**
 * Normalizes and audits a raw design-audit payload extracted from a page or
 * test fixture. Safe on empty, partial, or malformed payloads.
 * @param {Record<string, any>} rawPayload
 */
export function auditDesignPayload(rawPayload) {
  const payload = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};

  const title = sanitizeAuditString(payload.title || 'Untitled Page', 120);
  const rawUrl = typeof payload.url === 'string' ? payload.url.trim() : '';
  const safeUrl = /^https?:\/\//i.test(rawUrl) ? sanitizeAuditString(rawUrl, 300) : '';

  // 1. Custom properties
  const customProperties = [];
  const seenProps = new Set();
  for (const prop of Array.isArray(payload.customProperties) ? payload.customProperties : []) {
    if (!prop || typeof prop.name !== 'string') continue;
    const name = prop.name.trim();
    if (!/^--[a-zA-Z0-9_-]+$/.test(name) || seenProps.has(name)) continue;
    seenProps.add(name);
    const value = sanitizeAuditString(prop.value, 140);
    if (!value) continue;
    const parsedColor = parseCssColor(value);
    customProperties.push({
      name,
      value,
      hex: parsedColor && parsedColor.a > 0 ? rgbToHex([parsedColor.r, parsedColor.g, parsedColor.b]) : null
    });
  }

  // 2. Palette colors
  const paletteMap = new Map();
  for (const entry of Array.isArray(payload.palette) ? payload.palette : []) {
    const rawColor = typeof entry === 'string' ? entry : entry && entry.color;
    const count = typeof entry === 'object' && entry && Number.isFinite(entry.count) ? entry.count : 1;
    const parsed = parseCssColor(rawColor);
    if (!parsed || parsed.a <= 0.01) continue;
    const hex = rgbToHex([parsed.r, parsed.g, parsed.b]);
    paletteMap.set(hex, (paletteMap.get(hex) || 0) + Math.max(1, Math.round(count)));
  }
  const palette = [...paletteMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map(([hex, count]) => ({ hex, count }));

  // 3. Fonts
  const fontMap = new Map();
  for (const f of Array.isArray(payload.fonts) ? payload.fonts : []) {
    const rawFamily = typeof f === 'string' ? f : f && f.family;
    const cleanFamily = sanitizeAuditString(rawFamily, 100);
    if (!cleanFamily) continue;
    const count = typeof f === 'object' && f && Number.isFinite(f.count) ? f.count : 1;
    fontMap.set(cleanFamily, (fontMap.get(cleanFamily) || 0) + Math.max(1, Math.round(count)));
  }
  const fonts = [...fontMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([family, count]) => ({ family, count }));

  // 4. Typography scale samples
  const typeScale = [];
  const seenScale = new Set();
  for (const item of Array.isArray(payload.typeScale) ? payload.typeScale : []) {
    if (!item || typeof item !== 'object') continue;
    const tag = sanitizeAuditString(item.tag || 'text', 20).toLowerCase();
    const fontSize = sanitizeAuditString(item.fontSize || '', 24);
    const fontWeight = sanitizeAuditString(item.fontWeight || '', 16);
    const lineHeight = sanitizeAuditString(item.lineHeight || '', 24);
    const fontFamily = sanitizeAuditString(item.fontFamily || '', 80);
    if (!fontSize) continue;
    const key = `${tag}|${fontSize}|${fontWeight}`;
    if (seenScale.has(key)) continue;
    seenScale.add(key);
    typeScale.push({ tag, fontFamily, fontSize, fontWeight, lineHeight });
  }

  // 5. Contrast pairs
  const contrastChecks = [];
  const seenPairs = new Set();
  for (const pair of Array.isArray(payload.contrastPairs) ? payload.contrastPairs : []) {
    if (!pair || typeof pair !== 'object') continue;
    const evaluated = evaluateContrastPair(pair.fg, pair.bg, {
      selector: pair.selector,
      sampleText: pair.sampleText,
      fontSizePx: pair.fontSizePx,
      fontWeight: pair.fontWeight
    });
    if (!evaluated) continue;
    const dedupeKey = `${evaluated.fg}|${evaluated.bg}|${evaluated.selector}`;
    if (seenPairs.has(dedupeKey)) continue;
    seenPairs.add(dedupeKey);
    contrastChecks.push(evaluated);
  }

  // Sort failing checks first, then ascending by ratio
  contrastChecks.sort((a, b) => {
    if (a.passesAA !== b.passesAA) return a.passesAA ? 1 : -1;
    return a.ratio - b.ratio;
  });

  const totalChecked = contrastChecks.length;
  const aaaCount = contrastChecks.filter((c) => c.level === 'AAA').length;
  const aaCount = contrastChecks.filter((c) => c.level === 'AA').length;
  const failCount = contrastChecks.filter((c) => c.level === 'FAIL').length;
  const passCount = aaaCount + aaCount;
  const passRate = totalChecked > 0 ? Math.round((passCount / totalChecked) * 100) : 100;

  return {
    title,
    url: safeUrl,
    capturedAt: payload.capturedAt || new Date().toISOString(),
    customProperties,
    palette,
    fonts,
    typeScale,
    contrastChecks,
    summary: {
      tokenCount: customProperties.length,
      paletteCount: palette.length,
      fontCount: fonts.length,
      totalChecked,
      passCount,
      aaaCount,
      aaCount,
      failCount,
      passRate
    }
  };
}
