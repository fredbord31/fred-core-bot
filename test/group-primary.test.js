import test from 'node:test';
import assert from 'node:assert/strict';
import { groupResponder, handlePrimary } from '../src/lib/group-primary.js';

const bots = ['100', '200', '300'];
const send = async (group, arg, mention = '', isAdmin = true) => {
  const said = [];
  for (const me of bots) {
    await handlePrimary({ me, arg, mention, present: bots, mainPhone: '100', group, prefix: '#',
      isAdmin: async () => isAdmin, save: async () => {}, say: async (t) => said.push([me, t]) });
  }
  return said;
};

test('#primary deja un solo bot y contesta una sola vez', async () => {
  const group = {};
  let said = await send(group, '@200', '200');
  assert.equal(said.length, 1);
  assert.equal(group.primaryBot, '200');
  assert.deepEqual(bots.filter((me) => groupResponder(group.primaryBot, bots, '100') === me), ['200']);
  said = await send(group, 'off');
  assert.equal(said.length, 1);
  assert.equal(group.primaryBot, undefined);
});

test('#primary exige admin y un bot del grupo; si el elegido cae, responde otro', async () => {
  const group = {};
  assert.equal((await send(group, '', '200', false)).length, 1);
  assert.equal((await send(group, '999')).length, 1);
  assert.equal(group.primaryBot, undefined);
  assert.equal(groupResponder('200', ['100', '300'], '100'), '100');
  assert.equal(groupResponder('200', ['300'], '100'), '300');
});
