import { text, reply, target, needOwner, getBuffer, ctxInfo, user } from '../lib/h.js';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import fs from 'node:fs/promises';
import { DB_PATH } from '../db.js';
import { setLevel } from '../lib/progression.js';

// Persona a la que se aplica: 1) la mención real (normalizada al número), 2) un número escrito que no sea la cantidad, 3) quien escribe
const targetNum = (ctx, args, amount) => {
  const t = target(ctx);
  if (t) return ctx.normNum(t);
  const digits = args.filter((a) => a !== String(amount)).map((a) => a.replace(/\D/g, '')).find((d) => /^\d{8,15}$/.test(d));
  return digits || ctx.senderNum;
};

const num = (ctx, i = 0) => ctx.normNum(target(ctx) || ctx.args[i] || '');
const list = (db, k) => (db[k] ??= []);

export const ownerCommands = {
  darme: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = Math.floor(Number(ctx.args.find((a) => /^\d+$/.test(a))));
    if (!n || n < 1) return text(ctx, 'Uso: *#darme cantidad*');
    const u = user(ctx); u.coins += n; await ctx.saveDB(ctx.db);
    await text(ctx, `💰 @${n} monedas. Cartera: *${u.coins}*`);
  },
  maintenance: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    ctx.db.maintenance = !ctx.db.maintenance;
    await ctx.saveDB(ctx.db);
    await text(ctx, ctx.db.maintenance ? '🛠️ Mantenimiento ON: solo el dueño usa comandos.' : '✅ Mantenimiento OFF.');
  },
  banuser: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx); if (!n) return text(ctx, 'Uso: *.banuser @usuario* o número');
    if (n === ctx.ownerNum) return text(ctx, '😎 No puedes banear al dueño.');
    !list(ctx.db, 'bannedUsers').includes(n) && ctx.db.bannedUsers.push(n);
    await ctx.saveDB(ctx.db); await text(ctx, `🚫 @${n} ya no puede usar el bot.`);
  },
  unbanuser: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx);
    ctx.db.bannedUsers = list(ctx.db, 'bannedUsers').filter((x) => x !== n);
    await ctx.saveDB(ctx.db); await text(ctx, `✅ @${n} puede usar el bot otra vez.`);
  },
  vipadd: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx); if (!n) return text(ctx, 'Uso: *.vipadd @usuario*');
    !list(ctx.db, 'vips').includes(n) && ctx.db.vips.push(n);
    await ctx.saveDB(ctx.db); await text(ctx, `⭐ @${n} ahora es VIP.`);
  },
  vipdel: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx);
    ctx.db.vips = list(ctx.db, 'vips').filter((x) => x !== n);
    await ctx.saveDB(ctx.db); await text(ctx, `➖ @${n} ya no es VIP.`);
  },
  viplist: (ctx) => text(ctx, `⭐ *VIPs*\n${list(ctx.db, 'vips').map((n) => `• @${n}`).join('\n') || 'Ninguno'}`),
  setowner: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx); if (!n) return text(ctx, 'Uso: *#setowner @persona*');
    ctx.db.extraOwners ??= [];
    if (!ctx.db.extraOwners.includes(n)) ctx.db.extraOwners.push(n);
    await ctx.saveDB(ctx.db); await text(ctx, `👑 @${n} ahora es dueño del bot.`);
  },
  ownerdel: (ctx) => text(ctx, 'Solo Fred es dueño del bot. No hay otros dueños que quitar.'),
  auditowner: (ctx) => text(ctx, `👑 *DUEÑO ÚNICO*\n• +${ctx.ownerNum}\n\n🚫 Baneados: ${list(ctx.db, 'bannedUsers').length}\n⭐ VIPs: ${list(ctx.db, 'vips').length}`),
  block: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx); if (!n) return text(ctx, 'Uso: *.block número*');
    await ctx.sock.updateBlockStatus(`${n}@s.whatsapp.net`, 'block'); await text(ctx, `🚫 @${n} bloqueado.`);
  },
  unblock: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx); if (!n) return text(ctx, 'Uso: *.unblock número*');
    await ctx.sock.updateBlockStatus(`${n}@s.whatsapp.net`, 'unblock'); await text(ctx, `✅ @${n} desbloqueado.`);
  },
  setname: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    if (!ctx.args.length) return text(ctx, 'Uso: *.setname nombre*');
    await ctx.sock.updateProfileName(ctx.args.join(' ')); await text(ctx, '✅ Nombre actualizado.');
  },
  setbio: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    await ctx.sock.updateProfileStatus(ctx.args.join(' ')); await text(ctx, '✅ Bio actualizada.');
  },
  setppbot: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const ci = ctxInfo(ctx);
    const q = ci.quotedMessage?.imageMessage ? { key: { remoteJid: ctx.jid, id: ci.stanzaId, participant: ci.participant }, message: ci.quotedMessage } : ctx.msg.message?.imageMessage ? ctx.msg : null;
    if (!q) return text(ctx, 'Responde a una imagen con *.setppbot*');
    await ctx.sock.updateProfilePicture(ctx.sock.user.id, await downloadMediaMessage(q, 'buffer', {}));
    await text(ctx, '🖼️ Foto del bot actualizada.');
  },
  broadcast: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const msg = ctx.args.join(' '); if (!msg) return text(ctx, 'Uso: *.broadcast mensaje*');
    const chats = Object.keys(ctx.db.users).map((n) => `${n}@s.whatsapp.net`);
    let ok = 0;
    for (const j of chats) { try { await ctx.sock.sendMessage(j, { text: `📢 *Anuncio*\n${msg}` }); ok++; await new Promise((r) => setTimeout(r, 1200)); } catch {} }
    await text(ctx, `📢 Enviado a ${ok}/${chats.length} usuarios que han usado el bot.`);
  },
  bcgroup: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const msg = ctx.args.join(' '); if (!msg) return text(ctx, 'Uso: *.bcgroup mensaje*');
    const groups = Object.keys(await ctx.sock.groupFetchAllParticipating());
    let ok = 0;
    for (const j of groups) { try { await ctx.sock.sendMessage(j, { text: `📢 *Anuncio*\n${msg}` }); ok++; await new Promise((r) => setTimeout(r, 1500)); } catch {} }
    await text(ctx, `📢 Enviado a ${ok}/${groups.length} grupos.`);
  },
  join: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const code = (ctx.args[0] || '').match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/)?.[1];
    if (!code) return text(ctx, 'Uso: *.join https://chat.whatsapp.com/...*');
    await ctx.sock.groupAcceptInvite(code); await text(ctx, '✅ Me uní al grupo.');
  },
  leave: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    if (!ctx.jid.endsWith('@g.us')) return text(ctx, 'Úsalo dentro de un grupo.');
    await text(ctx, '👋 Adiós.'); await ctx.sock.groupLeave(ctx.jid);
  },
  dbbackup: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    if (ctx.jid.endsWith('@g.us')) return text(ctx, 'Pide la copia por privado para no compartir datos del bot en el grupo.');
    await ctx.saveDB(ctx.db);
    await reply(ctx, { document: await fs.readFile(DB_PATH), mimetype: 'application/json', fileName: `db-${Date.now()}.json` });
  },
  logs: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    await text(ctx, `📋 Usuarios: ${Object.keys(ctx.db.users).length}\nGrupos con config: ${Object.keys(ctx.db.groups).length}\nUptime: ${Math.floor((Date.now() - ctx.startTime) / 1000)}s\nRAM: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB`);
  },
  restart: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    await text(ctx, '♻️ Reiniciando la conexión… vuelvo en unos segundos.');
    setTimeout(() => ctx.sock.end(new Error('reinicio pedido por el dueño')), 1500);
  },
  syncidentity: (ctx) => text(ctx, `🪪 Bot: ${ctx.sock.user.name || 'sin nombre'}\n📱 ${ctx.normNum(ctx.sock.user.id)}\n👑 Dueño: +${ctx.ownerNum}`),
  badge: (ctx) => text(ctx, ctx.isSuperOwner ? '👑 *SUPER OWNER ACREDITADO*' : ctx.isOwner ? '🛡️ *OWNER*' : (ctx.db.vips || []).includes(ctx.senderNum) ? '⭐ *VIP*' : '👤 *USUARIO*'),
  setprefix: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const p = ctx.args[0]; if (!p || p.length > 3) return text(ctx, 'Uso: *.setprefix !*');
    ctx.db.prefix = p; await ctx.saveDB(ctx.db);
    await text(ctx, `✅ Prefijo extra: *${p}* (además de . y #).`);
  },
  setbanner: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const u = ctx.args[0];
    if (!/^https?:\/\//.test(u || '')) { ctx.db.customBanner = null; await ctx.saveDB(ctx.db); return text(ctx, '✅ Banner personalizado quitado (vuelven los animados). Para fijar uno: *.setbanner URL.gif|mp4|jpg*'); }
    ctx.db.customBanner = u; await ctx.saveDB(ctx.db);
    await text(ctx, '✅ Banner del menú fijado.');
  },
  delsubbot: async (ctx) => {
    if (!(await needOwner(ctx))) return;
    const n = num(ctx); if (!n) return text(ctx, 'Uso: *.delsubbot número*');
    const outcome = await ctx.stopSubbot(n);
    if (outcome === 'protected') return text(ctx, '⛔ No puedes borrar este bot con .delsubbot. Si está siendo promovido, espera a que termine.');
    if (outcome === 'missing') return text(ctx, '❌ No existe un subbot con ese número.');
    await text(ctx, `🗑️ Sesión de subbot +${n} eliminada.`);
  },
  bots: (ctx) => text(ctx, `🤖 *BOTS CONECTADOS*\n${ctx.listBots().map((b) => `• +${b.number}${b.main ? ' (principal)' : ' (subbot)'}`).join('\n')}`),
  setmoney: async (ctx) => {
    const n = Math.floor(Number(ctx.args.find((a) => /^-?\d+$/.test(a))));
    const who = targetNum(ctx, ctx.args, n);
    if (!Number.isFinite(n)) return text(ctx, 'Uso: *#setmoney cantidad @persona* (puede ser negativa para bajar)');
    const u = user(ctx, who);
    u.coins = Math.max(0, n);
    await ctx.saveDB(ctx.db);
    await text(ctx, `💰 Monedas de @${who} ahora: *${u.coins}*`);
  },
  setlevel: async (ctx) => {
    const lvl = Math.floor(Number(ctx.args.find((a) => /^-?\d+$/.test(a))));
    const who = targetNum(ctx, ctx.args, lvl);
    if (!Number.isFinite(lvl) || lvl < 1) return text(ctx, 'Uso: *#setlevel nivel @persona* (mínimo 1)');
    const u = user(ctx, who);
    setLevel(u, lvl);
    await ctx.saveDB(ctx.db);
    await text(ctx, `⭐ Nivel de @${who} ahora: *${lvl}*`);
  },
  mybot: (ctx) => text(ctx, `🤖 Estás hablando con +${ctx.botPhone} (${ctx.isPrimaryBot ? 'principal' : 'subbot'})`),
};
