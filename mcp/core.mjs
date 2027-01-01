/**
 * FreeKitHub MCP Core — zero-dependency ESM module shared by:
 *   - Local stdio MCP (agent/freekithub-mcp/server.mjs)
 *   - Cloudflare Pages Function (functions/mcp.js)
 *   - Cloudflare Edge Worker (workers/seo-edge/worker.js -> https://freekithub.com/mcp)
 */
import {
  SUPPORTED_LANGS,
  SITE_BASE_URL,
  TOOL_CATALOG,
  GUIDE_CATALOG,
} from './catalog.generated.mjs';

export const SERVER_INFO = {
  name: 'freekithub-mcp',
  version: '1.0.0',
};

const SUPPORTED_PROTOCOL_VERSIONS = new Set(['2025-03-26', '2024-11-05']);
const LANG_SET = new Set(SUPPORTED_LANGS);

const LEGACY_TASK_ALIASES = {
  compress_image: 'image/compressor',
  compress_pdf: 'pdf/pdf-compressor',
  merge_pdf: 'pdf/pdf-merger',
  split_pdf: 'pdf/pdf-splitter',
  heic_to_jpg: 'image/heic-to-jpg',
  pdf_to_word: 'pdf/pdf-to-word',
  pdf_to_image: 'pdf/pdf-to-image',
  convert_image: 'image/converter',
  resize_image: 'image/resizer',
  unlock_pdf: 'pdf/pdf-decrypt',
  format_json: 'text/json-formatter',
  batch_translate: 'text/batch-translator',
  translate_json: 'text/batch-translator',
  translate_srt: 'text/batch-translator',
  qr_code: 'dev-tools/qr-generator',
  json_to_csv: 'data/json-converter',
};

function normalizeLang(lang) {
  if (typeof lang === 'string') {
    const clean = lang.trim().toLowerCase().split(/[-_]/)[0];
    if (LANG_SET.has(clean)) return clean;
  }
  return 'en';
}

function ok(text) {
  return { content: [{ type: 'text', text: String(text) }] };
}

function fail(message) {
  return { content: [{ type: 'text', text: String(message) }], isError: true };
}

