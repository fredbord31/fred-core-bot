import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandRegistry } from '../src/commands/index.js';
import { parseBirthday, recordProfileUse, profileCommands } from '../src/commands/profile.js';
import { updateGroupMember } from '../src/lib/h.js';
import { CATALOG } from '../src/commands/meta.js';

function fixture() {
  const sent = [];
  const number = '34910000001';
  const ctx = { jid: `${number}@s.whatsapp.net`, args: [], msg: { message: {} }, db: { users: {} },
    senderNum: number, verifiedSender: number, userName: 'Prueba', saveDB: async () => {},
    sock: { sendMessage: async (_, content) => sent.push(content) } };
  return { sent, ctx, number };
}

test('los comandos confidenciales solo se ejecutan con permisos de dueño', async () => {
  const { ctx, sent } = fixture();
  const registry = createCommandRegistry();
  for (const cmd of ['auditowner', 'bots', 'syncidentity', 'dbbackup', 'setowner', 'broadcast']) {
    assert.equal(registry.isOwnerOnly(cmd), true);
    await registry.run(cmd, { ...ctx, isOwner: false });
    assert.match(sent.at(-1).text, /Solo el dueño/);
  }
  await registry.run('auditowner', { ...ctx, isOwner: true, ownerNum: ctx.senderNum, db: { owners: ['otro'] } });
  assert.match(sent.at(-1).text, /DUEÑO ÚNICO/);
  assert.doesNotMatch(sent.at(-1).text, /otro/);
  await registry.run('profile', ctx);
  assert.match(sent.at(-1).text, /PERFIL DE Prueba/);
});

test('valida las fechas reales y guarda solo día y mes', async () => {
  const day = new Date('2026-12-29T00:00:00Z');
  assert.equal(parseBirthday('29/02/00', day), '29/02/2000');
  assert.equal(parseBirthday('31/04/01', day), null);
  assert.equal(parseBirthday('00/00/00', day), null);
  const { ctx, sent, number } = fixture();
  await profileCommands.sethbirt({ ...ctx, args: ['09/04/00'] });
  assert.equal(ctx.db.users[number].birthday, '09/04');
  await profileCommands.sethbirt({ ...ctx, verifiedSender: '', args: ['quitar'] });
  assert.equal(ctx.db.users[number].birthday, '09/04');
  await profileCommands.sethbirt({ ...ctx, args: ['quitar'] });
  assert.equal(ctx.db.users[number].birthday, undefined);
  assert.match(sent.at(-1).text, /eliminado/);
});

test('el perfil refleja nivel, monedas y estado; el XP no sube con spam', async () => {
  const { ctx, sent, number } = fixture();
  for (let i = 1; i <= 10; i++) {
    await recordProfileUse(ctx, i * 30_000);
    await recordProfileUse(ctx, i * 30_000 + 1);
  }
  const u = ctx.db.users[number];
  u.partner = 'example'; u.coins = 12;
  await profileCommands.profile(ctx);
  assert.match(sent.at(-1).text, /Nivel: \*2\*/);
  assert.match(sent.at(-1).text, /Monedas: 12/);
  assert.match(sent.at(-1).text, /Casado/);
  assert.equal(u.activity.messages, 10);
  await profileCommands.setprofilebanner({ ...ctx, args: ['aleatorio'] });
  assert.equal(u.profileBanner, 'anime');
  await profileCommands.setprofilebanner({ ...ctx, args: ['quitar'] });
  assert.equal(u.profileBanner, undefined);
});

test('no intenta ascender sin permisos ni confirma un cambio que WhatsApp rechaza', async () => {
  const { ctx, sent } = fixture();
  const bot = { id: '34910000002@s.whatsapp.net', admin: null };
  const member = { id: '100234@lid', phoneNumber: '34910000003@s.whatsapp.net' };
  let calls = 0;
  ctx.sock.user = bot;
  ctx.sock.groupMetadata = async () => ({ participants: [bot, member] });
  ctx.sock.groupParticipantsUpdate = async (_, targets) => { calls++; assert.deepEqual(targets, [member.id]); return [{ status: calls === 1 ? '403' : '200' }]; };
  assert.equal(await updateGroupMember(ctx, member.phoneNumber, 'promote'), false);
  assert.match(sent.at(-1).text, /permisos de admin al bot/);
  assert.equal(calls, 0);
  bot.admin = 'admin';
  assert.equal(await updateGroupMember(ctx, member.phoneNumber, 'promote'), false);
  assert.match(sent.at(-1).text, /no confirmó/);
  assert.equal(await updateGroupMember(ctx, member.phoneNumber, 'promote'), true);
});

test('los comandos anunciados existen o los procesa el bot directamente', () => {
  const registry = createCommandRegistry();
  const direct = ['yoowner', 'adminme', 'subbot', 'code', 'principal', 'primary', 'menu', 'menu2', 'help'];
  for (const [, , commands] of CATALOG) for (const [cmd] of commands) assert.ok(registry.has(cmd) || direct.includes(cmd), cmd);
});
