import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion,
  Browsers, downloadMediaMessage, makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadDB, saveDB } from './db.js';
import { createCommandRegistry } from './commands/index.js';
import { recordProfileUse } from './commands/profile.js';
import { updateGroupMember, mentionsIn } from './lib/h.js';
import { CATALOG, DESCRIPTIONS, FIND_CMD, HELP_EXAMPLES, NOPREFIX, SHORTCUTS } from './commands/meta.js';
import { buildCategory, MENU_FRAMES, nextMenuStyle } from './lib/menu.js';
import { sendAnimatedMenu } from './lib/menu-banner.js';
import { createPairing, PairingError } from './lib/pairing.js';
import { learnLid, learnParticipants, normNum, resolveLids, verifiedPhone, verifiedSenderPhone } from './lib/lid.js';
import { canChangePrimary, createPrimaryRole } from './lib/primary.js';
import { ytDlpBin } from './lib/downloaders.js';
import { handleCode } from './lib/code-command.js';
import { groupResponder, handlePrimary } from './lib/group-primary.js';
import { menu2Text } from './menu2-page.js';
import { startWeb } from './web.js';
import { MAIN_AUTH, SUBBOTS_DIR, subbotAuth } from './paths.js';

// Fred conserva sus permisos aunque el bot principal use otro número.
export const SUPER_OWNER = '393927483420';
// Dueños con comandos de dueño (Fred y su amiga). Solo Fred puede cambiar el bot principal.
export const OWNER_NUMBERS = [SUPER_OWNER, '5492964608990'];
const BASE_PREFIXES = [...new Set([process.env.BOT_PREFIX || '.', '.', '#'])];
// Número inicial de la página de vinculación (independiente del dueño).
const PAIRING_PHONE = (process.env.PAIRING_PHONE || SUPER_OWNER).replace(/\D/g, '') || SUPER_OWNER;
const strip = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const db = await loadDB();
for (const k of ['vips', 'bannedUsers']) db[k] ??= [];
db.users ??= {}; db.groups ??= {};
const registry = createCommandRegistry();
const startTime = Date.now();
const prefixes = () => (db.prefix ? [db.prefix, ...BASE_PREFIXES] : BASE_PREFIXES);
const menuStyles = new Map(); // chat -> último diseño mostrado, compartido entre bots

const isListed = (c) => registry.has(c) || ['subbot','code','adminme','menu','menu2','help','yoowner','principal'].includes(c);

function findCategory(q, p) {
  const cat = CATALOG.find(([n]) => strip(n).startsWith(q) || strip(n).split(/\W+/).some((w) => w && w === q));
  if (!cat) return null;
  const [name, emoji, cmds] = cat;
  return buildCategory({ p, name, emoji, cmds, isListed });
}

async function sendMenu(sock, jid, m, p, args = [], info = {}) {
  const q = strip(args[0] || '');
  if (q && q !== 'completo' && !Object.hasOwn(MENU_FRAMES, q)) {
    const t = findCategory(q, p);
    await sock.sendMessage(jid, { text: t || `❌ No hay categoría *${q}*.\nCategorías: ${CATALOG.map(([n]) => n.toLowerCase()).join(' · ')}\nUsa *${p}menu* para el menú completo.` }, { quoted: m });
    return;
  }
  const styleName = Object.hasOwn(MENU_FRAMES, q) ? q : nextMenuStyle(menuStyles.get(jid));
  menuStyles.set(jid, styleName);
  if (menuStyles.size > 2000) menuStyles.delete(menuStyles.keys().next().value);
  const menu = { p, catalog: CATALOG, isListed, userName: info.userName, startTime, isOwner: info.isSuperOwner, styleName };
  await sendAnimatedMenu({ sock, jid, msg: m }, menu);
}

function helpFor(cmd, p) {
  const d = FIND_CMD[cmd] || DESCRIPTIONS[cmd];
  if (!d) return `❌ No conozco *${cmd}*.\nEscribe *${p}menu* para ver todos los comandos, o *${p}help play* por ejemplo.`;
  const cat = CATALOG.find(([, , cmds]) => cmds.some(([c]) => c === cmd));
  const ex = HELP_EXAMPLES[cmd] ? `\n\n📌 *Ejemplo de uso:*\n${HELP_EXAMPLES[cmd]}` : '';
  return `📖 *${p}${cmd}*${cat ? `  ·  ${cat[1]} ${cat[0]}` : ''}\n${d}${ex}\n\n💡 Escribe *${p}menu* para volver al menú.`;
}

