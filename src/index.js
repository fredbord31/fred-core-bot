import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion,
  Navegadores, descargarMensajeMedia, crearAlmacénDeClavesDeSeñalEnCaché, jidUsuarioNormalizado,
} de '@whiskeysockets/baileys';
importar pino de 'pino';
import { loadDB, saveDB } from './db.js';
import { createCommandRegistry } from './commands/index.js';
import { CATALOG, DESCRIPTIONS, FIND_CMD, HELP_EXAMPLES, NOPREFIX, SHORTCUTS } from './commands/meta.js';
import { sendAnimeClip } from './lib/h.js';
import { buildMenu, buildCategory, MENU_FRAMES } from './lib/menu.js';

// 👑 Super propietario acreditado: +39 392 748 3420 (siempre dueño principal, aunque no esté en la BD)
export const SUPER_OWNER = '393927483420';
const OWNER_NUM = (process.env.OWNER_JID_NUMBER || SUPER_OWNER).replace(/\D/g, '');
const BASE_PREFIXES = [...new Set([process.env.BOT_PREFIX || '.', '.', '#'])];
// 🔑 SOLO código de vinculación (sin QR): el bot principal siempre se vincula con
// el número del super propietario, aunque en Fly no pongas la variable PAIRING_PHONE.
const PAIRING_PHONE = (process.env.PAIRING_PHONE || SUPER_OWNER).replace(/\D/g, '') || SUPER_OWNER;
const normNum = (j = '') => String(j || '').replace(/@.+$/, '').replace(/:\d+$/, '').replace(/\D/g, '');
const strip = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

const db = await loadDB();
para (const k de ['propietarios', 'vips', 'usuarios baneados']) db[k] ??= [];
db.users ??= {}; db.groups ??= {};
if (!db.owners.includes(SUPER_OWNER)) db.owners.push(SUPER_OWNER);
const registry = createCommandRegistry();
const startTime = Date.now();
const prefijos = () => (db.prefix ? [db.prefix, ...BASE_PREFIXES] : BASE_PREFIXES);
const menuCount = nuevo mapa(); // jid -> veces que pidió el menú (para rotar diseño)

const CLIPS = ['baile','feliz','saludo','sonrisa','engreído','asentir','chocar los cinco','sonrojarse','reír','guiñar','IT','tímido','señalar','beso','llorar'];
const isListed = (c) => registry.has(c) || ​​['subbot','code','adminme','menu','help'].includes(c);

función findCategory(q, p) {
  const cat = CATALOG.find(([n]) => strip(n).startsWith(q) || strip(n).split(/\W+/).some((w) => w && w === q));
  si (!cat) devolver null;
  const [nombre, emoji, cmds] = gato;
  return buildCategory({ p, name, emoji, cmds, isListed });
}

función asíncrona sendMenu(sock, jid, m, p, args = [], info = {}) {
  const q = strip(args[0] || '');
  si (q && !MENU_FRAMES[q]) {
    const t = findCategory(q, p);
    await sock.sendMessage(jid, { text: t || `❌ No hay categoría *${q}*.\nCategorías: ${CATALOG.map(([n]) => n.toLowerCase()).join(' · ')}\nUsa *${p}menu* para el menú completo.` }, { quoted: m });
    devolver;
  }
  const n = (menuCount.get(jid) || 0) + 1;
  menuCount.set(jid, n);
  const styleNames = Object.keys(MENU_FRAMES);
  const styleName = MENU_FRAMES[q] ? q : styleNames[(n - 1) % styleNames.length] === q ? undefined : undefined;
  const { texto: título } = construirMenú({
    p, catálogo: CATÁLOGO, está listado,
    nombre de usuario: info.nombre de usuario, hora de inicio, isOwner: info.isSuperOwner,
    styleName: MENU_FRAMES[q] ? q : styleNames[(n - 1) % styleNames.length],
  });
  try {
    if (db.customBanner) {
      const isVid = /\.(mp4|gif|webm)$/i.test(db.customBanner.split('?')[0]);
      await sock.sendMessage(jid, isVid
        ? { video: { url: db.customBanner }, gifPlayback: true, caption }
        : { imagen: { url: db.customBanner }, pie de foto }, { citado: m });
    } else {
      // 🎬 Banner ANIMADO: video con reproducción GIF + el menú como pie
      await sendAnimeClip({ sock, jid, msg: m }, pickOne(CLIPS), caption, undefined, 1280);
    }
  } capturar (e) {
    console.error('Banner falló:', e.message);
    await sock.sendMessage(jid, { text: caption }, { quoted: m });
  }
}

