import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, downloadMediaMessage } from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import http from 'node:http';
import { loadDB, saveDB } from './db.js';
import { createCommandRegistry } from './commands/index.js';
import { CATALOG, DESCRIPTIONS, NOPREFIX, SHORTCUTS } from './commands/meta.js';
import { sendAnimeClip, getJSON } from './lib/h.js';

const OWNER_NUM = (process.env.OWNER_JID_NUMBER || '393927483420').replace(/\D/g, '');
const BASE_PREFIXES = [...new Set([process.env.BOT_PREFIX || '.', '.', '#'])];
const PAIRING_PHONE = (process.env.PAIRING_PHONE || '').replace(/\D/g, '');
const normNum = (j = '') => j.replace(/@.+$/, '').replace(/:\d+$/, '').replace(/\D/g, '');
const strip = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

// Página para ver el código de vinculación en vivo (solo mientras no esté vinculado)
let currentCode = null;
let linked = false;
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  const body = linked ? '<h1>Bot vinculado</h1>' : currentCode ? `<p>Código de vinculación</p><h1 style="font-size:64px;letter-spacing:8px">${currentCode}</h1><p>Se renueva cada minuto. WhatsApp > Dispositivos vinculados > Vincular con número de teléfono.</p>` : '<p>Generando código...</p>';
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="2"><body style="font-family:sans-serif;text-align:center;padding:40px">${body}`);
}).listen(process.env.PORT || 8080, '0.0.0.0');

const db = await loadDB();
for (const k of ['owners', 'vips', 'bannedUsers']) db[k] ??= [];
db.users ??= {}; db.groups ??= {};
const registry = createCommandRegistry();
const startTime = Date.now();
const prefixes = () => (db.prefix ? [...BASE_PREFIXES, db.prefix] : BASE_PREFIXES);

const FRASES = [
  '「 El que no abandona a sus amigos vale más que la basura 」',
  '「 Si no te gusta tu destino, no lo aceptes 」',
  '「 Cree en ti, yo creo en el que cree en ti 」',
  '「 Los sueños no mueren mientras sigas luchando 」',
  '「 Hoy es un buen día para ser leyenda 」',
];
const ADORNOS = ['✦', '❀', '✧', '☾', '♡', '✿', '⚔️', '🌸'];
const CLIPS = ['dance', 'happy', 'wave', 'smile', 'smug', 'nod', 'highfive', 'blush', 'laugh', 'wink'];

// Menú: UN solo mensaje (video animado con el menú completo como pie)
const isListed = (c) => registry.has(c) || ['subbot', 'code', 'adminme'].includes(c);

function menuCaption(p) {
  const a = pickOne(ADORNOS);
  const head = `${a} *FRED CORE BOT* ${a}\n${pickOne(FRASES)}\n`;
  const body = CATALOG.map(([name, emoji, cmds]) => {
    const ok = cmds.filter(([c]) => isListed(c)).map(([c]) => c);
    return ok.length ? `\n${emoji} *${name}*\n${ok.map((c) => p + c).join(' ')}` : '';
  }).join('\n');
  const foot = `\n\n💡 *${p}help comando* explica uno • *${p}menu economia* explica toda una categoría\n⚡ Atajos: ${p}c claim • ${p}r rw • ${p}p play • ${p}m menu (claim y rw también sin prefijo)`;
  return head + body + foot;
}

function categoryText(q, p) {
  const cat = CATALOG.find(([n]) => strip(n).startsWith(q) || strip(n).split(/\W+/).some((w) => w && w === q));
  if (!cat) return null;
  const [name, emoji, cmds] = cat;
  return `${emoji} *${name}*\n\n${cmds.filter(([c]) => isListed(c)).map(([c, d]) => `▸ *${p}${c}* — ${d}`).join('\n')}`;
}

async function sendMenu(sock, jid, m, p, args = []) {
  const q = strip(args[0] || '');
  if (q) {
    const t = categoryText(q, p);
    await sock.sendMessage(jid, { text: t || `❌ No hay categoría *${q}*. Usa *${p}menu*.` }, { quoted: m });
    return;
  }
  const caption = menuCaption(p);
  try {
    if (db.customBanner) {
      const isVid = /\.(mp4|gif)$/i.test(db.customBanner);
      await sock.sendMessage(jid, isVid ? { video: { url: db.customBanner }, gifPlayback: true, caption } : { image: { url: db.customBanner }, caption }, { quoted: m });
    } else {
      await sendAnimeClip({ sock, jid, msg: m }, pickOne(CLIPS), caption, undefined, 1280);
    }
  } catch (e) {
    console.error('Banner falló:', e.message);
    await sock.sendMessage(jid, { text: caption }, { quoted: m });
  }
}

function helpFor(cmd, p) {
  const d = DESCRIPTIONS[cmd];
  if (!d) return `❌ No conozco *${cmd}*. Usa *${p}menu*.`;
  return `📖 *${p}${cmd}*\n${d}`;
}

const spam = new Map();
const BAD_WORDS = /\b(put[oa]s?|mierda|pendej[oa]s?|idiota|imb[eé]cil|estupid[oa]|cabr[oó]n|malparid[oa]|hijueputa|fuck|bitch|shit)\b/i;

async function enforce(sock, m, jid, num, body, isAdminFn) {
  const g = db.groups[jid];
  if (!g) return false;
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

async function handleMessage(sock, m) {
  if (!m?.message) return;
  const jid = m.key.remoteJid;
  if (!jid || jid === 'status@broadcast') return;
  const inGroup = jid.endsWith('@g.us');
  const num = m.key.fromMe ? OWNER_NUM : normNum(m.key.participant || jid);
  const msg = m.message.ephemeralMessage?.message || m.message.viewOnceMessage?.message || m.message.viewOnceMessageV2?.message || m.message;
  m.message = msg;
  const body = msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption || msg.videoMessage?.caption || '';
  const ctxInfo = Object.values(msg).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;
  const quotedText = ctxInfo?.quotedMessage?.conversation || ctxInfo?.quotedMessage?.extendedTextMessage?.text || '';

  const isOwner = num === OWNER_NUM || db.owners.includes(num);
  let adminCache = null;
  const isAdminFn = async () => {
    if (isOwner) return true;
    if (adminCache === null) {
      const meta = await sock.groupMetadata(jid).catch(() => null);
      adminCache = !!meta?.participants.some((p) => p.admin && (normNum(p.id) === num || normNum(p.phoneNumber || '') === num));
    }
    return adminCache;
  };

  if (inGroup && !m.key.fromMe) {
    const g = (db.groups[jid] ??= {});
    (g.seen ??= {})[num] = Date.now();
    if (g.antiviewonce && (m.message.imageMessage?.viewOnce || m.message.videoMessage?.viewOnce)) {
      try {
        const buf = await downloadMediaMessage(m, 'buffer', {});
        const isImg = !!m.message.imageMessage;
        await sock.sendMessage(jid, isImg ? { image: buf, caption: `👁️ Una sola vista de @${num}`, mentions: [`${num}@s.whatsapp.net`] } : { video: buf, caption: `👁️ Una sola vista de @${num}`, mentions: [`${num}@s.whatsapp.net`] });
      } catch {}
    }
    if (body && await enforce(sock, m, jid, num, body, isAdminFn)) return;
  }

  // Detectar comando: con prefijo, o palabra suelta de la lista sin prefijo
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
  if (['menu', 'help'].includes(SHORTCUTS[cmd])) cmd = SHORTCUTS[cmd];

  if (db.bannedUsers.includes(num) && !isOwner) return;
  if (db.maintenance && !isOwner) return;
  if (inGroup) {
    const g = db.groups[jid] || {};
    if (g.banned?.includes(num) && !isOwner) return;
    if ((g.modoadmin || g.lockcmds) && !(await isAdminFn())) return;
  }

  if (cmd === 'menu' || cmd === 'menu2') { await sendMenu(sock, jid, m, p, args); return; }
  if (cmd === 'help') {
    const q = strip(args[0] || '').replace(/^[.#]/, '');
    if (!q) { await sendMenu(sock, jid, m, p); return; }
    await sock.sendMessage(jid, { text: helpFor(q, p) }, { quoted: m }); return;
  }
  if (cmd === 'adminme' && isOwner && inGroup) {
    await sock.groupParticipantsUpdate(jid, [`${OWNER_NUM}@s.whatsapp.net`], 'promote');
    await sock.sendMessage(jid, { text: '👑 Ya eres admin.' }, { quoted: m }); return;
  }
  if ((cmd === 'subbot' || cmd === 'code') && isOwner) {
    if (!args[0]) { await sock.sendMessage(jid, { text: 'Uso: *.subbot número* (con código de país)' }, { quoted: m }); return; }
    const phone = normNum(args[0]);
    const isMe = phone === OWNER_NUM;
    startBot(isMe ? './auth_main' : `./auth_subbots/${phone}`, { type: isMe ? 'MAIN_OWNER' : 'SUBBOT', phone });
    await sock.sendMessage(jid, { text: isMe ? '👑 Vinculando MAIN_OWNER...' : `🔌 Vinculando subbot +${phone}... el código saldrá en los logs del servicio.` }, { quoted: m }); return;
  }
  if (!registry.has(cmd)) return;

  try {
    await registry.run(cmd, { sock, jid, msg: m, args, quotedText, senderNum: num, ownerNum: OWNER_NUM, isOwner, isSuperOwner: num === OWNER_NUM, normNum, db, saveDB, startTime });
  } catch (e) {
    console.error(`Error en ${p}${cmd}:`, e?.message || e);
    await sock.sendMessage(jid, { text: `❌ Falló *${p}${cmd}*: ${String(e?.message || 'error desconocido').slice(0, 200)}` }, { quoted: m });
  }
}

async function startBot(dir, opts = {}) {
  const isSub = opts.type === 'SUBBOT';
  const { state, saveCreds } = await useMultiFileAuthState(process.env.AUTH_DIR ? `${process.env.AUTH_DIR}/${dir.replace(/^\.\//, '')}` : dir);
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: state.creds.registered ? 'silent' : 'debug' }), browser: Browsers.ubuntu('Chrome') });
  sock.ev.on('creds.update', saveCreds);

  let lastCodeAt = 0;
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    // Mientras no esté vinculado, se renueva el código cada ~45s para que siempre haya uno vigente
    if (qr && opts.phone && !state.creds.registered && Date.now() - lastCodeAt > 45000) {
      lastCodeAt = Date.now();
      try { currentCode = await sock.requestPairingCode(opts.phone); console.log('🔑 CÓDIGO:', currentCode); }
      catch (e) { console.error('Error pidiendo código:', e.message); lastCodeAt = 0; }
    } else if (qr && !opts.phone) qrcode.generate(qr, { small: true });
    if (connection === 'open') { linked = true; currentCode = null; }
    if (connection === 'open') console.log('✅ ONLINE:', isSub ? 'SUBBOT' : 'MAIN_OWNER');
    if (connection === 'close') {
      const status = lastDisconnect?.error?.output?.statusCode;
      console.log('⚠️ Conexión cerrada, código:', status, lastDisconnect?.error?.message || '');
      if (status !== DisconnectReason.loggedOut) setTimeout(() => startBot(dir, opts), 3000);
    }
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages) {
      try { await handleMessage(sock, m); }
      catch (e) { console.error('Error en mensaje:', e?.message || e); }
    }
  });
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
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
}

startBot('./auth_main', { type: 'MAIN_OWNER', phone: PAIRING_PHONE });
