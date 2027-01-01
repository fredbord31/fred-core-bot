import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/commands/meta.js';
import { menu2Text, MENU2_PAGE } from '../src/menu2-page.js';
import { GAMES_PAGE } from '../src/games-page.js';

test('menu2 muestra el catálogo en WhatsApp sin enlaces web y permite filtrar categoría', () => {
  const text = menu2Text();
  assert.ok(text.length < 65536);
  assert.match(text, /#menu2 nombre/);
  assert.doesNotMatch(text, /https?:\/\//);
  assert.match(menu2Text('música'), /#play/);
  assert.doesNotMatch(menu2Text('música'), /#blackjack/);
  assert.match(menu2Text('categoría inexistente'), /Categorías disponibles/);
  for (const [category, , commands] of CATALOG) {
    assert.ok(MENU2_PAGE.includes(category));
    for (const [command] of commands) {
      assert.ok(MENU2_PAGE.includes(`#${command}`), command);
      assert.ok(text.includes(`#${command}`), command);
    }
  }
  assert.match(MENU2_PAGE, /Buscar comando/);
  assert.match(MENU2_PAGE, /Abrir centro de juegos/);
});

test('menú de juegos y ajedrez no envían enlaces a juegos web', async () => {
  const { juegos3Commands } = await import('../src/commands/juegos3.js');
  const { juegos2Commands } = await import('../src/commands/juegos2.js');
  const sent = [];
  const ctx = {
    args: [],
    jid: 'chat@s.whatsapp.net',
    senderNum: '123',
    db: {},
    saveDB: async () => {},
    sock: { sendMessage: async (_jid, content) => sent.push(content.text) },
    msg: {},
  };
  await juegos3Commands.juegos(ctx);
  await juegos2Commands.ajedrez(ctx);
  assert.ok(sent.every((message) => !/https?:\/\//.test(message)));
});

test('centro de juegos incluye ajedrez con cuatro niveles y JavaScript válido', () => {
  assert.match(GAMES_PAGE, /data-g="chess"/);
  for (const level of ['facil', 'medio', 'dificil', 'extremo']) assert.ok(GAMES_PAGE.includes(level));
  const script = GAMES_PAGE.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new Function(script));
});
