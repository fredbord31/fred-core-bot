import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion,
  Browsers, downloadMediaMessage, makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadDB, saveDB } from './db.js';
import { createCommandRegistry } from './commands/index.js';
import { CATALOG, DESCRIPTIONS, FIND_CMD, HELP_EXAMPLES, NOPREFIX, SHORTCUTS } from './commands/meta.js';
import { sendAnimeClip } from './lib/h.js';
import { buildMenu, buildCategory, MENU_FRAMES } from './lib/menu.js';
import { createPairing, PairingError } from './lib/pairing.js';
import { learnLid, learnParticipants, normNum, resolveLids } from './lib/lid.js';
import { ytDlpBin } from './lib/downloaders.js';
import { startWeb } from './web.js';
import { MAIN_AUTH, SUBBOTS_DIR, subbotAuth } from './paths.js';

// 👑 Super owner acreditado: +39 392 748 3420 (siempre dueño principal, aunque no esté en la BD)
export const SUPER_OWNER = '393927483420';
const OWNER_NUM = (process.env.OWNER_JID_NUMBER || SUPER_OWNER).replace(/\D/g, '');
const BASE_PREFIXES = [...new Set([process.env.BOT_PREFIX || '.', '.', '#'])];
// 🔑 SOLO código de vinculación (sin QR): el bot principal siempre se vincula con
// el número del super owner, aunque en Fly no pongas la variable PAIRING_PHONE.
const PAIRING_PHONE = (process.env.PAIRING_PHONE || SUPER_OWNER).replace(/\D/g, '') || SUPER_OWNER;
// Huella SHA-256 de la clave del enlace de vinculación (la clave en sí no está en el código).
const LINK_KEY_SHA256 = process.env.LINK_KEY_SHA256 || '6000fba81345392a0229cfc7803dd850c3209860bd842cee3001d686307f26b6';
const strip = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

const db = await loadDB();
for (const k of ['owners', 'vips', 'bannedUsers']) db[k] ??= [];
db.users ??= {}; db.groups ??= {};
if (!db.owners.includes(SUPER_OWNER)) db.owners.push(SUPER_OWNER);
const registry = createCommandRegistry();
const startTime = Date.now();
const prefixes = () => (db.prefix ? [db.prefix, ...BASE_PREFIXES] : BASE_PREFIXES);
const menuCount = new Map(); // jid -> veces que pidió el menú (para rotar diseño)

const CLIPS = ['dance','happy','wave','smile','smug','nod','highfive','blush','laugh','wink','think','thumbsup','shrug','kiss','cry'];
const isListed = (c) => registry.has(c) || ['subbot','code','adminme','menu','help'].includes(c);

function findCategory(q, p) {
  const cat = CATALOG.find(([n]) => strip(n).startsWith(q) || strip(n).split(/\W+/).some((w) => w && w === q));
  if (!cat) return null;
  const [name, emoji, cmds] = cat;
  return buildCategory({ p, name, emoji, cmds, isListed });
}

