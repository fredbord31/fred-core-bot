import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { startWeb } from '../src/web.js';

test('el código solo se entrega con la clave correcta', async (t) => {
  let asked = 0;
  const server = startWeb({
    port: 0, keyHash: crypto.createHash('sha256').update('clave').digest('hex'),
    getState: () => ({ status: 'idle', code: asked ? { code: 'ABCD-1234' } : null }), requestCode: async () => { asked += 1; },
  });
  await once(server, 'listening');
  t.after(() => server.close());
  const call = (path, method, key) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: key ? { 'x-link-key': key } : {} });
  assert.equal((await call('/api/codigo', 'POST')).status, 401);
  assert.equal((await call('/api/codigo', 'POST', 'otra')).status, 401);
  assert.equal((await call('/api/estado', 'GET')).status, 401);
  assert.equal(asked, 0);
  assert.equal((await (await call('/api/codigo', 'POST', 'clave')).json()).code.code, 'ABCD-1234');
  assert.deepEqual(await (await call('/health', 'GET')).json(), { ok: true, whatsapp: 'idle' });
});
