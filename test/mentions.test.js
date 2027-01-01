import test from 'node:test';
import assert from 'node:assert/strict';
import { text } from '../src/lib/h.js';

test('los @número del texto mencionan a la persona', async () => {
  const sent = [];
  const ctx = { jid: '1@g.us', msg: {}, sock: { sendMessage: async (_, c) => sent.push(c) } };
  await text(ctx, '⚠️ @393331112222 tiene 1/3. @393331112222 y @393334445555. Saldo +500');
  assert.deepEqual(sent[0].mentions, ['393331112222@s.whatsapp.net', '393334445555@s.whatsapp.net']);
});