async function sendMenu(sock, jid, m, p, args = [], info = {}) {
  const q = strip(args[0] || '');
  if (q && !MENU_FRAMES[q]) {
    const t = findCategory(q, p);
    await sock.sendMessage(jid, { text: t || `❌ No hay categoría *${q}*.\nCategorías: ${CATALOG.map(([n]) => n.toLowerCase()).join(' · ')}\nUsa *${p}menu* para el menú completo.` }, { quoted: m });
    return;
  }
  const n = (menuCount.get(jid) || 0) + 1;
  menuCount.set(jid, n);
  const styleNames = Object.keys(MENU_FRAMES);
  const { text: caption } = buildMenu({
    p, catalog: CATALOG, isListed,
    userName: info.userName, startTime, isOwner: info.isSuperOwner,
    styleName: MENU_FRAMES[q] ? q : styleNames[(n - 1) % styleNames.length],
  });
  try {
    if (db.customBanner) {
      const isVid = /\.(mp4|gif|webm)$/i.test(db.customBanner.split('?')[0]);
      await sock.sendMessage(jid, isVid
        ? { video: { url: db.customBanner }, gifPlayback: true, caption }
        : { image: { url: db.customBanner }, caption }, { quoted: m });
    } else {
      // 🎬 Banner ANIMADO: video con reproducción GIF + el menú como pie
      await sendAnimeClip({ sock, jid, msg: m }, pickOne(CLIPS), caption, undefined, 1280);
    }
  } catch (e) {
    console.error('Banner falló:', e.message);
    await sock.sendMessage(jid, { text: caption }, { quoted: m });
  }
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
  await resolveLids(sock, [rawParticipant]);
  // Lo escrito desde el número vinculado es del dueño SOLO en el bot principal; en un subbot es de su usuario.
  const num = fromMe ? (bot.main ? SUPER_OWNER : normNum(sock.user?.id)) : normNum(rawParticipant);
  const msg = m.message.ephemeralMessage?.message || m.message.viewOnceMessage?.message || m.message.viewOnceMessageV2?.message || m.message;
  m.message = msg;
  const body = msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption || msg.videoMessage?.caption || '';
  const ctxInfo = Object.values(msg).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;
  const quotedText = ctxInfo?.quotedMessage?.conversation || ctxInfo?.quotedMessage?.extendedTextMessage?.text || '';
  const userName = m.pushName || '';
  if (ctxInfo) await resolveLids(sock, [ctxInfo.participant, ...(ctxInfo.mentionedJid || [])]);

  const isSuperOwner = num === SUPER_OWNER || num === OWNER_NUM;
  const isOwner = isSuperOwner || db.owners.includes(num);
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
    if (body && await enforce(sock, m, jid, num, body, isAdminFn, isSuperFn)) return;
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

  if (cmd === 'menu' || cmd === 'menu2') { await sendMenu(sock, jid, m, p, args, { userName, isSuperOwner }); return; }
  if (cmd === 'help') {
    const q = strip(args[0] || '').replace(/^[.#]/, '');
    if (!q) { await sendMenu(sock, jid, m, p, [], { userName, isSuperOwner }); return; }
    const real = SHORTCUTS[q] || q;
    await sock.sendMessage(jid, { text: helpFor(real, p) }, { quoted: m }); return;
  }
  if (cmd === 'yoowner') {
    const mine = normNum(sock.user?.id || '');
    const txt = isSuperOwner
      ? `👑 *SUPER OWNER ACREDITADO*\n\nHola *${userName || 'Fred'}*, estás conectado como *bot principal*.\n📱 Tu número: +39 392 748 3420\n🤖 Bot: +${mine}\n\nTienes acceso total: banear, grupos, broadcast, reinicio, subbots y todo el menú de dueño.`
      : isOwner
        ? `🛡️ *OWNER*\n📱 +${num}\nNo eres el super owner (+39 392 748 3420).`
        : `👤 *USUARIO*\n📱 +${num}\nEl super owner acreditado es +39 392 748 3420.`;
    await sock.sendMessage(jid, { text: txt }, { quoted: m }); return;
  }
  if (cmd === 'adminme' && isOwner && inGroup) {
    const targetJid = isSuperOwner ? `${SUPER_OWNER}@s.whatsapp.net` : `${num}@s.whatsapp.net`;
    await sock.groupParticipantsUpdate(jid, [targetJid], 'promote').catch(async () => {
      const meta = await sock.groupMetadata(jid).catch(() => null);
      const me = meta?.participants?.find((x) => normNum(x.phoneNumber || '') === num || normNum(x.id) === num);
      if (me) await sock.groupParticipantsUpdate(jid, [me.id], 'promote');
    });
    await sock.sendMessage(jid, { text: '👑 Ya eres admin.' }, { quoted: m }); return;
  }
  if (cmd === 'subbot' || cmd === 'code') {
    const say = (t) => sock.sendMessage(jid, { text: t }, { quoted: m });
    if (!isOwner) { await say('⛔ Solo el dueño del bot.'); return; }
    const phone = normNum(args[0] || '');
    if (phone.length < 8) { await say(`Uso: *${p}subbot número* (con código de país)`); return; }
    if (phone === mainBot.phone) { await say('👑 Ese número es el del bot principal.'); return; }
    const sub = getSubbot(phone);
    if (sub.linked) { await say(`✅ +${phone} ya está vinculado como subbot.`); return; }
    await say(`🔌 Pidiendo código para +${phone}…`);
    try {
      const { code } = await requestCode(sub);
      await say(`🔑 Código para +${phone}: *${code}*\n\nEn ese teléfono: WhatsApp > Dispositivos vinculados > Vincular un dispositivo > Vincular con el número de teléfono.\nVale unos 2 minutos y medio.`);
    } catch (e) { await say(`❌ ${e.message}`); }
    return;
  }
  if (!registry.has(cmd)) return;

  try {
    await registry.run(cmd, { sock, jid, msg: m, args, quotedText, senderNum: num, ownerNum: SUPER_OWNER, isOwner, isSuperOwner, normNum, db, saveDB, startTime, receivedAt, listBots, stopSubbot });
  } catch (e) {
    console.error(`Error en ${p}${cmd}:`, e?.message || e);
    await sock.sendMessage(jid, { text: `❌ Falló *${p}${cmd}*: ${String(e?.message || 'error desconocido').slice(0, 200)}\nPrueba de nuevo o avisa al dueño con ${p}report.` }, { quoted: m });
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

const newBot = (dir, phone, main) => ({ dir, phone, main, sock: null, ready: null, status: 'idle', linked: false, retries: 0, stopped: false, pairing: createPairing() });
const mainBot = newBot(MAIN_AUTH, PAIRING_PHONE, true);
const subbots = new Map(); // número -> bot
const getSubbot = (phone) => {
  if (!subbots.has(phone)) subbots.set(phone, newBot(subbotAuth(phone), phone, false));
  return subbots.get(phone);
};
const listBots = () => [mainBot, ...subbots.values()].filter((b) => b.status === 'online').map((b) => ({ number: normNum(b.sock.user?.id), main: b.main }));
async function stopSubbot(phone) {
  const bot = subbots.get(phone);
  if (!bot) return;
  bot.stopped = true;
  subbots.delete(phone);
  await bot.sock?.logout().catch(() => {});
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
      console.log(`✅ ONLINE: ${bot.main ? 'BOT PRINCIPAL' : 'SUBBOT'} +${normNum(sock.user?.id)}`);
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
      try { await handleMessage(bot, sock, m); }
      catch (e) { console.error('Error en mensaje:', e?.message || e); }
    }
  });
  sock.ev.on('groups.update', (updates) => updates.forEach(({ id }) => groupCache.delete(id)));
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    groupCache.delete(id);
    try {
      const g = db.groups[id]; if (!g) return;
      const jids = participants.map((x) => (typeof x === 'string' ? x : x.id));
      if (action === 'add' && g.antiraid) { await sock.groupParticipantsUpdate(id, jids, 'remove'); return; }
      if (action === 'add' && g.welcome) {
        const meta = await sock.groupMetadata(id);
        await sock.sendMessage(id, { text: `🌸 ¡Bienvenido/a ${jids.map((j) => `@${normNum(j)}`).join(' ')} a *${meta.subject}*!${g.rules ? `\n\n📜 Reglas:\n${g.rules}` : '\nUsa *.menu* para ver los comandos.'}`, mentions: jids });
      }
      if (action === 'remove' && g.bye) await sock.sendMessage(id, { text: `👋 ${jids.map((j) => `@${normNum(j)}`).join(' ')} salió del grupo.`, mentions: jids });
    } catch (e) { console.error('Error en participantes:', e.message); }
  });
  return sock;
}