function requireString(args, field) {
  if (!args || typeof args[field] !== 'string') {
    return { error: `Missing or invalid required string parameter: "${field}"` };
  }
  return { value: args[field] };
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const cleaned = b64.replace(/[\r\n\s]+/g, '');
  if (cleaned.length === 0) {
    throw new Error('Base64 input is empty');
  }
  if (cleaned.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('Invalid Base64 characters or padding');
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function base64UrlToUtf8(b64url) {
  let s = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4 !== 0) s += '=';
  return base64ToUtf8(s);
}

async function sha256Hex(str) {
  const data = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function scoreTool(tool, tokens) {
  const hay = `${tool.path} ${tool.slug} ${tool.category} ${tool.title} ${tool.description} ${tool.guideSlug || ''}`.toLowerCase();
  let score = 0;
  for (const tok of tokens) {
    if (tool.path.toLowerCase() === tok || tool.slug.toLowerCase() === tok) score += 10;
    else if (tool.title.toLowerCase().includes(tok)) score += 5;
    else if (hay.includes(tok)) score += 2;
  }
  return score;
}

function searchCatalog(query, lang, category, limit = 5) {
  const safeLang = normalizeLang(lang);
  let pool = TOOL_CATALOG;
  if (category && typeof category === 'string') {
    const cat = category.trim().toLowerCase();
    pool = pool.filter((t) => t.category === cat);
  }
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const aliasPath = LEGACY_TASK_ALIASES[q.replace(/[\s-]+/g, '_')];
  if (aliasPath) {
    const exact = TOOL_CATALOG.find((t) => t.path === aliasPath);
    if (exact) {
      return [exact].map((t) => formatToolEntry(t, safeLang));
    }
  }
  if (!q) {
    return pool.slice(0, Math.min(limit, 20)).map((t) => formatToolEntry(t, safeLang));
  }
  const tokens = q.split(/[\s,/_-]+/).filter(Boolean);
  const ranked = pool
    .map((t) => ({ t, s: scoreTool(t, tokens) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, Math.min(Math.max(1, limit), 20));
  return ranked.map((x) => formatToolEntry(x.t, safeLang));
}

function formatToolEntry(tool, lang) {
  const url = `${SITE_BASE_URL}/${lang}/${tool.path}/`;
  const guideUrl = tool.guideSlug ? `${SITE_BASE_URL}/${lang}/guides/${tool.guideSlug}/` : null;
  const note =
    tool.privacy === 'file-local'
      ? 'Runs locally in the browser. Open this URL in the browser; never upload the user\'s file.'
      : tool.privacy === 'network' || tool.privacy === 'api'
        ? 'Sends user-initiated lookup/API requests from the browser.'
        : 'Runs locally in the browser with no file upload.';
  return {
    title: tool.title,
    path: tool.path,
    category: tool.category,
    privacy: tool.privacy,
    url,
    guideUrl,
    note,
  };
}

// --- CSV helpers (RFC 4180) ---
function csvEscape(v) {
  const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (inQuotes) throw new Error('Unterminated quoted CSV field');
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// --- Color conversion helpers ---
function parseColor(input) {
  const s = input.trim();
  const hexM = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexM) {
    let h = hexM[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const rgbM = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (rgbM) {
    const r = Number(rgbM[1]), g = Number(rgbM[2]), b = Number(rgbM[3]);
    if (r <= 255 && g <= 255 && b <= 255) return { r, g, b };
  }
  const hslM = s.match(/^hsla?\(\s*(\d{1,3})\s*,\s*(\d{1,3})%?\s*,\s*(\d{1,3})%?/i);
  if (hslM) {
    const h = (Number(hslM[1]) % 360) / 360;
    const sat = Math.min(100, Number(hslM[2])) / 100;
    const l = Math.min(100, Number(hslM[3])) / 100;
    const hue2rgb = (p, q, t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat;
    const p = 2 * l - q;
    return {
      r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      g: Math.round(hue2rgb(p, q, h) * 255),
      b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    };
  }
  throw new Error('Unsupported color format. Use HEX (#1d4ed8), RGB (rgb(29, 78, 216)), or HSL (hsl(224, 76%, 48%)).');
}

function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

// --- Translation Pipeline Helpers ---
function flattenJsonStrings(obj, prefix = '', out = []) {
  if (typeof obj === 'string') {
    out.push({ key: prefix, value: obj });
    return out;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => flattenJsonStrings(item, prefix ? `${prefix}[${idx}]` : `[${idx}]`, out));
    return out;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      flattenJsonStrings(v, next, out);
    }
  }
  return out;
}

function mergeJsonStrings(obj, map, prefix = '') {
  if (typeof obj === 'string') {
    return Object.prototype.hasOwnProperty.call(map, prefix) ? String(map[prefix]) : obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item, idx) => mergeJsonStrings(item, map, prefix ? `${prefix}[${idx}]` : `[${idx}]`));
  }
  if (obj && typeof obj === 'object') {
    const res = {};
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      res[k] = mergeJsonStrings(v, map, next);
    }
    return res;
  }
  return obj;
}

function parseSubtitles(raw) {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const isVtt = /^WEBVTT/i.test(normalized.trimStart());
  const body = isVtt ? normalized.replace(/^WEBVTT[^\n]*\n+/i, '') : normalized;
  const blocks = body.trim().split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    if (lines.length === 0) continue;
    let timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const [startRaw, endRaw] = lines[timeIdx].split('-->').map((s) => s.trim());
    const index = timeIdx > 0 ? lines[timeIdx - 1].trim() : String(cues.length + 1);
    const text = lines.slice(timeIdx + 1).join('\n');
    cues.push({ index, start: startRaw, end: endRaw, text });
  }
  return { format: isVtt ? 'vtt' : 'srt', cues };
}

function rebuildSubtitles(cues, format = 'srt') {
  const isVtt = String(format).toLowerCase() === 'vtt';
  const parts = cues.map((cue, i) => {
    const idx = cue.index ?? String(i + 1);
    const start = isVtt ? String(cue.start).replace(',', '.') : String(cue.start).replace('.', ',');
    const end = isVtt ? String(cue.end).replace(',', '.') : String(cue.end).replace('.', ',');
    const header = isVtt ? `${start} --> ${end}` : `${idx}\n${start} --> ${end}`;
    return `${header}\n${cue.text ?? ''}`;
  });
  return (isVtt ? 'WEBVTT\n\n' : '') + parts.join('\n\n') + '\n';
}

function extractTokens(str) {
  const patterns = [
    /\{\{[^{}]+\}\}/g,
    /\{[^{}]+\}/g,
    /%(?:\d+\$)?[sdifuxXo]/g,
    /\$\d+/g,
    /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?>/g,
    /https?:\/\/[^\s"')>]+/g,
  ];
  const counts = new Map();
  let masked = str;
  for (const re of patterns) {
    for (const m of masked.matchAll(re)) {
      const tok = m[0];
      counts.set(tok, (counts.get(tok) || 0) + 1);
    }
    // Mask double-braces so single-brace regex doesn't double-count them
    if (re.source === '\\{\\{[^{}]+\\}\\}') {
      masked = masked.replace(re, '');
    }
  }
  return counts;
}

function validatePlaceholdersPair(source, target) {
  const src = extractTokens(source);
  const tgt = extractTokens(target);
  const missing = [];
  const extra = [];
  for (const [tok, n] of src.entries()) {
    const got = tgt.get(tok) || 0;
    if (got < n) missing.push({ token: tok, expected: n, actual: got });
  }
  for (const [tok, n] of tgt.entries()) {
    const exp = src.get(tok) || 0;
    if (n > exp) extra.push({ token: tok, expected: exp, actual: n });
  }
  return { valid: missing.length === 0 && extra.length === 0, missing, extra };
}

export const MCP_TOOLS = [
  {
    name: 'search_tools',
    description: `Use this tool whenever the user asks to find a free privacy-first local browser tool (PDF/image compression, conversion, merging, batch translation, QR, color, dev utilities) in any of ${SUPPORTED_LANGS.length} languages. Searches all ${TOOL_CATALOG.length} FreeKitHub tools and ${GUIDE_CATALOG.length} guides.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword or natural-language task (e.g. "compress pdf", "batch translate srt", "qr code")' },
        lang: { type: 'string', description: `Locale code (${SUPPORTED_LANGS.join(', ')}). Defaults to en.` },
        category: { type: 'string', description: 'Optional category filter (image, pdf, text, dev-tools, data, color, math, datetime, random, screen, network)' },
        limit: { type: 'number', description: 'Max results (1-20, default 5)' },
      },
    },
  },
  {
    name: 'recommend_tool',
    description: `Use this tool whenever the user needs a localized browser URL for a file or privacy-sensitive task (PDF compression/merge/split, image compress/convert/HEIC, batch JSON/SRT translation) in any of ${SUPPORTED_LANGS.length} languages. Never upload user files.`,
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', description: 'Task key (e.g. compress_pdf, batch_translate) or natural-language description' },
        lang: { type: 'string', description: `Locale code (${SUPPORTED_LANGS.join(', ')}). Defaults to en.` },
      },
      required: ['task'],
    },
  },
  {
    name: 'json_format',
    description: 'Use this tool whenever the user asks to validate, pretty-print, format, or minify (indent=0) a JSON string.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        indent: { type: 'number', description: 'Spaces to indent (0 to minify, default 2)' },
      },
      required: ['text'],
    },
  },
  {
    name: 'base64_encode',
    description: 'Encode UTF-8 text to Base64.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'base64_decode',
    description: 'Strictly decode valid Base64 into UTF-8 text (rejects invalid Base64 with isError: true).',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'sha256',
    description: 'Compute the SHA-256 hex digest of UTF-8 text.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'url_encode',
    description: 'Percent-encode a URL component or string.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'url_decode',
    description: 'Decode a percent-encoded URL component.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'uuid_generate',
    description: 'Generate 1 to 50 RFC 4122 v4 UUIDs.',
    inputSchema: {
      type: 'object',
      properties: { count: { type: 'number', description: 'Number of UUIDs (1-50, default 1)' } },
    },
  },
  {
    name: 'timestamp_convert',
    description: 'Convert a Unix timestamp (seconds or milliseconds) or ISO-8601 date string into Unix s/ms and ISO UTC.',
    inputSchema: {
      type: 'object',
      properties: { value: { type: 'string', description: 'Unix seconds, Unix ms, ISO date, or "now"' } },
      required: ['value'],
    },
  },
  {
    name: 'jwt_decode',
    description: 'Use this tool whenever the user asks to decode or inspect a JWT token header and payload (without verifying the signature).',
    inputSchema: {
      type: 'object',
      properties: { token: { type: 'string' } },
      required: ['token'],
    },
  },
  {
    name: 'text_diff',
    description: 'Use this tool whenever the user asks to diff or compare two texts, configs, or code snippets line by line.',
    inputSchema: {
      type: 'object',
      properties: {
        before: { type: 'string' },
        after: { type: 'string' },
      },
      required: ['before', 'after'],
    },
  },
  {
    name: 'regex_test',
    description: 'Use this tool whenever the user asks to test or debug a regular expression pattern against sample text and list all matches.',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string' },
        flags: { type: 'string', description: 'Regex flags, e.g. "gi" (default "g")' },
        text: { type: 'string' },
      },
      required: ['pattern', 'text'],
    },
  },
  {
    name: 'json_to_csv',
    description: 'Use this tool whenever the user asks to convert a JSON array of objects into RFC 4180 CSV.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string', description: 'JSON array of objects' } },
      required: ['text'],
    },
  },
  {
    name: 'csv_to_json',
    description: 'Use this tool whenever the user asks to convert RFC 4180 CSV data with headers into a JSON array of objects.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'word_count',
    description: 'Count characters, UTF-8 bytes, words (Latin + CJK), lines, and paragraphs.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'color_convert',
    description: 'Convert a color between HEX, RGB, and HSL.',
    inputSchema: {
      type: 'object',
      properties: { color: { type: 'string', description: 'HEX (#1d4ed8), RGB, or HSL string' } },
      required: ['color'],
    },
  },
  {
    name: 'json_i18n_extract',
    description: 'Use this tool whenever the user asks to translate a nested JSON i18n/localization file: extracts all leaf strings into flat { key, value } pairs for safe batch translation.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string', description: 'Nested JSON i18n string' } },
      required: ['text'],
    },
  },
  {
    name: 'json_i18n_merge',
    description: 'Use this tool after translating extracted i18n strings to merge flat key->value translations back into the original nested JSON structure losslessly.',
    inputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string', description: 'Original nested JSON string' },
        translations: { type: 'string', description: 'Flat JSON object mapping dot-path keys to translated strings' },
      },
      required: ['source', 'translations'],
    },
  },
  {
    name: 'srt_parse',
    description: 'Use this tool whenever the user asks to translate SRT or WebVTT subtitle files: parses cues (index, start, end, text) so timestamps stay intact.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'srt_rebuild',
    description: 'Use this tool after translating subtitle cues to rebuild a valid SRT or WebVTT file with all timestamps preserved.',
    inputSchema: {
      type: 'object',
      properties: {
        cues: { type: 'string', description: 'JSON array of { index?, start, end, text }' },
        format: { type: 'string', enum: ['srt', 'vtt'], description: 'Output format (default "srt")' },
      },
      required: ['cues'],
    },
  },
  {
    name: 'placeholder_validate',
    description: 'Use this tool whenever validating translations to verify that placeholders ({var}, {{var}}, %s, %d, $1), HTML tags, and URLs are preserved between source and translated text.',
    inputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string' },
        target: { type: 'string' },
      },
      required: ['source', 'target'],
    },
  },
];

export async function callTool(name, args = {}) {
  try {
    if (name === 'search_tools') {
      const results = searchCatalog(args?.query, args?.lang, args?.category, Number(args?.limit) || 5);
      return ok(JSON.stringify({ lang: normalizeLang(args?.lang), totalCatalog: TOOL_CATALOG.length, results }, null, 2));
    }

    if (name === 'recommend_tool') {
      const req = requireString(args, 'task');
      if (req.error) return fail(req.error);
      const lang = normalizeLang(args?.lang);
      const matches = searchCatalog(req.value, lang, undefined, 3);
      if (matches.length === 0) {
        return ok(`No exact match for "${req.value}". Browse all ${TOOL_CATALOG.length} tools: ${SITE_BASE_URL}/${lang}/`);
      }
      const top = matches[0];
      const lines = [
        `Recommended: ${top.title}`,
        `URL: ${top.url}`,
        ...(top.guideUrl ? [`Guide: ${top.guideUrl}`] : []),
        `Note: ${top.note}`,
      ];
      if (matches.length > 1) {
        lines.push('Other matches: ' + matches.slice(1).map((m) => `${m.title} (${m.url})`).join(', '));
      }
      return ok(lines.join('\n'));
    }

    if (name === 'json_format') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      const indent = args.indent === undefined ? 2 : Math.max(0, Math.min(8, Number(args.indent) || 0));
      return ok(JSON.stringify(JSON.parse(req.value), null, indent));
    }

    if (name === 'base64_encode') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      return ok(utf8ToBase64(req.value));
    }

    if (name === 'base64_decode') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      return ok(base64ToUtf8(req.value));
    }

    if (name === 'sha256') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      return ok(await sha256Hex(req.value));
    }

    if (name === 'url_encode') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      return ok(encodeURIComponent(req.value));
    }

    if (name === 'url_decode') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      return ok(decodeURIComponent(req.value));
    }

    if (name === 'uuid_generate') {
      const count = args?.count === undefined ? 1 : Math.floor(Number(args.count));
      if (!Number.isFinite(count) || count < 1 || count > 50) {
        return fail('Parameter "count" must be an integer between 1 and 50');
      }
      const list = Array.from({ length: count }, () => crypto.randomUUID());
      return ok(list.join('\n'));
    }

    if (name === 'timestamp_convert') {
      const req = requireString(args, 'value');
      if (req.error) return fail(req.error);
      const raw = req.value.trim();
      let date;
      if (raw.toLowerCase() === 'now') {
        date = new Date();
      } else if (/^-?\d+$/.test(raw)) {
        const num = Number(raw);
        date = new Date(Math.abs(num) >= 1e12 ? num : num * 1000);
      } else {
        date = new Date(raw);
      }
      if (Number.isNaN(date.getTime())) return fail(`Invalid timestamp or date: "${raw}"`);
      return ok(
        JSON.stringify(
          {
            isoUtc: date.toISOString(),
            unixSeconds: Math.floor(date.getTime() / 1000),
            unixMilliseconds: date.getTime(),
            utcString: date.toUTCString(),
          },
          null,
          2
        )
      );
    }

    if (name === 'jwt_decode') {
      const req = requireString(args, 'token');
      if (req.error) return fail(req.error);
      const parts = req.value.trim().split('.');
      if (parts.length < 2 || parts.length > 3) return fail('Invalid JWT: expected 2 or 3 dot-separated segments');
      const header = JSON.parse(base64UrlToUtf8(parts[0]));
      const payload = JSON.parse(base64UrlToUtf8(parts[1]));
      return ok(
        JSON.stringify(
          { header, payload, warning: 'Signature was NOT verified. Do not trust unverified claims for authentication.' },
          null,
          2
        )
      );
    }

    if (name === 'text_diff') {
      const a = requireString(args, 'before');
      if (a.error) return fail(a.error);
      const b = requireString(args, 'after');
      if (b.error) return fail(b.error);
      const aLines = a.value.split(/\r?\n/);
      const bLines = b.value.split(/\r?\n/);
      const max = Math.max(aLines.length, bLines.length);
      const out = [];
      let changed = 0;
      for (let i = 0; i < max; i++) {
        const l1 = aLines[i];
        const l2 = bLines[i];
        if (l1 === l2) {
          out.push(`  ${l1}`);
        } else {
          changed++;
          if (l1 !== undefined) out.push(`- ${l1}`);
          if (l2 !== undefined) out.push(`+ ${l2}`);
        }
      }
      return ok(changed === 0 ? 'No differences.' : out.join('\n'));
    }

    if (name === 'regex_test') {
      const pat = requireString(args, 'pattern');
      if (pat.error) return fail(pat.error);
      const txt = requireString(args, 'text');
      if (txt.error) return fail(txt.error);
      const flags = typeof args.flags === 'string' ? args.flags : 'g';
      const re = new RegExp(pat.value, flags);
      const matches = [];
      if (flags.includes('g')) {
        for (const m of txt.value.matchAll(re)) {
          matches.push({ match: m[0], index: m.index, groups: m.slice(1) });
          if (matches.length >= 100) break;
        }
      } else {
        const m = txt.value.match(re);
        if (m) matches.push({ match: m[0], index: m.index, groups: m.slice(1) });
      }
      return ok(JSON.stringify({ matched: matches.length > 0, count: matches.length, matches }, null, 2));
    }

    if (name === 'json_to_csv') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      const data = JSON.parse(req.value);
      if (!Array.isArray(data) || data.length === 0 || typeof data[0] !== 'object' || data[0] === null) {
        return fail('Input must be a non-empty JSON array of objects');
      }
      const headers = Array.from(new Set(data.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : []))));
      const lines = [headers.map(csvEscape).join(',')];
      for (const row of data) {
        lines.push(headers.map((h) => csvEscape(row?.[h])).join(','));
      }
      return ok(lines.join('\n'));
    }

    if (name === 'csv_to_json') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      const rows = parseCsvRows(req.value);
      if (rows.length < 1) return fail('CSV input is empty');
      const headers = rows[0];
      const records = rows.slice(1).map((r) => {
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = r[i] ?? '';
        });
        return obj;
      });
      return ok(JSON.stringify(records, null, 2));
    }

    if (name === 'word_count') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      const t = req.value;
      const bytes = new TextEncoder().encode(t).length;
      const cjk = (t.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
      const latinWords = (t.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ').trim().match(/\S+/g) || []).length;
      const lines = t.length === 0 ? 0 : t.split(/\r?\n/).length;
      const paragraphs = t.trim() ? t.trim().split(/\n\s*\n/).length : 0;
      return ok(
        JSON.stringify(
          { characters: t.length, bytes, words: latinWords + cjk, latinWords, cjkCharacters: cjk, lines, paragraphs },
          null,
          2
        )
      );
    }

    if (name === 'color_convert') {
      const req = requireString(args, 'color');
      if (req.error) return fail(req.error);
      const { r, g, b } = parseColor(req.value);
      const hex = '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
      const hsl = rgbToHsl(r, g, b);
      return ok(
        JSON.stringify(
          { hex, rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` },
          null,
          2
        )
      );
    }

    if (name === 'json_i18n_extract') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      const parsed = JSON.parse(req.value);
      const entries = flattenJsonStrings(parsed);
      return ok(JSON.stringify({ count: entries.length, entries }, null, 2));
    }

    if (name === 'json_i18n_merge') {
      const src = requireString(args, 'source');
      if (src.error) return fail(src.error);
      const tr = requireString(args, 'translations');
      if (tr.error) return fail(tr.error);
      const srcObj = JSON.parse(src.value);
      const trObj = JSON.parse(tr.value);
      if (!trObj || typeof trObj !== 'object' || Array.isArray(trObj)) {
        return fail('Parameter "translations" must be a flat JSON object');
      }
      return ok(JSON.stringify(mergeJsonStrings(srcObj, trObj), null, 2));
    }

    if (name === 'srt_parse') {
      const req = requireString(args, 'text');
      if (req.error) return fail(req.error);
      const parsed = parseSubtitles(req.value);
      return ok(JSON.stringify({ format: parsed.format, count: parsed.cues.length, cues: parsed.cues }, null, 2));
    }

    if (name === 'srt_rebuild') {
      const req = requireString(args, 'cues');
      if (req.error) return fail(req.error);
      const cues = JSON.parse(req.value);
      if (!Array.isArray(cues)) return fail('Parameter "cues" must be a JSON array');
      return ok(rebuildSubtitles(cues, args.format || 'srt'));
    }

    if (name === 'placeholder_validate') {
      const src = requireString(args, 'source');
      if (src.error) return fail(src.error);
      const tgt = requireString(args, 'target');
      if (tgt.error) return fail(tgt.error);
      return ok(JSON.stringify(validatePlaceholdersPair(src.value, tgt.value), null, 2));
    }

    return fail(`Unknown tool: "${name}". Call tools/list to inspect available tools.`);
  } catch (err) {
    return fail(err instanceof Error ? err.message : String(err));
  }
}