función helpFor(cmd, p) {
  const d = FIND_CMD[cmd] || DESCRIPTIONS[cmd];
  if (!d) return `❌ No conozco *${cmd}*.\nEscribe *${p}menu* para ver todos los comandos, o *${p}help play* por ejemplo.`;
  const cat = CATALOG.find(([, , cmds]) => cmds.some(([c]) => c === cmd));
  const ex = HELP_EXAMPLES[cmd] ? `\n\n📌 *Ejemplo de uso:*\n${HELP_EXAMPLES[cmd]}` : '';
  devolver `📖 *${p}${cmd}*${cat? ` · ${cat[1]} ${cat[0]}` : ''}\n${d}${ex}\n\n💡 Escribe *${p}menu* para volver al menú.`;
}

const spam = nuevo Mapa();
const BAD_WORDS = /\b(put[oa]s?|mierda|pendej[oa]s?|idiota|imb[eé]cil|estúpido[oa]|cabr[oó]n|malparid[oa]|hijueputa|joder|perra|mierda)\b/i;

función asíncrona enforce(sock, m, jid, num, body, isAdminFn, isSuperFn) {
  const g = db.groups[jid];
  si (!g || isSuperFn()) devuelve falso;
  const del = () => sock.sendMessage(jid, { delete: m.key }).catch(() => {});
  if (g.antilink && /chat\.whatsapp\.com\/[A-Za-z0-9]+/i.test(body) && !(await isAdminFn())) {
    esperar del(); await sock.sendMessage(jid, { text: `🔗 @${num} no se permiten enlaces de grupos.`, menciones: [`${num}@s.whatsapp.net`] }); devolver verdadero;
  }
  if (g.antitoxic && BAD_WORDS.test(body) && !(await isAdminFn())) {
    esperar del(); await sock.sendMessage(jid, { text: `🧼 @${num} cuida tu lenguaje.`, menciones: [`${num}@s.whatsapp.net`] }); devolver verdadero;
  }
  if (g.antispam &&!(await isAdminFn())) {
    const k = jid + num; const now = Date.now();
    const arr = (spam.get(k) || []).filter((t) => now - t < 8000); arr.push(now); spam.set(k, arr);
    if (arr.length >= 6) { spam.delete(k); await sock.groupParticipantsUpdate(jid, [`${num}@s.whatsapp.net`], 'remove').catch(() => {}); await sock.sendMessage(jid, { text: `🚫 @${num} expulsado por spam.`, mentions: [`${num}@s.whatsapp.net`] }); return true; }
  }
  devolver falso;
}

// Resuelve el número real de un participante aunque WhatsApp lo mande con ID oculto (@lid)
función asíncrona resolveNum(sock, jid, candidateJid, rawNum) {
  si (rawNum === SUPER_OWNER) devolver rawNum;
  si (candidateJid && !candidateJid.endsWith('@lid')) devolver rawNum;
  try {
    const meta = await sock.groupMetadata(jid).catch(() => null);
    const me = meta?.participants?.find((p) => normNum(p.phoneNumber || '') === SUPER_OWNER || normNum(p.id) === SUPER_OWNER);
    si (yo && (normNum(yo.id) === rawNum || normNum(yo.phoneNumber || '') === rawNum)) devolver SUPER_OWNER;
    const hit = meta?.participantes?.find((p) => normNum(p.id) === rawNum || normNum(p.phoneNumber || '') === rawNum);
    si (hit?.phoneNumber) devolver normNum(hit.phoneNumber);
  } catch {}
  try { const clean = jidNormalizedUser(candidateJid); const n = normNum(clean); if (n && !candidateJid.endsWith('@lid')) return n; } catch {}
  return rawNum;
}

