import crypto from 'node:crypto';
import os from 'node:os';
import { botGroupMetadata, canAdmin, target, updateGroupMember } from '../lib/h.js';

export const coreCommands = {
  ping: async ({ sock, jid, msg, receivedAt }) => {
    await sock.sendMessage(jid, { text: `⚡ Pong: *${Date.now() - receivedAt}ms*` }, { quoted: msg });
  },
  runtime: async ({ sock, jid, msg, startTime }) => {
    const sec = Math.floor((Date.now() - startTime) / 1000);
    await sock.sendMessage(jid, { text: `⏱️ Uptime: *${sec}s*` }, { quoted: msg });
  },
  system: async ({ sock, jid, msg }) => {
    const mem = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
    await sock.sendMessage(jid, { text: `🖥️ ${os.platform()} | RAM: *${mem} MB*` }, { quoted: msg });
  },
  calc: async ({ sock, jid, msg, args }) => {
    const expr = args.join(' ');
    if (!/^[0-9+\-*/().%\s]+$/.test(expr)) {
      return sock.sendMessage(jid, { text: '❌ Expresión inválida.' }, { quoted: msg });
    }
    const res = Function(`"use strict"; return (${expr});`)();
    await sock.sendMessage(jid, { text: `🧮 ${expr} = *${res}*` }, { quoted: msg });
  },
  uuid: async ({ sock, jid, msg }) => {
    await sock.sendMessage(jid, { text: `🆔 ${crypto.randomUUID()}` }, { quoted: msg });
  },
  hash: async ({ sock, jid, msg, args }) => {
    const txt = args.join(' ');
    if (!txt) return sock.sendMessage(jid, { text: 'Uso: .hash texto' }, { quoted: msg });
    const h = crypto.createHash('sha256').update(txt).digest('hex');
    await sock.sendMessage(jid, { text: `🔐 SHA256:\n${h}` }, { quoted: msg });
  },
  base64: async ({ sock, jid, msg, args }) => {
    const txt = args.join(' ');
    if (!txt) return sock.sendMessage(jid, { text: 'Uso: .base64 texto' }, { quoted: msg });
    await sock.sendMessage(jid, { text: Buffer.from(txt).toString('base64') }, { quoted: msg });
  },
  kick: async (ctx) => {
    const { sock, jid, msg, ownerNum, normNum } = ctx;
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: '❌ Solo funciona en grupos.' }, { quoted: msg });
    if (!(await canAdmin(ctx))) return sock.sendMessage(jid, { text: '⛔ Solo admins del grupo o el dueño.' }, { quoted: msg });
    const member = target(ctx);
    if (!member) return sock.sendMessage(jid, { text: 'Menciona o responde al mensaje del usuario.' }, { quoted: msg });
    if (normNum(member) === ownerNum) return sock.sendMessage(jid, { text: '😎 Al dueño no.' }, { quoted: msg });
    if (!(await updateGroupMember(ctx, member, 'remove'))) return;
    await sock.sendMessage(jid, { text: '👢 Expulsado.' }, { quoted: msg });
  },
  abrir: async (ctx) => {
    const { sock, jid, msg } = ctx;
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: '❌ Solo funciona en grupos.' }, { quoted: msg });
    if (!(await canAdmin(ctx))) return sock.sendMessage(jid, { text: '⛔ Solo admins del grupo o el dueño.' }, { quoted: msg });
    if (!(await botGroupMetadata(ctx))) return;
    await sock.groupSettingUpdate(jid, 'not_announcement');
    await sock.sendMessage(jid, { text: '🔓 Grupo abierto.' }, { quoted: msg });
  },
  cerrar: async (ctx) => {
    const { sock, jid, msg } = ctx;
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: '❌ Solo funciona en grupos.' }, { quoted: msg });
    if (!(await canAdmin(ctx))) return sock.sendMessage(jid, { text: '⛔ Solo admins del grupo o el dueño.' }, { quoted: msg });
    if (!(await botGroupMetadata(ctx))) return;
    await sock.groupSettingUpdate(jid, 'announcement');
    await sock.sendMessage(jid, { text: '🔒 Grupo cerrado.' }, { quoted: msg });
  },
  hidetag: async (ctx) => {
    const { sock, jid, msg, args } = ctx;
    if (!jid.endsWith('@g.us')) return sock.sendMessage(jid, { text: '❌ Solo funciona en grupos.' }, { quoted: msg });
    if (!(await canAdmin(ctx))) return sock.sendMessage(jid, { text: '⛔ Solo admins del grupo o el dueño.' }, { quoted: msg });
    const meta = await sock.groupMetadata(jid);
    const mentions = meta.participants.map((p) => p.id);
    await sock.sendMessage(jid, { text: args.join(' ') || '📢', mentions }, { quoted: msg });
  },
  daily: async ({ sock, jid, msg, senderNum, db, saveDB }) => {
    db.users[senderNum] ??= { coins: 0, lastDaily: 0 };
    const now = Date.now();
    if (now - db.users[senderNum].lastDaily < 86400000) {
      return sock.sendMessage(jid, { text: '⏳ Ya reclamaste tu daily hoy.' }, { quoted: msg });
    }
    db.users[senderNum].coins += 500;
    db.users[senderNum].lastDaily = now;
    await saveDB(db);
    await sock.sendMessage(jid, { text: `💰 +500 monedas. Saldo: *${db.users[senderNum].coins}*` }, { quoted: msg });
  },
  bal: async ({ sock, jid, msg, senderNum, db }) => {
    const coins = db.users[senderNum]?.coins ?? 0;
    await sock.sendMessage(jid, { text: `💎 Saldo: *${coins}*` }, { quoted: msg });
  },
};