const spam = new Map();
const BAD_WORDS = /\b(put[oa]s?|mierda|pendej[oa]s?|idiota|imb[eé]cil|estupid[oa]|cabr[oó]n|malparid[oa]|hijueputa|fuck|bitch|shit)\b/i;

async function enforce(sock, m, jid, num, body, isAdminFn, isSuperFn) {
  const g = db.groups[jid];
  if (!g || isSuperFn()) return false;
  const del = () => sock.sendMessage(jid, { delete: m.key }).catch(() => {});
  if (g.muted?.[num] && num !== SUPER_OWNER) {
    const ok = await sock.sendMessage(jid, { delete: m.key }).then(() => true).catch(() => false);
    if (!ok) await sock.sendMessage(jid, { text: `⚠️ No pude borrar el mensaje de @${num}. Hazme admin del grupo para que funcione el silencio.`, mentions: [`${num}@s.whatsapp.net`] }).catch(() => {});
    return true;
  }
  if (g.antilink && /chat\.whatsapp\.com\/[A-Za-z0-9]+/i.test(body) && !(await isAdminFn())) {
    await del(); await sock.sendMessage(jid, { text: `🔗 @${num} no se permiten enlaces de grupos.`, mentions: [`${num}@s.whatsapp.net`] }); return true;
  }
  if (g.antitoxic && BAD_WORDS.test(body) && !(await isAdminFn())) {
    await del(); await sock.sendMessage(jid, { text: `🧼 @${num} cuida tu lenguaje.`, mentions: [`${num}@s.whatsapp.net`] }); return true;
  }
  if (g.antispam && !(await isAdminFn())) {
    const k = jid + num; const now = Date.now();
    const arr = (spam.get(k) || []).filter((t) => now - t < 8000); arr.push(now); spam.set(k, arr);
    if (arr.length >= 6) { spam.delete(k); await sock.groupParticipantsUpdate(jid, [`${num}@s.whatsapp.net`], 'remove').catch(() => {}); await sock.sendMessage(jid, { text: `🚫 @${num} expulsado por spam.`, mentions: [`${num}@s.whatsapp.net`] }); return true; }
  }
  return false;
}

