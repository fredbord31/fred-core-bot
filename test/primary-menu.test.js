import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrimaryRole, canChangePrimary } from '../src/lib/primary.js';
import { verifiedSenderPhone, learnLid } from '../src/lib/lid.js';
import { buildMenu, MENU_FRAMES, nextMenuStyle } from '../src/lib/menu.js';

const owner = '34600000001';
const other = '34600000002';
const dm = { remoteJid: `${owner}@s.whatsapp.net` };

test('la cuenta que aloja el bot principal no hereda los permisos de Fred', () => {
  const receivingBot = { id: `${other}:2@s.whatsapp.net` };
  assert.equal(canChangePrimary(verifiedSenderPhone(dm, receivingBot), owner), true);
  assert.equal(canChangePrimary(verifiedSenderPhone({ ...dm, fromMe: true }, receivingBot), owner), false);
  assert.equal(canChangePrimary(verifiedSenderPhone({ ...dm, fromMe: true }, { id: `${owner}:2@s.whatsapp.net` }), owner), true);
});

test('un ID oculto sin resolver no autoriza; reconoce el ID resuelto por WhatsApp', () => {
  assert.equal(canChangePrimary(verifiedSenderPhone({ remoteJid: `${owner}@lid` }), owner), false);
  assert.equal(verifiedSenderPhone({ remoteJid: '111@g.us' }), '');
  const lid = '193451@lid';
  learnLid(lid, dm.remoteJid);
  assert.equal(canChangePrimary(verifiedSenderPhone({ remoteJid: lid }), owner), true);
  assert.equal(canChangePrimary(verifiedSenderPhone({ remoteJid: '111@g.us', participant: lid }), owner), true);
});

const online = (phone) => ({ phone, linked: true, status: 'online', session: Symbol(phone) });

test('promueve un subbot en línea, conserva ambas sesiones y restaura el rol guardado', async () => {
  const first = online(owner), second = online(other);
  const oldSession = first.session, newSession = second.session;
  const bots = new Map([[owner, first], [other, second]]);
  const findBot = (phone) => bots.get(phone);
  let savedPhone;
  const persist = async (phone) => { savedPhone = phone; };
  const role = createPrimaryRole({ initial: first, findBot, persist });
  assert.equal(role.current(), first);
  assert.equal(await role.promote(other), 'changed');
  assert.equal(await role.promote(other), 'unchanged');
  assert.equal(role.current(), second);
  assert.equal(first.session, oldSession);
  assert.equal(second.session, newSession);
  const reopened = createPrimaryRole({ initial: first, savedPhone, findBot, persist });
  assert.equal(reopened.current(), second);
  assert.equal(await reopened.promote(owner), 'changed');
  assert.equal(reopened.current(), first);
});

test('no cambia de principal si el destino no está en línea o no se puede guardar', async () => {
  const first = online(owner), second = { ...online(other), status: 'idle' };
  const role = createPrimaryRole({ initial: first, findBot: (phone) => phone === other ? second : undefined, persist: async () => { throw new Error('disco'); } });
  assert.equal(await role.promote(other), 'offline');
  assert.equal(await role.promote('34600000003'), 'offline');
  second.status = 'online';
  await assert.rejects(role.promote(other), /disco/);
  assert.equal(role.current(), first);
  assert.equal(second.promoting, false);
});

test('el menú rota seis encabezados distintos y no repite el anterior al volver al principio', () => {
  let style;
  const headings = new Set();
  for (let i = 0; i < 6; i++) {
    style = nextMenuStyle(style);
    const { heading, text } = buildMenu({ p: '#', catalog: [['Dueño', '', [['principal', 'Elegir bot']]]], isListed: () => true, styleName: style });
    headings.add(heading);
    assert.match(text, /#principal/);
    assert.ok(heading.length < 900);
  }
  assert.equal(headings.size, Object.keys(MENU_FRAMES).length);
  assert.equal(nextMenuStyle(style), nextMenuStyle());
  assert.notEqual(nextMenuStyle(style), style);
});
