import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandRegistry } from '../src/commands/index.js';
import { UTILITY_PACK_CATALOG } from '../src/commands/utility-pack.js';
import { rpgCommands } from '../src/commands/rpg.js';
import { addExperience, progressForUser, setLevel, totalXpForLevel, xpToNextLevel } from '../src/lib/progression.js';

test('la curva de XP exige progresivamente más experiencia y conserva niveles antiguos', () => {
  const legacy = { activity: { xp: 650 } };
  const before = progressForUser(legacy);
  assert.equal(before.level, 7);
  assert.equal(before.neededXp, 400);
  assert.equal(legacy.activity.xpCurveVersion, 2);

  const u = {};
  setLevel(u, 7);
  assert.equal(progressForUser(u).xp, totalXpForLevel(7));
  assert.equal(xpToNextLevel(7), 400);
  assert.equal(addExperience(u, 400).level, 8);
  assert.equal(xpToNextLevel(8), 450);
});

test('los cien comandos nuevos están registrados con funciones', () => {
  const registry = createCommandRegistry();
  assert.equal(UTILITY_PACK_CATALOG.length, 100);
  assert.equal(new Set(UTILITY_PACK_CATALOG.map(([name]) => name)).size, 100);
  for (const [name] of UTILITY_PACK_CATALOG) assert.ok(registry.has(name), name);
});

test('los cien comandos responden de forma segura cuando faltan argumentos', async () => {
  const registry = createCommandRegistry();
  const messages = [];
  const ctx = {
    args: [],
    jid: 'chat@s.whatsapp.net',
    sock: { sendMessage: async (_jid, content) => messages.push(content.text) },
    msg: {},
  };
  for (const [name] of UTILITY_PACK_CATALOG) {
    await registry.run(name, ctx);
    assert.equal(typeof messages.at(-1), 'string', name);
    assert.ok(messages.at(-1).length > 0, name);
  }
});

test('boss y mazmorra exigen nivel 7 y el boss acepta combate por comandos', async () => {
  const sent = [];
  const ctx = {
    args: [],
    jid: 'group@g.us',
    senderNum: '123',
    db: { users: { 123: { coins: 500, activity: { xp: totalXpForLevel(6), xpCurveVersion: 2 } } } },
    saveDB: async () => {},
    sock: { sendMessage: async (_jid, content) => sent.push(content.text) },
    msg: {},
  };
  await rpgCommands.mazmorra(ctx);
  assert.match(sent.at(-1), /Necesitas nivel 7/);
  ctx.db.users[123].activity.xp = totalXpForLevel(7);
  await rpgCommands.boss(ctx);
  assert.match(sent.at(-1), /JEFE FINAL/);
  await rpgCommands.atacar(ctx);
  assert.match(sent.at(-1), /daño|Victoria|PV/i);
});