async function handleMessage(bot, sock, m) {
  const receivedAt = Date.now();
  if (!m?.message) return;
  const jid = m.key.remoteJid;
  if (!jid || jid === 'status@broadcast') return;
  const inGroup = jid.endsWith('@g.us');
  // Baileys 7: si WhatsApp manda un ID oculto (@lid), participantAlt/remoteJidAlt trae el número real
  const rawParticipant = (inGroup ? (m.key.participantAlt || m.key.participant) : (m.key.remoteJidAlt || jid)) || jid;
  const fromMe = !!m.key.fromMe;
  learnLid(m.key.participant, m.key.participantAlt);
  learnLid(jid, m.key.remoteJidAlt);
  if (inGroup) await groupMeta(sock, jid).catch(() => null); // aprende los números de los IDs ocultos
  learnLid(sock.user?.id, sock.user?.lid);
  await resolveLids(sock, [m.key.participant, m.key.participantAlt, jid, m.key.remoteJidAlt, sock.user?.id, sock.user?.lid]);
  const verifiedSender = verifiedSenderPhone(m.key, sock.user);
  const num = verifiedSender || normNum(fromMe ? sock.user?.id : rawParticipant);
  const msg = m.message.ephemeralMessage?.message || m.message.viewOnceMessage?.message || m.message.viewOnceMessageV2?.message || m.message;
  m.message = msg;
  const body = msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption || msg.videoMessage?.caption || '';
  const ctxInfo = Object.values(msg).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;
  const quotedText = ctxInfo?.quotedMessage?.conversation || ctxInfo?.quotedMessage?.extendedTextMessage?.text || '';
  const userName = m.pushName || '';
  if (ctxInfo) await resolveLids(sock, [ctxInfo.participant, ...(ctxInfo.mentionedJid || [])]);

  const isFred = canChangePrimary(verifiedSender, SUPER_OWNER);
  const isSuperOwner = isFred;
  const isOwner = !!verifiedSender && (OWNER_NUMBERS.includes(verifiedSender) || (db.extraOwners || []).includes(verifiedSender));
  let adminCache = null;
  const isAdminFn = async () => {
    if (isOwner || isSuperOwner) return true;
    if (adminCache === null) {
      const meta = await sock.groupMetadata(jid).catch(() => null);
      adminCache = !!meta?.participants.some((p) => p.admin && (normNum(p.id) === num || normNum(p.phoneNumber || '') === num || normNum(p.id) === SUPER_OWNER && num === SUPER_OWNER));
    }
    return adminCache;
  };
  const isSuperFn = () => isSuperOwner;

  if (inGroup) {
    const chosen = db.groups[jid]?.primaryBot;
    const word = prefixes().find((x) => body.startsWith(x));
    const [first, ...rest] = word ? body.slice(word.length).trim().split(/\s+/) : [];
    const isPrimaryCmd = strip(first || '') === 'primary';
    if (chosen || isPrimaryCmd) {
      const present = await botsIn(sock, jid);
      if (isPrimaryCmd) {
        const mentioned = ctxInfo?.mentionedJid?.[0] || ctxInfo?.participant;
        await handlePrimary({
          me: bot.phone, arg: rest.join(' '), mention: mentioned ? normNum(mentioned) : '', present,
          mainPhone: primaryRole.current().phone, group: (db.groups[jid] ??= {}), isAdmin: isAdminFn,
          say: (t) => sock.sendMessage(jid, { text: t, mentions: mentionsIn(t) }, { quoted: m }), save: () => saveDB(db), prefix: word,
        });
        return;
      }
      // los demás bots no responden ni moderan en este grupo
      // si no se pudo leer el grupo (lista vacía), no se silencia a nadie
      const responder = groupResponder(chosen, present, primaryRole.current().phone);
      if (responder && responder !== bot.phone) return;
    }
  }

  if (inGroup && !fromMe) {
    const g = (db.groups[jid] ??= {});
    (g.seen ??= {})[num] = Date.now();
    if (g.antiviewonce && (m.message.imageMessage?.viewOnce || m.message.videoMessage?.viewOnce)) {
      try {
        const buf = await downloadMediaMessage(m, 'buffer', {});
        const isImg = !!m.message.imageMessage;
        await sock.sendMessage(jid, isImg ? { image: buf, caption: `👁️ Una sola vista de @${num}`, mentions: [`${num}@s.whatsapp.net`] } : { video: buf, caption: `👁️ Una sola vista de @${num}`, mentions: [`${num}@s.whatsapp.net`] });
      } catch {}
    }
    if (await enforce(sock, m, jid, num, body || '', isAdminFn, isSuperFn)) return;
  }

  let cmd, args, p = BASE_PREFIXES[0];
  const used = prefixes().find((x) => body.startsWith(x));
  if (used) {
    p = used;
    const [raw, ...rest] = body.slice(used.length).trim().split(/\s+/);
    cmd = strip(raw || ''); args = rest;
  } else if (body && NOPREFIX.map(strip).includes(strip(body.trim()))) {
    cmd = strip(body.trim()); args = [];
  } else return;
  if (!cmd) return;
  if (SHORTCUTS[cmd]) cmd = SHORTCUTS[cmd];

  if (db.bannedUsers.includes(num) && !isSuperOwner) return;
  if (db.maintenance && !isSuperOwner) return;
  if (inGroup) {
    const g = db.groups[jid] || {};
    if (g.banned?.includes(num) && !isSuperOwner) return;
    if ((g.modoadmin || g.lockcmds) && !isSuperOwner && !(await isAdminFn())) return;
  }

  if ((['adminme', 'subbot', 'principal'].includes(cmd) || registry.isOwnerOnly(cmd)) && !isOwner) {
    await sock.sendMessage(jid, { text: '⛔ Solo el dueño del bot puede usar ese comando.' }, { quoted: m }); return;
  }
  if (cmd === 'menu') { await sendMenu(sock, jid, m, p, args, { userName, isSuperOwner }); return; }
  if (cmd === 'menu2') { await sock.sendMessage(jid, { text: menu2Text(args.join(' ')) }, { quoted: m }); return; }
  if (cmd === 'help') {
    const q = strip(args[0] || '').replace(/^[.#]/, '');
    if (!q) { await sendMenu(sock, jid, m, p, [], { userName, isSuperOwner }); return; }
    const real = SHORTCUTS[q] || q;
    await sock.sendMessage(jid, { text: helpFor(real, p) }, { quoted: m }); return;
  }
  if (cmd === 'yoowner') {
    const txt = isSuperOwner
      ? `👑 *SUPER OWNER ACREDITADO*\n🤖 Este bot: +${bot.phone} (${bot === primaryRole.current() ? 'principal' : 'subbot'})\nTienes acceso a todos los comandos de propietario.${isFred ? ` Solo tú puedes usar *${p}principal*.` : ''}`
      : isOwner ? '🛡️ *OWNER*' : '👤 *USUARIO*';
    await sock.sendMessage(jid, { text: txt }, { quoted: m }); return;
  }
  if (cmd === 'principal') {
    const say = (text) => sock.sendMessage(jid, { text }, { quoted: m });
    if (!isFred) { await say('⛔ Solo Fred puede cambiar el bot principal.'); return; }
    if (inGroup) { await say('Envíame este comando por privado.'); return; }
    if (!args.length) { await say(`👑 Bot principal: +${primaryRole.current().phone}.\nPara cambiarlo: *${p}principal número* (con código de país).`); return; }
    const phone = normalizePhone(args.join(' '));
    if (!phone) { await say(`Uso: *${p}principal número* (con código de país).`); return; }
    let outcome;
    try {
      outcome = await primaryRole.promote(phone);
    } catch (e) {
      console.error('No pude guardar el bot principal:', e.message);
      await say('❌ No pude guardar el cambio. El bot principal no ha cambiado.');
      return;
    }
    await say(outcome === 'offline' ? '❌ Ese número debe estar vinculado y en línea. Usa #bots para ver los conectados.'
      : outcome === 'unchanged' ? `👑 +${phone} ya es el bot principal.`
      : `✅ +${phone} es el bot principal. El anterior queda como subbot sin perder su sesión.`);
    return;
  }
  if (cmd === 'adminme') {
    if (!inGroup) { await sock.sendMessage(jid, { text: 'Usa #adminme dentro de un grupo.' }, { quoted: m }); return; }
    const ctx = { sock, jid, msg: m };
    if (await updateGroupMember(ctx, `${verifiedSender}@s.whatsapp.net`, 'promote')) {
      await sock.sendMessage(jid, { text: '👑 Ya eres admin.' }, { quoted: m });
    }
    return;
  }
  if (cmd === 'subbot' || cmd === 'code') {
    const say = (t) => sock.sendMessage(jid, { text: t }, { quoted: m });
    if (cmd === 'subbot' && !isOwner) { await say('⛔ Solo el dueño del bot.'); return; }
    // #code es siempre para quien lo escribe; solo #subbot (dueño) admite otro número
    const typed = cmd === 'subbot' && args.length ? normalizePhone(args.join(' ')) : null;
    await handleCode({
      sender: verifiedSender, typed, isOwner, say, prefix: p, findBot, getSubbot, requestCode,
      activeSubbots: () => [...subbots.values()].filter((b) => b.linked || b.sock).length,
    });
    return;
  }
  if (!registry.has(cmd)) return;

  try {
    const ctx = { sock, jid, msg: m, args, quotedText, senderNum: num, verifiedSender, userName, ownerNum: SUPER_OWNER, isOwner, isSuperOwner, normNum, db, saveDB, startTime, receivedAt, listBots, stopSubbot, botPhone: bot.phone, isPrimaryBot: bot === primaryRole.current() };
    const progress = recordProfileUse(ctx).catch((e) => console.warn('No pude guardar el progreso:', e.message));
    try { await registry.run(cmd, ctx); } finally { await progress; }
  } catch (e) {
    console.error(`Error en ${p}${cmd}:`, e?.message || e);
    const detail = inGroup && /forbidden|not.authorized|not.allowed/i.test(e?.message || '') ? 'WhatsApp rechazó la acción. Comprueba que el bot sea administrador del grupo y que WhatsApp permita hacer ese cambio.' : 'No se pudo completar la acción. Prueba de nuevo o avisa al dueño con ' + p + 'report.';
    await sock.sendMessage(jid, { text: `❌ *${p}${cmd}*: ${detail}` }, { quoted: m });
  }
}

// ---------- conexiones con WhatsApp ----------
const silent = pino({ level: 'silent' });
const GROUP_TTL = 5 * 60000;
const groupCache = new Map(); // jid -> { meta, at }
async function groupMeta(sock, jid) {
  const hit = groupCache.get(jid);
  if (hit && Date.now() - hit.at < GROUP_TTL) return hit.meta;
  const meta = await sock.groupMetadata(jid);
  learnParticipants(meta?.participants);
  groupCache.set(jid, { meta, at: Date.now() });
  return meta;
}

const normalizePhone = (value) => {
  if (!/^\+?[\d\s()-]+$/.test(value)) return '';
  const phone = value.replace(/\D/g, '');
  return /^[1-9]\d{7,14}$/.test(phone) ? phone : '';
};
const newBot = (dir, phone) => ({ dir, phone, sock: null, ready: null, status: 'idle', linked: false, retries: 0, stopped: false, pairing: createPairing() });
const readCreds = (dir) => fs.readFile(path.join(dir, 'creds.json'), 'utf8').then(JSON.parse).catch(() => null);
const initialCreds = await readCreds(MAIN_AUTH);
const initialPhone = verifiedPhone(initialCreds?.me?.id) || PAIRING_PHONE;
const initialBot = newBot(MAIN_AUTH, initialPhone);
const subbots = new Map(); // número -> bot; no cambia el directorio al promoverlo
const getSubbot = (phone) => {
  if (!subbots.has(phone)) subbots.set(phone, newBot(subbotAuth(phone), phone));
  return subbots.get(phone);
};
const findBot = (phone) => phone === initialBot.phone ? initialBot : subbots.get(phone);
for (const phone of await fs.readdir(SUBBOTS_DIR).catch(() => [])) {
  if (/^\d+$/.test(phone) && phone !== initialBot.phone) getSubbot(phone);
}
if (normalizePhone(db.pendingPrimaryPhone)) {
  db.pendingPrimaryPhone = normalizePhone(db.pendingPrimaryPhone);
  if (db.pendingPrimaryPhone !== initialBot.phone) getSubbot(db.pendingPrimaryPhone);
} else delete db.pendingPrimaryPhone;
const primaryRole = createPrimaryRole({ initial: initialBot, savedPhone: db.primaryBotPhone, findBot,
  async persist(phone) {
    const previous = db.primaryBotPhone;
    db.primaryBotPhone = phone;
    try { await saveDB(db); } catch (e) { db.primaryBotPhone = previous; throw e; }
  },
});
async function setPendingPrimaryPhone(phone) {
  const previous = db.pendingPrimaryPhone;
  if (phone) db.pendingPrimaryPhone = phone;
  else delete db.pendingPrimaryPhone;
  try { await saveDB(db); } catch (e) {
    if (previous) db.pendingPrimaryPhone = previous;
    else delete db.pendingPrimaryPhone;
    throw e;
  }
}
const allBots = () => [initialBot, ...subbots.values()];
// Bots conectados que participan en un grupo
async function botsIn(sock, jid) {
  const meta = await groupMeta(sock, jid).catch(() => null);
  const members = new Set((meta?.participants || []).map((p) => normNum(p.phoneNumber || p.id)));
  return allBots().filter((b) => b.status === 'online' && !b.removing && members.has(b.phone)).map((b) => b.phone);
}
const listBots = () => allBots().filter((b) => b.status === 'online' && !b.removing).map((b) => ({ number: b.phone, main: b === primaryRole.current() })).sort((a, b) => Number(b.main) - Number(a.main));
async function stopSubbot(phone) {
  const bot = findBot(phone);
  if (!bot || bot.removing) return 'missing';
  if (bot === initialBot || bot === primaryRole.current() || bot.promoting) return 'protected';
  bot.removing = true;
  bot.stopped = true;
  try {
    await bot.sock?.logout().catch(() => {});
    await fs.rm(bot.dir, { recursive: true, force: true });
    subbots.delete(phone);
  } finally {
    bot.removing = false;
  }
}

const withTimeout = (promise, ms, message) => {
  let t;
  return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(new PairingError(message)), ms); })]).finally(() => clearTimeout(t));
};