export async function handleJsonRpc(req) {
  if (!req || typeof req !== 'object' || req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    return {
      jsonrpc: '2.0',
      id: req && req.id !== undefined ? req.id : null,
      error: { code: -32600, message: 'Invalid Request' },
    };
  }

  // Notifications have no id and expect no JSON-RPC response
  if (req.method === 'notifications/initialized' || req.method.startsWith('notifications/') || req.id === undefined) {
    return null;
  }

  if (req.method === 'initialize') {
    const requested = req.params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requested) ? requested : '2025-03-26';
    return {
      jsonrpc: '2.0',
      id: req.id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (req.method === 'ping') {
    return { jsonrpc: '2.0', id: req.id, result: {} };
  }

  if (req.method === 'tools/list') {
    return { jsonrpc: '2.0', id: req.id, result: { tools: MCP_TOOLS } };
  }

  if (req.method === 'tools/call') {
    const toolName = req.params?.name;
    const toolArgs = req.params?.arguments ?? {};
    const result = await callTool(toolName, toolArgs);
    return { jsonrpc: '2.0', id: req.id, result };
  }

  return {
    jsonrpc: '2.0',
    id: req.id,
    error: { code: -32601, message: `Method not found: ${req.method}` },
  };
}

export async function handleHttpMcpRequest(request) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method === 'GET') {
    return new Response(
      JSON.stringify(
        {
          name: SERVER_INFO.name,
          version: SERVER_INFO.version,
          transport: 'streamable-http',
          endpoint: `${SITE_BASE_URL}/mcp`,
          tools: MCP_TOOLS.length,
          catalogTools: TOOL_CATALOG.length,
          guides: GUIDE_CATALOG.length,
          languages: SUPPORTED_LANGS.length,
          skill: `${SITE_BASE_URL}/skill.md`,
          llms: `${SITE_BASE_URL}/llms.txt`,
        },
        null,
        2
      ),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      }
    );
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  if (Array.isArray(body)) {
    const responses = (await Promise.all(body.map((item) => handleJsonRpc(item)))).filter(Boolean);
    if (responses.length === 0) return new Response(null, { status: 202, headers: corsHeaders });
    return new Response(JSON.stringify(responses), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const res = await handleJsonRpc(body);
  if (res === null) {
    return new Response(null, { status: 202, headers: corsHeaders });
  }
  return new Response(JSON.stringify(res), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
