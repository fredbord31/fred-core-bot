import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaCommands } from '../src/commands/media.js';

test('.play no manda ningún mensaje antes de descargar, solo una reacción', async () => {
  const sent = [];
  process.env.YTDLP_BIN = '/no/existe';
  await mediaCommands.play({ jid: '1@g.us', msg: { key: {} }, args: ['https://example.com/x'], sock: { sendMessage: async (_, c) => sent.push(c) } });
  assert.ok(sent[0].react);
  assert.equal(sent.filter((c) => c.text).length, 1); // solo el error
});