// Pide un código. Sin vincular, el bot no mantiene conexión: se abre aquí, solo cuando hace falta.
function requestCode(bot) {
  if (bot.linked) return Promise.reject(new PairingError('Este número ya está vinculado.'));
  return bot.pairing.request(async () => {
    if (!bot.sock) await openSocket(bot);
    await withTimeout(bot.ready, 30000, 'WhatsApp no respondió a tiempo. Vuelve a intentarlo.');
    return bot.sock.requestPairingCode(bot.phone);
  });
}

async function requestPrimaryCode(phone) {
  const bot = findBot(phone) || getSubbot(phone);
  if (bot.removing) throw new PairingError('Espera a que termine de borrarse la sesión antes de vincularla de nuevo.');
  if (bot.linked && bot.status === 'online') {
    const outcome = await primaryRole.promote(phone);
    if (outcome === 'offline') throw new PairingError('Ese número debe estar vinculado y en línea.');
    await setPendingPrimaryPhone(null);
    return;
  }
  const previousPending = db.pendingPrimaryPhone;
  await setPendingPrimaryPhone(phone);
  try {
    if (!bot.linked) await requestCode(bot);
  } catch (e) {
    if (db.pendingPrimaryPhone === phone) {
      const restore = previousPending !== primaryRole.current().phone ? previousPending : null;
      await setPendingPrimaryPhone(restore);
    }
    throw e;
  }
}

