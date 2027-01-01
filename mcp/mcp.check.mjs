import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MCP_TOOLS, callTool, handleJsonRpc, handleHttpMcpRequest } from './core.mjs';
import { SUPPORTED_LANGS, TOOL_CATALOG, GUIDE_CATALOG } from './catalog.generated.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.resolve(__dirname, './server.mjs');

test('catalog covers 81 tools, 19 guides, and 19 languages including id', () => {
  assert.equal(TOOL_CATALOG.length, 81);
  assert.equal(GUIDE_CATALOG.length, 19);
  assert.equal(SUPPORTED_LANGS.length, 19);
  assert.ok(SUPPORTED_LANGS.includes('id'));
  assert.ok(TOOL_CATALOG.some((t) => t.path === 'text/batch-translator'));
  assert.ok(TOOL_CATALOG.some((t) => t.path === 'pdf/workflow'));
});

test('MCP protocol: initialize, notifications/initialized, ping, tools/list, unknown method', async () => {
  const init2025 = await handleJsonRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26' },
  });
  assert.equal(init2025.result.protocolVersion, '2025-03-26');
  assert.equal(init2025.result.serverInfo.name, 'freekithub-mcp');

  const init2024 = await handleJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'initialize',
    params: { protocolVersion: '2024-11-05' },
  });
  assert.equal(init2024.result.protocolVersion, '2024-11-05');

  const notif = await handleJsonRpc({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notif, null);

  const pong = await handleJsonRpc({ jsonrpc: '2.0', id: 3, method: 'ping' });
  assert.deepEqual(pong, { jsonrpc: '2.0', id: 3, result: {} });

  const list = await handleJsonRpc({ jsonrpc: '2.0', id: 4, method: 'tools/list' });
  assert.equal(list.result.tools.length, 22);
  assert.equal(list.result.tools.length, MCP_TOOLS.length);

  const unknownMethod = await handleJsonRpc({ jsonrpc: '2.0', id: 5, method: 'foo/bar' });
  assert.equal(unknownMethod.error.code, -32601);
});

test('strict validation & isError: true (never JSON-RPC -32000, never encode undefined, reject bad base64)', async () => {
  const missingB64 = await handleJsonRpc({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: { name: 'base64_encode', arguments: {} },
  });
  assert.equal(missingB64.error, undefined);
  assert.equal(missingB64.result.isError, true);

  const badB64 = await callTool('base64_decode', { text: 'not@valid!base64===' });
  assert.equal(badB64.isError, true);

  const emptyB64 = await callTool('base64_decode', { text: '   ' });
  assert.equal(emptyB64.isError, true);

  const badJson = await callTool('json_format', { text: '{broken' });
  assert.equal(badJson.isError, true);

  const unknownTool = await handleJsonRpc({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'does_not_exist', arguments: {} },
  });
  assert.equal(unknownTool.error, undefined);
  assert.equal(unknownTool.result.isError, true);
});

test('search_tools & recommend_tool work across all 19 languages', async () => {
  for (const lang of SUPPORTED_LANGS) {
    const res = await callTool('search_tools', { query: 'batch translator', lang });
    assert.equal(res.isError, undefined);
    const parsed = JSON.parse(res.content[0].text);
    assert.equal(parsed.lang, lang);
    assert.ok(parsed.results[0].url.startsWith(`https://freekithub.com/${lang}/text/batch-translator/`));
  }

  const rec = await callTool('recommend_tool', { task: 'compress_pdf', lang: 'id' });
  assert.ok(rec.content[0].text.includes('https://freekithub.com/id/pdf/pdf-compressor/'));
  assert.ok(rec.content[0].text.includes('https://freekithub.com/id/guides/compress-pdf-without-upload/'));
});

