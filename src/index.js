import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion,
  Browsers, downloadMediaMessage, makeCacheableSignalKeyStore, jidNormalizedUser,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'node:fs/promises';
import { loadDB, saveDB } from './db.js';
import { createCommandRegistry } from './commands/index.js';
import { CATALOG, DESCRIPTIONS, FIND_CMD, HELP_EXAMPLES, NOPREFIX, SHORTCUTS } from './commands/meta.js';
import { sendAnimeClip } from './lib/h.js';
import { buildMenu, buildCategory, MENU_FRAMES } from './lib/menu.js';

// 👑 Super owner acreditado: +39 392 748 3420 (siempre dueño principal, aunque no esté en la BD)
export const SUPER_OWNER = '393927483420';
const OWNER_NUM = (process.env.OWNER_JID_NUMBER || SUPER_OWNER).replace(/\D/g, '');
const BASE_PREFIXES = [...new Set([process.env.BOT_PREFIX || '.', '.', '#'])];
// 🔑 SOLO código de vinculación (sin QR): el bot principal siempre se vincula con
// el número del super owner, aunque en Fly no pongas la variable PAIRING_PHONE.
const PAIRING_PHONE = (process.env.PAIRING_PHONE || SUPER_OWNER).replace(/\D/g, '') || SUPER_OWNER;
const normNum = (j = '') => String(j || '').replace(/@.+$/, '').replace(/:\d+$/, '').replace(/\D/g, '');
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

const CLIPS = ['dance','happy','wave','smile','smug','nod','highfive','blush','laugh','wink',' IT','shy','point','kiss','cry'];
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
  const styleName = MENU_FRAMES[q] ? q : styleNames[(n - 1) % styleNames.length] === q ? undefined : undefined;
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

// Resuelve el número real de un participante aunque WhatsApp lo mande con ID oculto (@lid)
async function resolveNum(sock, jid, candidateJid, rawNum) {
  if (rawNum === SUPER_OWNER) return rawNum;
  if (candidateJid && !candidateJid.endsWith('@lid')) return rawNum;
  try {
    const meta = await sock.groupMetadata(jid).catch(() => null);
    const me = meta?.participants?.find((p) => normNum(p.phoneNumber || '') === SUPER_OWNER || normNum(p.id) === SUPER_OWNER);
    if (me && (normNum(me.id) === rawNum || normNum(me.phoneNumber || '') === rawNum)) return SUPER_OWNER;
    const hit = meta?.participants?.find((p) => normNum(p.id) === rawNum || normNum(p.phoneNumber || '') === rawNum);
    if (hit?.phoneNumber) return normNum(hit.phoneNumber);
  } catch {}
  try { const clean = jidNormalizedUser(candidateJid); const n = normNum(clean); if (n && !candidateJid.endsWith('@lid')) return n; } catch {}
  return rawNum;
}

async function handleMessage(sock, m) {
  if (!m?.message) return;
  const jid = m.key.remoteJid;
  if (!jid || jid === 'status@broadcast') return;
  const inGroup = jid.endsWith('@g.us');
  // Baileys 7: si WhatsApp manda un ID oculto (@lid), participantAlt/remoteJidAlt trae el número real
  const rawParticipant = (inGroup ? (m.key.participantAlt || m.key.participant) : (m.key.remoteJidAlt || jid)) || jid;
  const fromMe = !!m.key.fromMe;
  let num = fromMe ? SUPER_OWNER_BASE(sock) : normNum(rawParticipant);
  if (!fromMe && (rawParticipant.endsWith('@lid') || num.length < 7)) {
    num = await resolveNum(sock, jid, rawParticipant, num);
  }
  if (fromMe) num = SUPER_OWNER; // mensajes enviados desde el número del bot/dueno
  const msg = m.message.ephemeralMessage?.message || m.message.viewOnceMessage?.message || m.message.viewOnceMessageV2?.message || m.message;
  m.message = msg;
  const body = msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption || msg.videoMessage?.caption || '';
  const ctxInfo = Object.values(msg).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;
  const quotedText = ctxInfo?.quotedMessage?.conversation || ctxInfo?.quotedMessage?.extendedTextMessage?.text || '';
  const userName = m.pushName || '';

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
  if ((cmd === 'subbot' || cmd === 'code') && isOwner) {
    if (!args[0]) { await sock.sendMessage(jid, { text: 'Uso: *.subbot número* (con código de país)' }, { quoted: m }); return; }
    const phone = normNum(args[0]);
    const isMe = phone === SUPER_OWNER;
    startBot(isMe ? './auth_main' : `./auth_subbots/${phone}`, { type: isMe ? 'MAIN_OWNER' : 'SUBBOT', phone });
    await sock.sendMessage(jid, { text: isMe ? '👑 Vinculando MAIN_OWNER...' : `🔌 Vinculando subbot +${phone}... el código saldrá en los logs del servicio.` }, { quoted: m }); return;
  }
  if (!registry.has(cmd)) return;

  try {
    await registry.run(cmd, { sock, jid, msg: m, args, quotedText, senderNum: num, ownerNum: SUPER_OWNER, isOwner, isSuperOwner, normNum, db, saveDB, startTime });
  } catch (e) {
    console.error(`Error en ${p}${cmd}:`, e?.message || e);
    await sock.sendMessage(jid, { text: `❌ Falló *${p}${cmd}*: ${String(e?.message || 'error desconocido').slice(0, 200)}\nPrueba de nuevo o avisa al dueño con ${p}report.` }, { quoted: m });
  }
}