function reconnect(bot) {
  const wait = Math.min(60000, 3000 * 2 ** bot.retries);
  bot.retries += 1;
  setTimeout(() => {
    if (bot.stopped || bot.sock) return;
    openSocket(bot).catch((e) => { console.error(`No pude conectar +${bot.phone}:`, e.message); reconnect(bot); });
  }, wait);
}

async function openSocket(bot) {
  const { state, saveCreds } = await useMultiFileAuthState(bot.dir);
  const isLinked = () => !!(state.creds.registered || state.creds.account);
  bot.linked = isLinked();
  bot.status = 'connecting';
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version, auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, silent) },
    logger: silent, browser: Browsers.macOS('Chrome'), markOnlineOnConnect: true, qrTimeout: 60000,
    cachedGroupMetadata: async (jid) => { const c = groupCache.get(jid); return c && Date.now() - c.at < GROUP_TTL ? c.meta : undefined; },
  });
  bot.sock = sock;
  let markReady; let failReady;
  bot.ready = new Promise((res, rej) => { markReady = res; failReady = rej; });
  bot.ready.catch(() => {});
  sock.ev.on('creds.update', async () => {
    try { await saveCreds(); bot.linked = isLinked(); } catch (e) { console.error('No pude guardar la sesión:', e.message); }
  });
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (bot.sock !== sock) return;
    if (qr) markReady(); // WhatsApp ya acepta pedir el código
    if (connection === 'open') {
      bot.status = 'online'; bot.linked = true; bot.retries = 0; bot.pairing.clear();
      console.log(`✅ ONLINE: ${bot === primaryRole.current() ? 'BOT PRINCIPAL' : 'SUBBOT'} +${bot.phone}`);
      if (db.pendingPrimaryPhone === bot.phone) {
        try {
          const outcome = await primaryRole.promote(bot.phone);
          if (outcome !== 'offline' && db.pendingPrimaryPhone === bot.phone) await setPendingPrimaryPhone(null);
        } catch (e) { console.error(`No pude hacer principal a +${bot.phone}:`, e.message); }
      }
    }
    if (connection !== 'close') return;
    const code = lastDisconnect?.error?.output?.statusCode;
    const reason = lastDisconnect?.error?.message || 'sin motivo';
    failReady(new PairingError(`WhatsApp cerró la conexión (${reason}).`));
    bot.sock = null; bot.ready = null; bot.pairing.clear();
    bot.linked = isLinked();
    if (bot.stopped) return;
    if (bot.linked && code !== DisconnectReason.loggedOut) {
      bot.status = 'connecting';
      console.log(`⚠️ +${bot.phone}: conexión cerrada (${code}: ${reason}). Reconectando…`);
      reconnect(bot);
      return;
    }
    // Sin vincular o sesión cerrada desde el teléfono: se limpia y se espera a que el dueño pida un código.
    console.log(`⛔ +${bot.phone}: sin vincular (${code}: ${reason}). Pide un código nuevo cuando quieras.`);
    bot.linked = false; bot.status = 'idle';
    await fs.rm(bot.dir, { recursive: true, force: true }).catch((e) => console.error('No pude borrar la sesión:', e.message));
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages) {
      if (bot.stopped || bot.sock !== sock) return;
      try { await handleMessage(bot, sock, m); }
      catch (e) { console.error('Error en mensaje:', e?.message || e); }
    }
  });
  sock.ev.on('groups.update', (updates) => updates.forEach(({ id }) => groupCache.delete(id)));
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    groupCache.delete(id);
    try {
      const g = db.groups[id]; if (!g) return;
      if (g.primaryBot && groupResponder(g.primaryBot, await botsIn(sock, id), primaryRole.current().phone) !== bot.phone) return;
      const jids = participants.map((x) => (typeof x === 'string' ? x : x.id));
      if (action === 'add' && g.antiraid) { await sock.groupParticipantsUpdate(id, jids, 'remove'); return; }
      if (action === 'add' && g.welcome) {
        const meta = await sock.groupMetadata(id);
        const names = jids.map((j) => `@${normNum(j)}`).join(' ');
        const caption = `🌸✨ ¡Bienvenido/a ${names} a *${meta.subject}*! ✨🌸\n\n━━━━━━━━━━━━━━\n📜 *Reglas del grupo*\n${g.rules || '1. Respeta a todos.\n2. Nada de spam ni contenido ofensivo.\n3. Sigue las indicaciones de los admins.'}\n━━━━━━━━━━━━━━\n\n🎮 *Para empezar*\n• Escribe *#menu* para ver todos los comandos.\n• Escribe *#profile* para ver tu perfil y tu nivel.\n• Escribe *#rw* cada 30 minutos para ganar monedas.\n\n💬 Preséntate cuando quieras y pásalo bien. 🎉`;
        const { buildAnimeClip, pick } = await import('./lib/h.js');
        const clip = ['dance', 'happy', 'wave', 'smile', 'smug', 'nod', 'highfive', 'laugh', 'wink', 'think', 'thumbsup'];
        let content;
        try { content = await buildAnimeClip(pick(clip), caption, undefined, 480); }
        catch (e) { console.error('Banner de bienvenida no disponible:', e.message); content = { text: caption }; }
        await sock.sendMessage(id, { ...content, mentions: jids });
      }
      if (action === 'remove' && g.bye) await sock.sendMessage(id, { text: `👋 ${jids.map((j) => `@${normNum(j)}`).join(' ')} salió del grupo.`, mentions: jids });
    } catch (e) { console.error('Error en participantes:', e.message); }
  });
  return sock;
}

