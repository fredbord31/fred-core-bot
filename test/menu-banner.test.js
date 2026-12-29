import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/commands/meta.js';
import { MENU_FRAMES } from '../src/lib/menu.js';
import { compactMenu, sendAnimatedMenu } from '../src/lib/menu-banner.js';

const menu = { p: '#', catalog: CATALOG, isListed: () => true };

test('el índice cabe en un pie de vídeo con los seis diseños', () => {
  for (const styleName of Object.keys(MENU_FRAMES)) {
    const text = compactMenu({ ...menu, styleName });
    assert.ok(text.length <= 900, `${styleName}: ${text.length}`);
    assert.match(text, /#play/);
    assert.match(text, /#menu completo/);
    assert.equal((text.match(/\*#menu /g) || []).length, CATALOG.length + 1);
  }
});

test('envía la animación y el índice juntos, sin un segundo mensaje', async () => {
  const sent = [], video = Buffer.from('video de prueba');
  await sendAnimatedMenu({ sock: { sendMessage: async (_, content) => sent.push(content) }, jid: 'prueba' },
    { ...menu, styleName: 'navidad' }, async (_, caption) => ({ video, gifPlayback: true, caption }));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].video, video);
  assert.equal(sent[0].gifPlayback, true);
  assert.match(sent[0].caption, /#menu completo/);
});

test('si no hay animación se envía el índice en un solo mensaje de texto', async () => {
  const sent = [];
  await sendAnimatedMenu({ sock: { sendMessage: async (_, content) => sent.push(content) }, jid: 'prueba' },
    { ...menu, styleName: 'navidad' }, async () => { throw new Error('sin animación de prueba'); });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /#menu completo/);
});
