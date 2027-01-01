import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { learnParticipants, normNum } from './lid.js';

const require = createRequire(import.meta.url);
export const FFMPEG = require('@ffmpeg-installer/ffmpeg').path;
const UA = { 'User-Agent': 'FredCoreBot/2.0' };

export const getJSON = async (url, opts = {}) => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
export const getBuffer = async (url) => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};
export const reply = (ctx, content) => ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
// Cada "@número" del texto menciona a esa persona
export const mentionsIn = (t) => [...new Set(String(t).match(/(?<=@)\d{5,}/g) || [])].map((n) => `${n}@s.whatsapp.net`);
export const text = (ctx, t) => reply(ctx, { text: t, mentions: mentionsIn(t) });
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const isGroup = (ctx) => ctx.jid.endsWith('@g.us');
export const ctxInfo = (ctx) => {
  const m = ctx.msg.message || {};
  const inner = Object.values(m).find((v) => v && typeof v === 'object' && v.contextInfo);
  return inner?.contextInfo || {};
};
export const target = (ctx) => {
  const ci = ctxInfo(ctx);
  return ci.mentionedJid?.[0] || ci.participant || null;
};
export const user = (ctx, num = ctx.senderNum) => {
  ctx.db.users[num] ??= { coins: 0, lastDaily: 0 };
  const u = ctx.db.users[num];
  u.bank ??= 0; u.items ??= {}; u.chars ??= []; u.cd ??= {};
  return u;
};
export const cooldown = (u, key, ms) => {
  const left = (u.cd[key] || 0) + ms - Date.now();
  if (left > 0) return left;
  u.cd[key] = Date.now();
  return 0;
};
export const fmtMs = (ms) => {
  const s = Math.ceil(ms / 1000);
  return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};
export const group = (ctx) => (ctx.db.groups[ctx.jid] ??= {});

export async function isGroupAdmin(ctx, jid = ctx.jid, num = ctx.senderNum) {
  if (!jid.endsWith('@g.us')) return false;
  const meta = await ctx.sock.groupMetadata(jid);
  return meta.participants.some((p) => p.admin && ctx.normNum(p.id) === num || p.admin && ctx.normNum(p.phoneNumber || '') === num);
}
export async function canAdmin(ctx) {
  if (ctx.isOwner) return true;
  return isGroupAdmin(ctx);
}
export async function needAdmin(ctx) {
  if (!isGroup(ctx)) { await text(ctx, '❌ Solo funciona en grupos.'); return false; }
  if (!(await canAdmin(ctx))) { await text(ctx, '⛔ Solo admins del grupo o el dueño.'); return false; }
  return true;
}
const matchesMember = (person, jid) => {
  const n = normNum(jid);
  return Boolean(n) && [person.id, person.lid, person.phoneNumber].some((id) => id && normNum(id) === n);
};
export async function botGroupMetadata(ctx) {
  const meta = await ctx.sock.groupMetadata(ctx.jid).catch(() => null);
  if (!meta) { await text(ctx, 'No pude comprobar los permisos del grupo. Intenta de nuevo.'); return null; }
  learnParticipants(meta.participants);
  const self = [ctx.sock.user?.id, ctx.sock.user?.lid];
  if (!meta.participants.some((p) => p.admin && self.some((id) => matchesMember(p, id)))) {
    await text(ctx, '⛔ Un administrador del grupo debe dar permisos de admin al bot para usar ese comando.');
    return null;
  }
  return meta;
}
export async function updateGroupMember(ctx, jid, action) {
  const meta = await botGroupMetadata(ctx);
  if (!meta) return false;
  const member = meta.participants.find((p) => matchesMember(p, jid));
  if (!member) { await text(ctx, 'No encontré a esa persona en el grupo.'); return false; }
  if (action === 'promote' && member.admin) return true;
  let result;
  try { result = await ctx.sock.groupParticipantsUpdate(ctx.jid, [member.id], action); }
  catch (err) { console.warn('WhatsApp rechazó el cambio de grupo:', err.message); }
  if (result?.length && result.every(({ status }) => String(status) === '200')) return true;
  await text(ctx, 'WhatsApp no confirmó ese cambio. Comprueba los permisos y el rol de la persona en ese grupo.');
  return false;
}
export async function needOwner(ctx) {
  if (!ctx.isOwner) { await text(ctx, '⛔ Solo el dueño del bot.'); return false; }
  return true;
}

export function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = []; let err = '';
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (c) => (c === 0 ? resolve(Buffer.concat(out)) : reject(new Error(err.slice(0, 200) || `ffmpeg ${c}`))));
    p.stdin.on('error', () => {});
    p.stdin.end(input);
  });
}
export async function withTmp(buffer, ext, fn) {
  const f = path.join(os.tmpdir(), `${crypto.randomUUID()}.${ext}`);
  await fs.writeFile(f, buffer);
  try { return await fn(f); } finally { fs.unlink(f).catch(() => {}); }
}
export const gifToMp4 = (gif, width) => withTmp(gif, 'gif', async (f) => {
  const o = f + '.mp4';
  await ffmpeg(['-i', f, '-movflags', 'faststart', '-pix_fmt', 'yuv420p', '-vf', width ? `scale=${width}:-2:flags=lanczos` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', o]);
  try { return await fs.readFile(o); } finally { fs.unlink(o).catch(() => {}); }
});

export async function buildAnimeClip(category, caption, mentions, width) {
  const d = await getJSON(`https://nekos.best/api/v2/${category}`);
  const r = d.results[0];
  const mp4 = await gifToMp4(await getBuffer(r.url), width);
  return { video: mp4, gifPlayback: true, caption: `${caption}${r.anime_name ? `\n🎞️ ${r.anime_name}` : ''}`, mentions };
}

export async function sendAnimeClip(ctx, category, caption, mentions, width) {
  return ctx.sock.sendMessage(ctx.jid, await buildAnimeClip(category, caption, mentions, width), { quoted: ctx.msg });
}

export async function mediaOf(ctx) {
  const m = ctx.msg;
  const direct = m.message?.imageMessage || m.message?.videoMessage || m.message?.audioMessage || m.message?.stickerMessage;
  if (direct) return { buffer: await downloadMediaMessage(m, 'buffer', {}), msg: m.message };
  const ci = ctxInfo(ctx);
  const q = ci.quotedMessage;
  if (q && (q.imageMessage || q.videoMessage || q.audioMessage || q.stickerMessage)) {
    const fake = { key: { remoteJid: ctx.jid, id: ci.stanzaId, participant: ci.participant }, message: q };
    return { buffer: await downloadMediaMessage(fake, 'buffer', {}), msg: q };
  }
  return null;
}