// Conecta un número solo si ya tiene sesión guardada
async function resume(bot) {
  const creds = await readCreds(bot.dir);
  if (!creds?.registered && !creds?.account) return false;
  bot.linked = true;
  await openSocket(bot).catch((e) => { console.error(`No pude conectar +${bot.phone}:`, e.message); reconnect(bot); });
  return true;
}

process.on('unhandledRejection', (e) => console.error('Error no controlado:', e?.message || e));
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, async () => {
    for (const b of allBots()) { b.stopped = true; b.sock?.end(undefined); }
    await saveDB(db).catch((e) => console.error('No pude guardar los datos:', e.message));
    process.exit(0);
  });
}

// Deja yt-dlp instalado al arrancar para que el primer .play no tenga que esperarlo.
ytDlpBin().catch((e) => console.error('No pude preparar el descargador:', e.message));

startWeb({
  port: Number(process.env.PORT) || 3000,
  requestCode: requestPrimaryCode,
  getState: (phone) => {
    const bot = (phone && findBot(phone)) || (db.pendingPrimaryPhone && findBot(db.pendingPrimaryPhone)) || primaryRole.current();
    return {
      status: bot.status, linked: bot.linked, phone: bot.phone,
      number: bot.status === 'online' ? bot.phone : null,
      code: bot.pairing.current(), blockedUntil: bot.pairing.blockedUntil,
      primaryPhone: primaryRole.current().phone, pendingPrimary: db.pendingPrimaryPhone === bot.phone,
    };
  },
});
await Promise.all(allBots().map(async (bot) => {
  if (!(await resume(bot)) && bot === primaryRole.current()) console.log(`🔑 +${bot.phone} sin vincular. Pide el código desde la página de vinculación.`);
}));
ytDlpBin().catch((e) => console.error('Descargas no disponibles todavía:', e.message));
