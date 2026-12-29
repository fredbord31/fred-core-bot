import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/commands/meta.js';
import { MENU_FRAMES } from '../src/lib/menu.js';
import { proto } from '@whiskeysockets/baileys';
import { sendAnimatedMenu } from '../src/lib/menu-banner.js';

const menu = { p: '#', catalog: CATALOG, isListed: () => true };

test('los seis diseños incluyen todos los comandos y sobreviven a la codificación de WhatsApp', async () => {
  for (const styleName of Object.keys(MENU_FRAMES)) {
    const sent = [];
    await sendAnimatedMenu({ sock: { sendMessage: async (_, content) => sent.push(content) }, jid: 'prueba' },
      { ...menu, styleName }, async (_, caption) => ({ video: Buffer.from('video'), gifPlayback: true, caption }));
    assert.equal(sent.length, 1);
    const { caption, gifPlayback } = sent[0];
    const roundTrip = proto.Message.decode(proto.Message.encode({ videoMessage: { caption, gifPlayback } }).finish());
    assert.equal(roundTrip.videoMessage.caption, caption);
    assert.equal(roundTrip.videoMessage.gifPlayback, true);
    for (const [name, , commands] of CATALOG) {
      assert.ok(caption.includes(name));
      for (const [cmd, desc] of commands) assert.ok(caption.includes(`*#${cmd}* — ${desc}`), cmd);
    }
    assert.ok(!caption.includes('#menu completo'));
  }
});

test('envía la animación y el menú completo juntos, sin un segundo mensaje', async () => {
  const sent = [], video = Buffer.from('video de prueba');
  await sendAnimatedMenu({ sock: { sendMessage: async (_, content) => sent.push(content) }, jid: 'prueba' },
    { ...menu, styleName: 'navidad' }, async (_, caption) => ({ video, gifPlayback: true, caption }));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].video, video);
  assert.equal(sent[0].gifPlayback, true);
  assert.match(sent[0].caption, /\*#play\* — /);
  assert.match(sent[0].caption, /\*#principal\* — /);
});

test('si no hay animación se envía el menú completo en un solo mensaje de texto', async () => {
  const sent = [];
  await sendAnimatedMenu({ sock: { sendMessage: async (_, content) => sent.push(content) }, jid: 'prueba' },
    { ...menu, styleName: 'navidad' }, async () => { throw new Error('sin animación de prueba'); });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /\*#play\* — /);
  assert.match(sent[0].text, /\*#principal\* — /);
});
