/**
 * PageSnap Pro — Live DOM Design Token & Visible Text/Background Pair Extractor.
 * Runs in ISOLATED world inside CONTENT_BUNDLE (IIFE, safe on re-injection).
 * Returns raw extracted data that popup/shared `auditDesignPayload()` audits
 * with exact WCAG 2.1 sRGB contrast mathematics.
 */
(function () {
  var SKIP_TAGS = {
    SCRIPT: true,
    STYLE: true,
    NOSCRIPT: true,
    TEMPLATE: true,
    SVG: true,
    HEAD: true,
    META: true,
    LINK: true,
    TITLE: true,
    BR: true,
    HR: true
  };

  function isExtensionElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var cur = el;
    while (cur && cur.nodeType === 1) {
      var id = typeof cur.id === 'string' ? cur.id : '';
      if (id.indexOf('pagesnap-') === 0 || id.indexOf('web2md-') === 0) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function parseRgbaSimple(raw) {
    if (typeof raw !== 'string') return null;
    var s = raw.trim().toLowerCase();
    if (!s || s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    var m = /^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+))?\s*\)$/.exec(s);
    if (!m) return null;
    return {
      r: Math.max(0, Math.min(255, Math.round(parseFloat(m[1])))),
      g: Math.max(0, Math.min(255, Math.round(parseFloat(m[2])))),
      b: Math.max(0, Math.min(255, Math.round(parseFloat(m[3])))),
      a: m[4] === undefined ? 1 : Math.max(0, Math.min(1, parseFloat(m[4])))
    };
  }

  function compositeRgba(fg, bg) {
    var a = fg.a;
    return {
      r: Math.round(fg.r * a + bg.r * (1 - a)),
      g: Math.round(fg.g * a + bg.g * (1 - a)),
      b: Math.round(fg.b * a + bg.b * (1 - a)),
      a: 1
    };
  }

  function formatRgb(c) {
    return 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')';
  }

  function resolveEffectiveBackground(el) {
    var layers = [];
    var cur = el;
    var depth = 0;
    while (cur && cur.nodeType === 1 && depth < 30) {
      depth += 1;
      try {
        var style = window.getComputedStyle(cur);
        if (style && style.backgroundColor) {
          var parsed = parseRgbaSimple(style.backgroundColor);
          if (parsed && parsed.a > 0.01) {
            layers.push(parsed);
            if (parsed.a >= 0.99) break;
          }
        }
      } catch (e) {
        // Ignore elements whose computed style cannot be read
      }
      cur = cur.parentElement;
    }

    var base = { r: 255, g: 255, b: 255, a: 1 };
    for (var i = layers.length - 1; i >= 0; i -= 1) {
      base = compositeRgba(layers[i], base);
    }
    return formatRgb(base);
  }

  function buildShortSelector(el) {
    if (!el || !el.tagName) return 'element';
    var tag = el.tagName.toLowerCase();
    var id = typeof el.id === 'string' && el.id.trim() ? '#' + el.id.trim().slice(0, 32) : '';
    if (id) return tag + id;
    var cls = '';
    if (typeof el.className === 'string' && el.className.trim()) {
      var parts = el.className.trim().split(/\s+/).slice(0, 2);
      if (parts.length > 0) cls = '.' + parts.join('.');
    }
    return (tag + cls).slice(0, 64);
  }

  function getDirectTextSnippet(el) {
    if (!el || !el.childNodes) return '';
    var chunks = [];
    for (var i = 0; i < el.childNodes.length; i += 1) {
      var node = el.childNodes[i];
      if (node && node.nodeType === 3 && node.textContent) {
        var t = node.textContent.replace(/\s+/g, ' ').trim();
        if (t) chunks.push(t);
      }
    }
    return chunks.join(' ').slice(0, 60);
  }

  function extractCustomProperties() {
    var seen = Object.create(null);
    var props = [];
    var rootEl = document && document.documentElement;
    if (!rootEl) return props;

    var rootStyle = null;
    try {
      rootStyle = window.getComputedStyle(rootEl);
    } catch (e) {
      rootStyle = null;
    }

    // 1. Scan accessible stylesheets for :root / html custom property declarations
    var sheets = (document && document.styleSheets) || [];
    for (var s = 0; s < sheets.length && props.length < 80; s += 1) {
      var rules = null;
      try {
        rules = sheets[s].cssRules;
      } catch (e) {
        // Cross-origin stylesheet cannot be inspected via CSSOM
        continue;
      }
      if (!rules) continue;
      for (var r = 0; r < rules.length && props.length < 80; r += 1) {
        var rule = rules[r];
        if (!rule || !rule.style || !rule.selectorText) continue;
        if (!/(^|,|\s)(:root|html|:host)(\s|,|$)/i.test(rule.selectorText)) continue;
        for (var p = 0; p < rule.style.length && props.length < 80; p += 1) {
          var name = rule.style[p];
          if (typeof name !== 'string' || name.indexOf('--') !== 0 || seen[name]) continue;
          var resolved = rootStyle ? rootStyle.getPropertyValue(name) : '';
          var rawVal = rule.style.getPropertyValue(name);
          var val = (resolved || rawVal || '').trim();
          if (!val) continue;
          seen[name] = true;
          props.push({ name: name, value: val });
        }
      }
    }

    // 2. Fallback: inline style custom properties on :root
    if (rootEl.style && rootEl.style.length) {
      for (var k = 0; k < rootEl.style.length && props.length < 80; k += 1) {
        var inlineName = rootEl.style[k];
        if (typeof inlineName !== 'string' || inlineName.indexOf('--') !== 0 || seen[inlineName]) continue;
        var inlineVal = rootEl.style.getPropertyValue(inlineName).trim();
        if (!inlineVal) continue;
        seen[inlineName] = true;
        props.push({ name: inlineName, value: inlineVal });
      }
    }

    return props;
  }

  function extractDesignAudit() {
    var paletteCounts = Object.create(null);
    var fontCounts = Object.create(null);
    var typeScale = [];
    var seenTypeKeys = Object.create(null);
    var contrastPairs = [];
    var seenPairKeys = Object.create(null);

    var body = document && document.body;
    var elements = [];
    if (body && typeof body.querySelectorAll === 'function') {
      try {
        elements = body.querySelectorAll('*');
      } catch (e) {
        elements = [];
      }
    }

    var maxElements = Math.min(elements.length, 400);
    for (var i = 0; i < maxElements; i += 1) {
      var el = elements[i];
      if (!el || el.nodeType !== 1) continue;
      if (SKIP_TAGS[el.tagName]) continue;
      if (isExtensionElement(el)) continue;

      var style;
      try {
        style = window.getComputedStyle(el);
      } catch (e) {
        continue;
      }
      if (!style) continue;
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (parseFloat(style.opacity) === 0) continue;

      if (typeof el.getBoundingClientRect === 'function') {
        var rect = el.getBoundingClientRect();
        if (rect && rect.width <= 0 && rect.height <= 0) continue;
      }

      // Tally colors
      var colorCandidates = [style.color, style.backgroundColor, style.borderTopColor];
      for (var c = 0; c < colorCandidates.length; c += 1) {
        var parsedCol = parseRgbaSimple(colorCandidates[c]);
        if (parsedCol && parsedCol.a > 0.05) {
          var keyCol = formatRgb(parsedCol);
          paletteCounts[keyCol] = (paletteCounts[keyCol] || 0) + 1;
        }
      }

      // Tally font families
      if (style.fontFamily) {
        var fam = style.fontFamily.trim();
        if (fam) {
          fontCounts[fam] = (fontCounts[fam] || 0) + 1;
        }
      }

      // Collect direct text contrast pairs and type scale samples
      var text = getDirectTextSnippet(el);
      if (!text) continue;

      var tagLower = (el.tagName || 'text').toLowerCase();
      if (/^(h1|h2|h3|h4|h5|h6|p|a|button|label|li|span)$/.test(tagLower) && typeScale.length < 16) {
        var tKey = tagLower + '|' + style.fontSize + '|' + style.fontWeight;
        if (!seenTypeKeys[tKey]) {
          seenTypeKeys[tKey] = true;
          typeScale.push({
            tag: tagLower,
            fontFamily: style.fontFamily || '',
            fontSize: style.fontSize || '',
            fontWeight: style.fontWeight || '',
            lineHeight: style.lineHeight || ''
          });
        }
      }

      if (contrastPairs.length < 60 && style.color) {
        var fg = style.color;
        var bg = resolveEffectiveBackground(el);
        var selector = buildShortSelector(el);
        var pKey = fg + '|' + bg + '|' + selector;
        if (!seenPairKeys[pKey]) {
          seenPairKeys[pKey] = true;
          contrastPairs.push({
            selector: selector,
            sampleText: text,
            fg: fg,
            bg: bg,
            fontSizePx: parseFloat(style.fontSize) || null,
            fontWeight: parseInt(style.fontWeight, 10) || null
          });
        }
      }
    }

    var palette = Object.keys(paletteCounts).map(function (col) {
      return { color: col, count: paletteCounts[col] };
    });
    var fonts = Object.keys(fontCounts).map(function (fam) {
      return { family: fam, count: fontCounts[fam] };
    });

    return {
      title: (document && document.title) || 'Untitled Page',
      url: (window && window.location && window.location.href) || '',
      capturedAt: new Date().toISOString(),
      customProperties: extractCustomProperties(),
      palette: palette,
      fonts: fonts,
      typeScale: typeScale,
      contrastPairs: contrastPairs
    };
  }

  PageSnap.extractDesignAudit = extractDesignAudit;

  PageSnap.registerHandlers({
    extractDesignAudit: function (request, sender, sendResponse) {
      try {
        var data = PageSnap.extractDesignAudit();
        sendResponse({ success: true, data: data });
      } catch (err) {
        sendResponse({ success: false, error: err && err.message ? err.message : 'Design audit failed' });
      }
      return true;
    }
  });
})();
