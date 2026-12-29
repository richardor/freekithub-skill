#!/usr/bin/env node
// Local stdio MCP server for text-only FreeKitHub helpers.
// It does not accept files and does not upload anything.
import { createHash } from 'node:crypto';
import readline from 'node:readline';

const tools = [
  {
    name: 'json_format',
    description: 'Format or minify JSON text locally. Does not upload.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        minify: { type: 'boolean' },
      },
      required: ['text'],
    },
  },
  {
    name: 'base64_encode',
    description: 'Encode UTF-8 text as Base64 locally.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'base64_decode',
    description: 'Decode Base64 into UTF-8 text locally.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'sha256',
    description: 'Return the SHA-256 hex digest of UTF-8 text locally.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'recommend_tool',
    description: 'Return the FreeKitHub browser page for a task. Use this for images and PDFs instead of uploading files.',
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', description: 'compress-image, compress-pdf, merge-pdf, split-pdf, convert-image, resize-image, heic-to-jpg, decrypt-pdf, json, base64, hash' },
        lang: { type: 'string', description: 'zh or en' },
      },
      required: ['task'],
    },
  },
];

const pages = {
  'compress-image': 'image/compressor',
  'compress-pdf': 'pdf/pdf-compressor',
  'merge-pdf': 'pdf/pdf-merger',
  'split-pdf': 'pdf/pdf-splitter',
  'convert-image': 'image/converter',
  'resize-image': 'image/resizer',
  'heic-to-jpg': 'image/heic-to-jpg',
  'decrypt-pdf': 'pdf/pdf-decrypt',
  json: 'text/json-formatter',
  base64: 'dev-tools/base64-encoder',
  hash: 'dev-tools/hash-generator',
};

function textResult(text) {
  return { content: [{ type: 'text', text }] };
}

function callTool(name, args = {}) {
  if (name === 'json_format') {
    const value = JSON.parse(args.text);
    return textResult(args.minify ? JSON.stringify(value) : JSON.stringify(value, null, 2));
  }
  if (name === 'base64_encode') {
    return textResult(Buffer.from(String(args.text), 'utf8').toString('base64'));
  }
  if (name === 'base64_decode') {
    return textResult(Buffer.from(String(args.text), 'base64').toString('utf8'));
  }
  if (name === 'sha256') {
    return textResult(createHash('sha256').update(String(args.text), 'utf8').digest('hex'));
  }
  if (name === 'recommend_tool') {
    const path = pages[args.task];
    if (!path) return textResult(`Unknown task. Known tasks: ${Object.keys(pages).join(', ')}`);
    const lang = args.lang === 'zh' ? 'zh' : 'en';
    return textResult(`https://freekithub.com/${lang}/${path}/\nOpen this page in the browser. Do not upload the user's file.`);
  }
  throw new Error(`Unknown tool: ${name}`);
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  if (req.method === 'notifications/initialized' || req.id === undefined) return;
  try {
    if (req.method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'freekithub-local', version: '0.1.0' },
        },
      });
      return;
    }
    if (req.method === 'tools/list') {
      send({ jsonrpc: '2.0', id: req.id, result: { tools } });
      return;
    }
    if (req.method === 'tools/call') {
      const result = callTool(req.params?.name, req.params?.arguments || {});
      send({ jsonrpc: '2.0', id: req.id, result });
      return;
    }
    send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: `Method not found: ${req.method}` } });
  } catch (err) {
    send({ jsonrpc: '2.0', id: req.id, error: { code: -32000, message: err instanceof Error ? err.message : String(err) } });
  }
});
