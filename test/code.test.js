import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCode, MAX_SUBBOTS } from '../src/lib/code-command.js';

const run = async (extra) => {
  const said = []; const asked = [];
  await handleCode({
    sender: '34600000000', typed: null, isOwner: false, prefix: '#',
    say: async (t) => said.push(t),
    findBot: () => undefined, getSubbot: (phone) => ({ phone }), activeSubbots: () => 0,
    requestCode: async (bot) => { asked.push(bot.phone); return { code: 'ABCD-1234' }; },
    ...extra,
  });
  return { said: said.join(), asked };
};

test('#code da el código del propio número en el mismo chat', async () => {
  const r = await run();
  assert.deepEqual(r.asked, ['34600000000']);
  assert.match(r.said, /\+34600000000: \*ABCD-1234/);
});

test('#code no deja pedir para otro número ni pasar el límite', async () => {
  assert.deepEqual((await run({ typed: '34611111111' })).asked, []);
  assert.deepEqual((await run({ activeSubbots: () => MAX_SUBBOTS })).asked, []);
  assert.deepEqual((await run({ typed: '34611111111', isOwner: true })).asked, ['34611111111']);
});
