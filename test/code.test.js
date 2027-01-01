import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCode, MAX_SUBBOTS } from '../src/lib/code-command.js';

const run = async (extra) => {
  const said = []; const priv = []; const asked = [];
  await handleCode({
    sender: '34600000000', typed: null, isOwner: false, inGroup: true, prefix: '#',
    say: async (t) => said.push(t), sayPrivate: async (t) => priv.push(t),
    findBot: () => undefined, getSubbot: (phone) => ({ phone }), activeSubbots: () => 0,
    requestCode: async (bot) => { asked.push(bot.phone); return { code: 'ABCD-1234' }; },
    ...extra,
  });
  return { said: said.join(), priv: priv.join(), asked };
};

test('#code da el código del propio número y en privado', async () => {
  const r = await run();
  assert.deepEqual(r.asked, ['34600000000']);
  assert.match(r.priv, /ABCD-1234/);
  assert.doesNotMatch(r.said, /ABCD/);
});

test('#code no deja pedir para otro número ni pasar el límite', async () => {
  assert.deepEqual((await run({ typed: '34611111111' })).asked, []);
  assert.deepEqual((await run({ activeSubbots: () => MAX_SUBBOTS })).asked, []);
  assert.deepEqual((await run({ typed: '34611111111', isOwner: true })).asked, ['34611111111']);
});