función asíncrona handleMessage(sock, m) {
  if (!m?.message) return;
  const jid = m.key.remoteJid;
  si (!jid || jid === 'status@broadcast') regresar;
  const inGroup = jid.endsWith('@g.us');
  const rawParticipant = m.key.participant || jid;
  const fromMe = !!m.key.fromMe;
  let num = fromMe ? SUPER_OWNER_BASE(sock) : normNum(rawParticipant);
  if (!fromMe && (rawParticipant.endsWith('@lid') || num.length < 7)) {
    num = espera resolverNum(sock, jid, rawParticipant, num);
  }
  if (deYo) num = SUPER_OWNER; // mensajes enviados desde el número del bot/dueno
  const msg = m.message.ephemeralMessage?.message || m.message.viewOnceMessage?.message || m.message.viewOnceMessageV2?.message || m.message;
  m.message = msg;
  const body = msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption || msg.videoMessage?.caption || '';
  const ctxInfo = Object.values(msg).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;
  const quotedText = ctxInfo?.quotedMessage?.conversation || ctxInfo?.quotedMessage?.extendedTextMessage?.text || '';
  const nombre de usuario = m.pushName || '';

  const isSuperOwner = num === SUPER_OWNER || num === OWNER_NUM;
  const isOwner = isSuperOwner || db.owners.includes(num);
  let adminCache = null;
  const isAdminFn = async () => {
    Si (esPropietario || esSuperpropietario) devolver verdadero;
    si (adminCache === null) {
      const meta = await sock.groupMetadata(jid).catch(() => null);
      adminCache = !!meta?.participants.some((p) => p.admin && (normNum(p.id) === num || normNum(p.phoneNumber || '') === num || normNum(p.id) === SUPER_OWNER && num === SUPER_OWNER));
    }
    return adminCache;
  };
  const esSuperFn = () => esSuperOwner;

  si (enGrupo && !desdeMí) {
    const g = (db.groups[jid] ??= {});
    (g.seen ??= {})[num] = Date.now();
    si (g.antiviewonce && (m.message.imageMessage?.viewOnce || m.message.videoMessage?.viewOnce)) {
      try {
        const buf = await downloadMediaMessage(m, 'buffer', {});
        const isImg = !!m.message.imageMessage;
        await sock.sendMessage(jid, isImg ? { image: buf, caption: `👁️ Una sola vista de @${num}`, menciones: [`${num}@s.whatsapp.net`] } : { video: buf, caption: `👁️ Una sola vista de @${num}`, menciones: [`${num}@s.whatsapp.net`] });
      } catch {}
    }
    si (cuerpo && esperar a que se aplique (sock, m, jid, num, cuerpo, isAdminFn, isSuperFn)) regresar;
  }

  let cmd, args, p = BASE_PREFIXES[0];
  const used = prefixes().find((x) => body.startsWith(x));
  if (used) {
    p = usado;
    const [raw, ...rest] = body.slice(used.length).trim().split(/\s+/);
    cmd = strip(raw || ''); args = rest;
  } else if (body && NOPREFIX.map(strip).includes(strip(body.trim()))) {
    cmd = strip(body.trim()); args = [];
  } else return;
  if (!cmd) return;
  Si (SHORTCUTS[cmd]) cmd = SHORTCUTS[cmd];

  Si (db.bannedUsers.includes(num) && !isSuperOwner) regresar;
  Si (db.maintenance && !isSuperOwner) regresar;
  if (inGroup) {
    const g = db.groups[jid] || {};
    si (g.banned?.includes(num) && !isSuperOwner) regresar;
    if ((g.modoadmin || g.lockcmds) && !isSuperOwner && !(await isAdminFn())) return;
  }

  if (cmd === 'menu' || cmd === 'menu2') { await sendMenu(sock, jid, m, p, args, { userName, isSuperOwner }); return; }
  si (cmd === 'help') {
    const q = strip(args[0] || '').replace(/^[.#]/, '');
    if (!q) { await sendMenu(sock, jid, m, p, [], { userName, isSuperOwner }); return; }
    const real = SHORTCUTS[q] || q;
    await sock.sendMessage(jid, { text: helpFor(real, p) }, { quoted: m }); return;
  }
  si (cmd === 'yoowner') {
    const mine = normNum(sock.user?.id || '');
    const txt = isSuperOwner
      ? `👑 *SUPER PROPIETARIO ACREDITADO*\n\nHola *${userName || 'Fred'}*, estás conectado como *bot principal*.\n📱 Tu número: +39 392 748 3420\n🤖 Bot: +${mine}\n\nTienes acceso total: banear, grupos, broadcast, reiniciar, subbots y todo el menú de dueño.`
      : esPropietario
        ? `🛡️ *PROPIETARIO*\n📱 +${num}\nNo eres el super propietario (+39 392 748 3420).`
        : `👤 *USUARIO*\n📱 +${num}\nEl super propietario acreditado es +39 392 748 3420.`;
    await sock.sendMessage(jid, { text: txt }, { quoted: m }); return;
  }
  si (cmd === 'adminme' && isOwner && inGroup) {
    const targetJid = esSuperOwner? `${SUPER_OWNER}@s.whatsapp.net` : `${num}@s.whatsapp.net`;
    await sock.groupParticipantsUpdate(jid, [targetJid], 'promote').catch(async () => {
      const meta = await sock.groupMetadata(jid).catch(() => null);
      const me = meta?.participants?.find((x) => normNum(x.phoneNumber || '') === num || normNum(x.id) === num);
      si (yo) await sock.groupParticipantsUpdate(jid, [yo.id], 'promocionar');
    });
    await sock.sendMessage(jid, { text: '👑 Ya eres admin.' }, { quoted: m }); return;
  }
  si ((cmd === 'subbot' || cmd === 'code') && isOwner) {
    if (!args[0]) { await sock.sendMessage(jid, { text: 'Uso: *.subbot número* (con código de país)' }, { quoted: m }); devolver; }
    const phone = normNum(args[0]);
    const isMe = phone === SUPER_OWNER;
    startBot(isMe ? './auth_main' : `./auth_subbots/${phone}`, { type: isMe ? 'MAIN_OWNER' : 'SUBBOT', phone });
    await sock.sendMessage(jid, { text: isMe ? '👑 Vinculando MAIN_OWNER...' : `🔌 Vinculando subbot +${phone}.... el código saldrá en los logs del servicio.` }, { quoted: m }); devolver;
  }
  if (!registry.has(cmd)) return;

  try {
    await registry.run(cmd, { sock, jid, msg: m, args, quotedText, senderNum: num, ownerNum: SUPER_OWNER, isOwner, isSuperOwner, normNum, db, saveDB, startTime });
  } capturar (e) {
    console.error(`Error en ${p}${cmd}:`, e?.message || e);
    await sock.sendMessage(jid, { text: `❌ Falló *${p}${cmd}*: ${String(e?.message || 'error desconocido').slice(0, 200)}\nPrueba de nuevo o avisa al dueño con ${p}report.` }, { quoted: m });
  }
}

función SUPER_OWNER_BASE(sock) {
  // Si el mensaje viene "fromMe", fue enviado desde el número vinculado (el del dueño)
  try { const n = normNum(sock.user?.id || ''); return n || SUPER_OWNER; } catch { return SUPER_OWNER; }
}

función asíncrona startBot(dir, opts = {}) {
  const isSub = opts.type === 'SUBBOT';
  const { estado, guardarCreds } = await useMultiFileAuthState(process.env.AUTH_DIR ? `${process.env.AUTH_DIR}/${dir.replace(/^\.\//, '')}` : dir);
  const { versión } = await fetchLatestBaileysVersion();
  const calcetín = makeWASocket({
    versión, autenticación: { credenciales: estado.creds, claves: makeCacheableSignalKeyStore(estado.keys, pino({ nivel: 'silent' })) },
    registrador: pino({ nivel: 'silent' }), navegador: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: true,
  });
  sock.ev.on('creds.update', saveCreds);

  // 🔑 SOLO código de vinculación (8 letras), NUNCA QR.
  // El número es siempre el del super propietario, aunque falte la variable en Fly.
  // Fusión repo+local: un código por ciclo de QR (pedir otro anula el anterior),
  // no pedir a sockets ya cerrados, y si WhatsApp bloquea, esperar 60 s.
  si (!opts.phone) opts.phone = PAIRING_PHONE;
  console.log(`🔑 Vinculación por CODIGO para +${opts.phone} | registrado=${!!state.creds.registered} (sin QR)`);
  let lastCodeAt = 0;
  let nextAllowedAt = 0;
  let qrReady = falso; // WhatsApp solo acepta pedir código tras emitir el QR
  let qrActual = nulo; // QR último visto: un código por cada QR nuevo
  let codeForQr = null;
  let codeInFlight = false;
  dejar cerrado = falso; // este socket ya se cerró: no pedirle más códigos
  const pedirCodigo = async() => {
    si (cerrado || !opts.phone || state.creds.registered || codeInFlight || !qrReady) regresar;
    const ahora = Fecha.ahora();
    si (ahora < siguientePermitidoEn) regresar;
    if (lastCodeAt && codeForQr === qrActual) retorno; // ya hay un código vivo para este QR
    codeInFlight = true;
    try {
      const code = await sock.requestPairingCode(opts.phone);
      lastCodeAt = Date.now();
      codeForQr = qrActual;
      console.log(`\n🔑 CODIGO DE VINCULACION: ${code}`);
      console.log(`🔑 Numero: +${opts.phone} | Escribe ${code} en WhatsApp > Dispositivos vinculados > Enlazar con numero de telefono`);
      console.log('🔑 Este codigo caduca con el QR (~20-60s). Si mas abajo aparece otro, usa siempre el ULTIMO.\n');
    } capturar (e) {
      nextAllowedAt = Date.now() + 60000;
      if (!closed) console.error('⚠️ WhatsApp no ​​dio código (espero 60s y reintento):', e.message);
    } finalmente { codeInFlight = false; }
  };
  const codeTimer = setInterval(() => { if (!state.creds.registered) pedirCodigo(); }, 5000);
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) { qrReady = true; qrActual = qr; if (!state.creds.registered) await pedirCodigo(); }
    if (connection === 'open') { qrReady = false; clearInterval(codeTimer); }
    si (conexión === 'abierta') {
      const myNum = normNum(sock.user?.id || '');
      console.log(`✅ EN LÍNEA: ${isSub ? 'SUBBOT' : 'MAIN_OWNER'} +${myNum}${myNum === SUPER_OWNER ? ' 👑 SUPER OWNER' : ''}`);
    }
    // 🔄 Reconexión automática: el bot se queda prendido aunque se caiga la conexión.
    // OJO: si la sesión se cerró (loggedOut), hay que vincular otra vez (QR/código).
    si (conexión === 'cerrar') {
      cerrado = verdadero;
      clearInterval(codeTimer);
      const code = lastDisconnect?.error?.output?.statusCode;
      const motivo = lastDisconnect?.error?.message || 'sin motivo';
      if (code !== DisconnectReason.loggedOut) {
        console.log(`⚠️ Conexión cerrada (codigo ${code}: ${motivo}), reconectando en 3s…`);
        setTimeout(() => startBot(dir, opts), 3000);
      } else {
        console.log('⛔ Sesión cerrada (loggedOut). Borra auth_main y vuelve a vincular para generar un código nuevo.');
      }
    }
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    si (tipo !== 'notificar') regresar;
    para (constante m de mensajes) {
      intentar { esperar a manejar el mensaje(calcetín, m); }
      catch (e) { console.error('Error en mensaje:', e?.message || e); }
    }
  });
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    try {
      const g = db.groups[id]; if (!g) return;
      const jids = participants.map((x) => (typeof x === 'string' ? x : x.id));
      if (action === 'add' && g.antiraid) { await sock.groupParticipantsUpdate(id, jids, 'remove'); return; }
      si (acción === 'agregar' && g.bienvenido) {
        const meta = await sock.groupMetadata(id);
        await sock.sendMessage(id, { text: `🌸 ¡Bienvenido/a ${jids.map((j) => `@${normNum(j)}`).join(' ')} a *${meta.subject}*!${g.rules ? `\n\n📜 Reglas:\n${g.rules}` : '\nUsa *.menu* para ver los comandos.'}`, menciona: jids });
      }
      if (action === 'remove' && g.bye) await sock.sendMessage(id, { text: `👋 ${jids.map((j) => `@${normNum(j)}`).join(' ')} salió del grupo.`, mentions: jids });
    } catch (e) { console.error('Error en participantes:', e.message); }
  });
  devolver calcetín;
}

startBot('./auth_main', { type: 'MAIN_OWNER', phone: PAIRING_PHONE || SUPER_OWNER });
