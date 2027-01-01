import test from 'node:test';
import assert from 'node:assert/strict';
import { extraCommands } from '../src/commands/extra.js';
import { normNum } from '../src/lib/lid.js';

test('#mute no silencia al número del dueño', async () => {
  const sent = [];
  const db = { groups: {} };
  const ctx = {
    jid: '1@g.us', db, ownerNum: '393927483420', normNum, saveDB: async () => {},
    msg: { message: { extendedTextMessage: { contextInfo: { mentionedJid: ['393927483420@s.whatsapp.net'] } } } },
    sock: { sendMessage: async (_, c) => sent.push(c) },
  };
  await extraCommands.mute(ctx);
  assert.equal(db.groups['1@g.us']?.muted, undefined);
  assert.match(sent[0].text, /dueño/);
});
