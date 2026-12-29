import test from 'node:test';
import assert from 'node:assert/strict';
import { createPairing, PairingError } from '../src/lib/pairing.js';

test('reutiliza el código vigente y pide otro al caducar', async () => {
  let t = 0; let calls = 0;
  const p = createPairing({ now: () => t, ttlMs: 1000 });
  const get = async () => { calls += 1; return 'ABCD1234'; };
  assert.equal((await p.request(get)).code, 'ABCD-1234');
  await p.request(get);
  assert.equal(calls, 1);
  t = 1001;
  assert.equal(p.current(), null);
  await p.request(get);
  assert.equal(calls, 2);
});

test('dos peticiones a la vez generan un solo código', async () => {
  let calls = 0;
  const p = createPairing();
  const get = async () => { calls += 1; await new Promise((r) => setTimeout(r, 5)); return 'ABCD1234'; };
  await Promise.all([p.request(get), p.request(get)]);
  assert.equal(calls, 1);
});

test('si WhatsApp limita, no insiste hasta que pase la espera', async () => {
  let t = 0; let calls = 0;
  const p = createPairing({ now: () => t, limitedWaitMs: 500 });
  const get = async () => { calls += 1; throw new Error('rate-overlimit'); };
  await assert.rejects(p.request(get), (e) => e instanceof PairingError && e.retryAt === 500);
  await assert.rejects(p.request(get), PairingError);
  assert.equal(calls, 1);
  t = 501;
  await assert.rejects(p.request(get));
  assert.equal(calls, 2);
});