function SUPER_OWNER_BASE(sock) {
  // Si el mensaje viene "fromMe", fue enviado desde el número vinculado (el del dueño)
  try { const n = normNum(sock.user?.id || ''); return n || SUPER_OWNER; } catch { return SUPER_OWNER; }
}

let pairingBlockedUntil = 0; // compartido entre reconexiones

async function startBot(dir, opts = {}) {
  const isSub = opts.type === 'SUBBOT';
  const authPath = process.env.AUTH_DIR ? `${process.env.AUTH_DIR}/${dir.replace(/^\.\//, '')}` : dir;
  const { state, saveCreds } = await useMultiFileAuthState(authPath);
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version, auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' })) },
    logger: pino({ level: 'silent' }), browser: Browsers.macOS('Chrome'),
    markOnlineOnConnect: true,
    qrTimeout: 60000, // más tiempo por ciclo: el código dura más antes de caducar
  });
  sock.ev.on('creds.update', saveCreds);

  // 🔑 SOLO código de vinculación (8 letras), NUNCA QR.
  // El número es siempre el del super owner, aunque falte la variable en Fly.
  // IMPORTANTE: UN SOLO código por conexión. Cada requestPairingCode() genera claves
  // nuevas y ANULA el código anterior; si se pide otro en cada refresco de QR, el
  // código que escribes ya no vale y WhatsApp responde "No se pudo vincular el dispositivo".
  if (!opts.phone) opts.phone = PAIRING_PHONE;
  console.log(`🔑 Vinculación por CODIGO para +${opts.phone} | registrado=${!!state.creds.registered} (sin QR)`);
  let codeRequested = false;
  let closed = false; // este socket ya se cerró: no pedirle más códigos
  const pedirCodigo = async () => {
    if (closed || codeRequested || !opts.phone || state.creds.registered) return;
    if (Date.now() < pairingBlockedUntil) return; // WhatsApp nos frenó: esperar sin insistir
    codeRequested = true;
    try {
      const code = await sock.requestPairingCode(opts.phone);
      const pretty = code.match(/.{1,4}/g).join('-');
      console.log(`\n🔑 CODIGO DE VINCULACION: ${pretty}   (${new Date().toISOString()})`);
      console.log(`🔑 Numero: +${opts.phone} | Escribe ${pretty} en WhatsApp > Dispositivos vinculados > Vincular con el numero de telefono`);
      console.log('🔑 Este codigo NO cambia mientras siga esta conexion (unos minutos). Usa siempre el ULTIMO que aparezca.\n');
    } catch (e) {
      codeRequested = false; // se reintenta en el siguiente evento
      // Baileys 7 solo devuelve códigos que WhatsApp aceptó. Si WhatsApp limita
      // (rate-overlimit), insistir alarga el bloqueo: esperamos 10 min.
      const limited = /rate-overlimit|429/i.test(String(e?.message));
      pairingBlockedUntil = Date.now() + (limited ? 10 * 60000 : 60000);
      if (!closed) console.error(`⚠️ WhatsApp no dio código (${e.message}). Reintento a las ${new Date(pairingBlockedUntil).toISOString()}`);
    }
  };
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    // WhatsApp solo acepta pedir el código cuando el socket ya emitió el primer QR.
    if (qr && !state.creds.registered) await pedirCodigo();
    if (connection === 'open') {
      const myNum = normNum(sock.user?.id || '');
      console.log(`✅ ONLINE: ${isSub ? 'SUBBOT' : 'MAIN_OWNER'} +${myNum}${myNum === SUPER_OWNER ? ' 👑 SUPER OWNER' : ''}`);
    }
    // 🔄 Reconexión automática: el bot se queda prendido aunque se caiga la conexión.
    // OJO: si la sesión se cerró (loggedOut), hay que vincular otra vez (QR/código).
    if (connection === 'close') {
      closed = true;
      const code = lastDisconnect?.error?.output?.statusCode;
      const motivo = lastDisconnect?.error?.message || 'sin motivo';
      if (!state.creds.registered && !state.creds.account) {
        // Aún sin vincular (código caducado o vinculación fallida): borramos la sesión
        // a medias y empezamos de cero con un código nuevo. Si no, WhatsApp da loggedOut.
        console.log(`⚠️ Sin vincular (codigo ${code}: ${motivo}). Sesión nueva y código nuevo en 3s…`);
        await fs.rm(authPath, { recursive: true, force: true }).catch(() => {});
        setTimeout(() => startBot(dir, opts), 3000);
      } else if (code !== DisconnectReason.loggedOut) {
        console.log(`⚠️ Conexión cerrada (codigo ${code}: ${motivo}), reconectando en 3s…`);
        setTimeout(() => startBot(dir, opts), 3000);
      } else {
        console.log('⛔ Sesión cerrada (loggedOut) desde el teléfono. Borro la sesión y genero un código nuevo en 3s…');
        await fs.rm(authPath, { recursive: true, force: true }).catch(() => {});
        setTimeout(() => startBot(dir, opts), 3000);
      }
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
  return sock;
}

startBot('./auth_main', { type: 'MAIN_OWNER', phone: PAIRING_PHONE || SUPER_OWNER });
