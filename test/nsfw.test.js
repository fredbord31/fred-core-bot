import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowed, nsfwCommands } from '../src/commands/nsfw.js';

const post = (extra, more = {}) => ({ rating: 'e', file_ext: 'jpg', file_url: 'x', tag_string: `1girl mature_female cum ${extra}`, ...more });

test('nsfw solo acepta dibujos de adultos', () => {
  assert.ok(isAllowed(post('')));
  for (const tag of ['loli', 'shota', 'female_child', 'aged_down', 'age_difference', 'school_uniform', 'flat_chest', 'rape', 'photo_(medium)']) {
    assert.equal(isAllowed(post(tag)), false, tag);
  }
  assert.equal(isAllowed(post('', { tag_string: '1girl cum' })), false);
  assert.equal(isAllowed(post('', { rating: 's' })), false);
});

test('los comandos +18 están apagados por defecto y en privado', async () => {
  for (const jid of ['1@g.us', '1@s.whatsapp.net']) {
    const sent = [];
    await nsfwCommands.cum({ jid, db: { groups: {} }, args: [], sock: { sendMessage: async (_, c) => sent.push(c) } });
    assert.equal(sent.length, 1);
    assert.match(sent[0].text, /nsfw on/);
  }
});
