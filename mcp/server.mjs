#!/usr/bin/env node
/**
 * FreeKitHub local stdio MCP server.
 * Zero external dependencies. Shares core logic with https://freekithub.com/mcp.
 */
import readline from 'node:readline';
import { handleJsonRpc } from './core.mjs';

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  const res = await handleJsonRpc(req);
  if (res !== null) send(res);
});
