import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandRegistry } from '../src/commands/index.js';

const runMovie = async (args) => {
  const sent = [];
  const ctx = { args, jid: 'chat@s.whatsapp.net', msg: {}, sock: { sendMessage: async (_jid, content) => sent.push(content.text) } };
  await createCommandRegistry().run('movie', ctx);
  return sent[0];
};

test('movie requiere un título y ofrece búsqueda de disponibilidad legal', async () => {
  assert.match(await runMovie([]), /Uso: #movie/);
  const result = await runMovie(['Dune', '|', 'español']);
  assert.match(result, /Dune/);
  assert.match(result, /Idioma solicitado: español/);
  assert.match(result, /justwatch\.com\/es\/search\?q=Dune/);
  assert.doesNotMatch(result, /cuevana|sekee/i);
});

test('movie reconoce idioma al final y escapa títulos en el enlace', async () => {
  const result = await runMovie(['Amélie', 'English']);
  assert.match(result, /Amélie/);
  assert.match(result, /Idioma solicitado: inglés/);
  assert.match(result, /justwatch\.com\/us\/search\?q=Am%C3%A9lie/);
  assert.match(await runMovie(['Dune', '|', 'klingon']), /Idioma no reconocido/);
});
