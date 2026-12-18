import { text, reply, target, ctxInfo, needAdmin, group, isGroup, pick, getBuffer, user } from '../lib/h.js';
import { downloadMediaMessage } from '@whiskeysockets/baileys';

const toggle = (key, label) => async (ctx) => {
  if (!(await needAdmin(ctx))) return;
  const g = group(ctx);
  const a = (ctx.args[0] || '').toLowerCase();
  g[key] = a === 'on' ? true : a === 'off' ? false : !g[key];
  await ctx.saveDB(ctx.db);
  await text(ctx, `${g[key] ? '✅' : '⛔'} *${label}* ${g[key] ? 'activado' : 'desactivado'}.`);
};
const needTarget = async (ctx) => {
  const t = target(ctx);
  if (!t) await text(ctx, 'Menciona o responde al mensaje de alguien.');
  return t;
};
const botJid = (ctx) => ctx.sock.user.id.replace(/:\d+/, '');

export const groupCommands = {
  ban: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const t = await needTarget(ctx); if (!t) return;
    const n = ctx.normNum(t);
    if (n === ctx.ownerNum) return text(ctx, '😎 Al dueño no.');
    (group(ctx).banned ??= []).includes(n) || group(ctx).banned.push(n);
    await ctx.saveDB(ctx.db);
    await ctx.sock.groupParticipantsUpdate(ctx.jid, [t], 'remove').catch(() => {});
    await text(ctx, `🔨 +${n} baneado de este grupo.`);
  },
  unban: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const n = ctx.normNum(target(ctx) || ctx.args[0] || '');
    group(ctx).banned = (group(ctx).banned || []).filter((x) => x !== n);
    await ctx.saveDB(ctx.db);
    await text(ctx, `✅ +${n} desbaneado.`);
  },
  warn: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const t = await needTarget(ctx); if (!t) return;
    const n = ctx.normNum(t);
    const w = ((group(ctx).warns ??= {})[n] = (group(ctx).warns[n] || 0) + 1);
    await ctx.saveDB(ctx.db);
    if (w >= 3 && n !== ctx.ownerNum) {
      group(ctx).warns[n] = 0; await ctx.saveDB(ctx.db);
      await ctx.sock.groupParticipantsUpdate(ctx.jid, [t], 'remove').catch(() => {});
      return text(ctx, `⚠️ +${n} llegó a 3 advertencias y fue expulsado.`);
    }
    await text(ctx, `⚠️ +${n} tiene *${w}/3* advertencias.`);
  },
  unwarn: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const t = await needTarget(ctx); if (!t) return;
    const n = ctx.normNum(t);
    const w = ((group(ctx).warns ??= {})[n] = Math.max(0, (group(ctx).warns[n] || 0) - 1));
    await ctx.saveDB(ctx.db);
    await text(ctx, `✅ +${n} ahora tiene *${w}/3* advertencias.`);
  },
  warns: async (ctx) => {
    if (!isGroup(ctx)) return text(ctx, '❌ Solo funciona en grupos.');
    const w = Object.entries(group(ctx).warns || {}).filter(([, v]) => v > 0);
    await text(ctx, w.length ? `⚠️ *ADVERTENCIAS*\n${w.map(([n, v]) => `• +${n}: ${v}/3`).join('\n')}` : '✅ Nadie tiene advertencias.');
  },
  del: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const ci = ctxInfo(ctx);
    if (!ci.stanzaId) return text(ctx, 'Responde al mensaje que quieres borrar.');
    await ctx.sock.sendMessage(ctx.jid, { delete: { remoteJid: ctx.jid, fromMe: false, id: ci.stanzaId, participant: ci.participant } });
  },
  purge: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    await text(ctx, '🧹 WhatsApp no permite borrar el historial desde un bot. Usa *.del* respondiendo a un mensaje.');
  },
  welcome: toggle('welcome', 'Bienvenida'),
  bye: toggle('bye', 'Despedida'),
  antilink: toggle('antilink', 'Antilink (borra enlaces de grupos)'),
  modoadmin: toggle('modoadmin', 'Modo admin (solo admins usan comandos)'),
  antispam: toggle('antispam', 'Antispam (expulsa tras 6 mensajes en 8s)'),
  antitoxic: toggle('antitoxic', 'Antitóxico (borra insultos comunes)'),
  setrules: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    group(ctx).rules = ctx.args.join(' ');
    await ctx.saveDB(ctx.db);
    await text(ctx, '📜 Reglas guardadas.');
  },
  rules: (ctx) => text(ctx, group(ctx).rules ? `📜 *REGLAS*\n${group(ctx).rules}` : 'Este grupo no tiene reglas. Un admin puede usar *.setrules texto*.'),
  pin: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const ci = ctxInfo(ctx);
    if (!ci.stanzaId) return text(ctx, 'Responde al mensaje que quieres fijar.');
    await ctx.sock.sendMessage(ctx.jid, { pin: { remoteJid: ctx.jid, fromMe: false, id: ci.stanzaId, participant: ci.participant }, type: 1, time: 604800 });
  },
  unpin: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const ci = ctxInfo(ctx);
    if (!ci.stanzaId) return text(ctx, 'Responde al mensaje fijado.');
    await ctx.sock.sendMessage(ctx.jid, { pin: { remoteJid: ctx.jid, fromMe: false, id: ci.stanzaId, participant: ci.participant }, type: 2 });
  },
  poll: async (ctx) => {
    const [q, ...opts] = ctx.args.join(' ').split('|').map((s) => s.trim()).filter(Boolean);
    if (!q || opts.length < 2) return text(ctx, 'Uso: *.poll pregunta | opción 1 | opción 2*');
    await ctx.sock.sendMessage(ctx.jid, { poll: { name: q, values: opts.slice(0, 12), selectableCount: 1 } });
  },
  sorteo: async (ctx) => {
    if (!isGroup(ctx)) return text(ctx, '❌ Solo funciona en grupos.');
    const meta = await ctx.sock.groupMetadata(ctx.jid);
    const pool = meta.participants.map((p) => p.id).filter((i) => ctx.normNum(i) !== ctx.normNum(botJid(ctx)));
    const w = pick(pool);
    await ctx.sock.sendMessage(ctx.jid, { text: `🎉 *SORTEO*${ctx.args.length ? `: ${ctx.args.join(' ')}` : ''}\n🏆 Ganador: @${ctx.normNum(w)}`, mentions: [w] }, { quoted: ctx.msg });
  },
  lockcmds: toggle('lockcmds', 'Comandos bloqueados para miembros (solo admins)'),
  unlockcmds: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    group(ctx).lockcmds = false; await ctx.saveDB(ctx.db);
    await text(ctx, '🔓 Comandos desbloqueados.');
  },
  setppgc: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const ci = ctxInfo(ctx);
    const q = ci.quotedMessage?.imageMessage ? { key: { remoteJid: ctx.jid, id: ci.stanzaId, participant: ci.participant }, message: ci.quotedMessage } : ctx.msg.message?.imageMessage ? ctx.msg : null;
    if (!q) return text(ctx, 'Responde a una imagen con *.setppgc*');
    await ctx.sock.updateProfilePicture(ctx.jid, await downloadMediaMessage(q, 'buffer', {}));
    await text(ctx, '🖼️ Foto del grupo actualizada.');
  },
  fantasmas: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const meta = await ctx.sock.groupMetadata(ctx.jid);
    const seen = group(ctx).seen || {};
    const ghosts = meta.participants.filter((p) => !seen[ctx.normNum(p.id)]);
    await ctx.sock.sendMessage(ctx.jid, { text: `👻 *FANTASMAS* (sin mensajes desde que el bot los registra)\n${ghosts.slice(0, 40).map((p) => `• @${ctx.normNum(p.id)}`).join('\n') || 'Ninguno'}`, mentions: ghosts.slice(0, 40).map((p) => p.id) }, { quoted: ctx.msg });
  },
  kickfantasmas: async (ctx) => {
    if (!(await needAdmin(ctx))) return;
    const meta = await ctx.sock.groupMetadata(ctx.jid);
    const seen = group(ctx).seen || {};
    const ghosts = meta.participants.filter((p) => !p.admin && !seen[ctx.normNum(p.id)]).map((p) => p.id);
    if (!ghosts.length) return text(ctx, '✅ No hay fantasmas.');
    await ctx.sock.groupParticipantsUpdate(ctx.jid, ghosts, 'remove');
    await text(ctx, `👻 Expulsados ${ghosts.length} fantasmas.`);
  },
  logsgroup: (ctx) => text(ctx, `📊 Grupo: ${Object.keys(group(ctx).seen || {}).length} miembros activos registrados, ${Object.keys(group(ctx).warns || {}).length} con advertencias, ${(group(ctx).banned || []).length} baneados.`),
  antiviewonce: toggle('antiviewonce', 'Antiviewonce (reenvía fotos de una sola vista)'),
  antiraid: toggle('antiraid', 'Antiraid (expulsa a quien entre mientras está activo)'),
};
