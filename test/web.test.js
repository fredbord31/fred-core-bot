import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { startWeb } from '../src/web.js';

test('una clave de enlace antigua no sustituye el acceso de propietario', async (t) => {
  let asked = 0;
  const server = startWeb({
    port: 0, getState: () => ({ status: 'idle' }), requestCode: async () => { asked += 1; },
  });
  await once(server, 'listening');
  t.after(() => server.close());
  const call = (path, method, key) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method, headers: { ...(key ? { 'x-link-key': key } : {}), 'Content-Type': 'application/json' },
    body: method === 'POST' ? JSON.stringify({ phone: '393927483420' }) : undefined,
  });
  assert.equal((await call('/api/codigo', 'POST', 'clave')).status, 401);
  assert.equal((await call('/api/estado', 'GET', 'clave')).status, 401);
  assert.equal(asked, 0);
  assert.deepEqual(await (await call('/health', 'GET')).json(), { ok: true, whatsapp: 'idle' });
});

test('el propietario puede pedir un código sin enlace y un visitante no puede verlo ni solicitarlo', async (t) => {
  const origin = 'https://fred-core-bot.vibekit.page';
  let asked = 0, challenge;
  const server = startWeb({
    port: 0, ownerOrigin: origin,
    getState: (phone) => ({ status: 'idle', phone: phone || '393927483420', code: asked ? { code: 'ABCD1234' } : null }),
    requestCode: async (phone) => { asked++; assert.equal(phone, '393927483420'); },
    async redeemOwner(code, verifier) {
      assert.equal(crypto.createHash('sha256').update(verifier).digest('base64url'), challenge);
      return { owner: code === 'test-owner' };
    },
  });
  await once(server, 'listening');
  t.after(() => server.close());
  const call = (path, opts) => fetch(`http://127.0.0.1:${server.address().port}${path}`, opts);
  assert.match(await (await call('/')).text(), /Entrar como propietario/);
  const start = await call('/owner/acceso', { redirect: 'manual' });
  assert.equal(start.status, 302);
  const redirect = new URL(start.headers.get('location'));
  assert.equal(redirect.origin, 'https://app.vibekit.bot');
  assert.equal(redirect.searchParams.get('return_to'), `${origin}/vk-owner`);
  challenge = redirect.searchParams.get('code_challenge');
  const verifierCookie = start.headers.get('set-cookie').split(';')[0];
  assert.match(start.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const finish = (code, from, cookie = verifierCookie) => call('/api/owner/session', { method: 'POST', headers: { origin: from, cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
  assert.equal((await finish('test-owner', 'https://otro.example')).status, 403);
  assert.equal((await finish('test-owner', origin, '')).status, 401);
  assert.equal((await finish('test-visitor', origin)).status, 403);
  const approved = await finish('test-owner', origin);
  assert.equal(approved.status, 200);
  const ownerCookie = approved.headers.getSetCookie().find((c) => c.startsWith('__Host-fred-owner=')).split(';')[0];
  assert.equal((await call('/api/codigo', { method: 'POST', headers: { origin } })).status, 401);
  assert.equal((await call('/api/codigo', { method: 'POST', headers: { origin: 'https://otro.example', cookie: ownerCookie } })).status, 403);
  assert.equal(asked, 0);
  const invalid = await call('/api/codigo', { method: 'POST', headers: { origin, cookie: ownerCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: 'abc' }) });
  assert.equal(invalid.status, 400);
  assert.equal(asked, 0);
  const code = await call('/api/codigo', { method: 'POST', headers: { origin, cookie: ownerCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: '+39 392 748 3420' }) });
  assert.equal(code.status, 200);
  assert.equal((await code.json()).phone, '393927483420');
  assert.equal((await call('/api/estado')).status, 401);
  assert.equal((await call('/api/estado', { headers: { cookie: ownerCookie } })).status, 200);
  assert.equal(asked, 1);
});