// Conecta un número solo si ya tiene sesión guardada
async function resume(bot) {
  const creds = await fs.readFile(path.join(bot.dir, 'creds.json'), 'utf8').then(JSON.parse).catch(() => null);
  if (!creds?.registered && !creds?.account) return false;
  bot.linked = true;
  await openSocket(bot).catch((e) => { console.error(`No pude conectar +${bot.phone}:`, e.message); reconnect(bot); });
  return true;
}

process.on('unhandledRejection', (e) => console.error('Error no controlado:', e?.message || e));
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, async () => {
    for (const b of [mainBot, ...subbots.values()]) { b.stopped = true; b.sock?.end(undefined); }
    await saveDB(db).catch((e) => console.error('No pude guardar los datos:', e.message));
    process.exit(0);
  });
}

startWeb({
  port: Number(process.env.PORT) || 3000,
  keyHash: LINK_KEY_SHA256,
  requestCode: () => requestCode(mainBot),
  getState: () => ({
    status: mainBot.status, linked: mainBot.linked, phone: mainBot.phone,
    number: mainBot.status === 'online' ? normNum(mainBot.sock.user?.id) : null,
    code: mainBot.pairing.current(), blockedUntil: mainBot.pairing.blockedUntil,
  }),
});
if (!(await resume(mainBot))) console.log(`🔑 +${mainBot.phone} sin vincular. Pide el código desde la página de vinculación.`);
for (const phone of await fs.readdir(SUBBOTS_DIR).catch(() => [])) if (/^\d+$/.test(phone)) await resume(getSubbot(phone));
ytDlpBin().catch((e) => console.error('Descargas no disponibles todavía:', e.message));