test('all core dev/text tools work accurately', async () => {
  const jf = await callTool('json_format', { text: '{"a":1}', indent: 0 });
  assert.equal(jf.content[0].text, '{"a":1}');

  const b64e = await callTool('base64_encode', { text: 'Hello 世界' });
  assert.equal(b64e.content[0].text, 'SGVsbG8g5LiW55WM');
  const b64d = await callTool('base64_decode', { text: b64e.content[0].text });
  assert.equal(b64d.content[0].text, 'Hello 世界');

  const sha = await callTool('sha256', { text: 'abc' });
  assert.equal(sha.content[0].text, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  const ue = await callTool('url_encode', { text: 'a b&c=1' });
  assert.equal(ue.content[0].text, 'a%20b%26c%3D1');
  const ud = await callTool('url_decode', { text: ue.content[0].text });
  assert.equal(ud.content[0].text, 'a b&c=1');

  const uuids = await callTool('uuid_generate', { count: 3 });
  assert.equal(uuids.content[0].text.split('\n').length, 3);

  const ts = JSON.parse((await callTool('timestamp_convert', { value: '1700000000' })).content[0].text);
  assert.equal(ts.unixSeconds, 1700000000);
  assert.equal(ts.isoUtc, '2023-11-14T22:13:20.000Z');

  const jwt = JSON.parse((await callTool('jwt_decode', {
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NSIsIm5hbWUiOiJGcmVlS2l0SHViIn0.sig',
  })).content[0].text);
  assert.equal(jwt.payload.name, 'FreeKitHub');

  const diff = await callTool('text_diff', { before: 'a\nb', after: 'a\nc' });
  assert.ok(diff.content[0].text.includes('- b') && diff.content[0].text.includes('+ c'));

  const rx = JSON.parse((await callTool('regex_test', { pattern: '\\d+', flags: 'g', text: 'v1 and v23' })).content[0].text);
  assert.equal(rx.count, 2);

  const csv = (await callTool('json_to_csv', { text: '[{"name":"A,B","n":1}]' })).content[0].text;
  assert.equal(csv, 'name,n\n"A,B",1');
  const jsonBack = JSON.parse((await callTool('csv_to_json', { text: csv })).content[0].text);
  assert.equal(jsonBack[0].name, 'A,B');

  const wc = JSON.parse((await callTool('word_count', { text: 'Hello 世界' })).content[0].text);
  assert.equal(wc.words, 3);

  const col = JSON.parse((await callTool('color_convert', { color: '#1d4ed8' })).content[0].text);
  assert.equal(col.rgb, 'rgb(29, 78, 216)');
});

test('translation pipeline helpers: json_i18n_extract/merge, srt_parse/rebuild, placeholder_validate', async () => {
  const srcJson = JSON.stringify({ nav: { home: 'Home', items: ['One', 'Two'] }, count: 5 });
  const ext = JSON.parse((await callTool('json_i18n_extract', { text: srcJson })).content[0].text);
  assert.equal(ext.count, 3);

  const merged = JSON.parse((await callTool('json_i18n_merge', {
    source: srcJson,
    translations: JSON.stringify({ 'nav.home': 'Beranda', 'nav.items[0]': 'Satu' }),
  })).content[0].text);
  assert.equal(merged.nav.home, 'Beranda');
  assert.equal(merged.nav.items[0], 'Satu');
  assert.equal(merged.nav.items[1], 'Two');
  assert.equal(merged.count, 5);

  const srt = '1\n00:00:01,000 --> 00:00:03,500\nHello world\n\n2\n00:00:04,000 --> 00:00:06,000\nSecond line\n';
  const parsedSrt = JSON.parse((await callTool('srt_parse', { text: srt })).content[0].text);
  assert.equal(parsedSrt.count, 2);
  parsedSrt.cues[0].text = 'Halo dunia';
  const rebuilt = (await callTool('srt_rebuild', { cues: JSON.stringify(parsedSrt.cues), format: 'srt' })).content[0].text;
  assert.ok(rebuilt.includes('00:00:01,000 --> 00:00:03,500\nHalo dunia'));

  const okVal = JSON.parse((await callTool('placeholder_validate', {
    source: 'Hello {name}, you have %d files at <b>https://freekithub.com</b>',
    target: 'Halo {name}, Anda punya %d file di <b>https://freekithub.com</b>',
  })).content[0].text);
  assert.equal(okVal.valid, true);

  const badVal = JSON.parse((await callTool('placeholder_validate', {
    source: 'Hello {name}, %d files',
    target: 'Halo pengguna, %s files',
  })).content[0].text);
  assert.equal(badVal.valid, false);
  assert.ok(badVal.missing.some((m) => m.token === '{name}'));
});

test('HTTP /mcp handler supports GET, OPTIONS, POST initialize/ping/tools/call', async () => {
  const getRes = await handleHttpMcpRequest(new Request('https://freekithub.com/mcp', { method: 'GET' }));
  assert.equal(getRes.status, 200);
  const meta = await getRes.json();
  assert.equal(meta.tools, 22);
  assert.equal(meta.languages, 19);

  const optRes = await handleHttpMcpRequest(new Request('https://freekithub.com/mcp', { method: 'OPTIONS' }));
  assert.equal(optRes.status, 204);

  const postRes = await handleHttpMcpRequest(
    new Request('https://freekithub.com/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'ping' }),
    })
  );
  assert.equal(postRes.status, 200);
  assert.deepEqual(await postRes.json(), { jsonrpc: '2.0', id: 99, result: {} });
});

test('stdio server.mjs responds over stdin/stdout', async () => {
  const child = spawn(process.execPath, [SERVER_PATH], { stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = [];
  const done = new Promise((resolve, reject) => {
    let buf = '';
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const parts = buf.split('\n');
      buf = parts.pop() || '';
      for (const p of parts) {
        if (p.trim()) lines.push(JSON.parse(p));
        if (lines.length === 2) {
          child.kill();
          resolve();
        }
      }
    });
    child.on('error', reject);
  });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) + '\n');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'sha256', arguments: { text: 'abc' } } }) + '\n');
  await done;
  assert.deepEqual(lines[0], { jsonrpc: '2.0', id: 1, result: {} });
  assert.equal(lines[1].result.content[0].text, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
