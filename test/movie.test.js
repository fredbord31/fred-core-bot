import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandRegistry } from '../src/commands/index.js';

// sin red: Internet Archive no devuelve nada salvo que la prueba diga otra cosa
let docs = [];
globalThis.fetch = async (url) => new Response(JSON.stringify(String(url).includes('/metadata/')
  ? { files: [{ name: 'e2.mp4', size: '5' }, { name: 'e1.mp4', size: '5' }, { name: 'e1_512kb.mp4', size: '3' }] }
  : { response: { docs } }));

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
  assert.match(result, /en español/);
  assert.match(result, /justwatch\.com\/es\/search\?q=Dune/);
  assert.doesNotMatch(result, /cuevana|sekee/i);
});

test('movie reconoce idioma al final y escapa títulos en el enlace', async () => {
  const result = await runMovie(['Amélie', 'English']);
  assert.match(result, /Amélie/);
  assert.match(result, /en inglés/);
  assert.match(result, /justwatch\.com\/us\/search\?q=Am%C3%A9lie/);
  assert.match(await runMovie(['Dune', '|', 'klingon']), /Idioma no reconocido/);
});

test('movie y serie envían obras de libre difusión, y no las que solo dicen serlo', async () => {
  const run = async (cmd, args) => {
    const sent = [];
    await createCommandRegistry().run(cmd, { args, jid: 'chat@s.whatsapp.net', msg: {}, sock: { sendMessage: async (_, c) => sent.push(c) } });
    return sent;
  };
  docs = [{ identifier: 'x', title: 'Estreno', year: '2025', licenseurl: 'http://creativecommons.org/publicdomain/zero/1.0/', collection: ['opensource_movies'] }];
  assert.match((await run('movie', ['Estreno']))[0].text, /justwatch/);
  docs = [{ identifier: 'old', title: 'Antigua', year: '1922' }];
  assert.equal((await run('movie', ['Antigua'])).filter((c) => c.document).length, 1);
  assert.deepEqual((await run('serie', ['Antigua', 'inglés'])).filter((c) => c.document).map((c) => c.fileName), ['e1.mp4', 'e2.mp4']);
});
