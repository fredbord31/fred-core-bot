import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/commands/meta.js';
import { menu2Text, MENU2_PAGE } from '../src/menu2-page.js';
import { GAMES_PAGE } from '../src/games-page.js';

test('menu2 incluye todas las categorías y comandos del catálogo actual', () => {
  const text = menu2Text();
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

test('centro de juegos incluye ajedrez con cuatro niveles y JavaScript válido', () => {
  assert.match(GAMES_PAGE, /data-g="chess"/);
  for (const level of ['facil', 'medio', 'dificil', 'extremo']) assert.ok(GAMES_PAGE.includes(level));
  const script = GAMES_PAGE.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new Function(script));
});
