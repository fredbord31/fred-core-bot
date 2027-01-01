import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from '../paths.js';
import { buildAnimeClip, ctxInfo, ffmpeg, mediaOf, pick, reply, text, user, withTmp } from '../lib/h.js';
import { progressForUser } from '../lib/progression.js';

const PHOTO_LIMIT = 3 * 1024 * 1024;
const photoPath = (id) => path.join(DATA_DIR, 'profile-banners', `${id}.jpg`);
const anime = ['dance', 'happy', 'smile', 'highfive', 'thumbsup'];
const verified = (ctx) => /^\d{8,15}$/.test(ctx.verifiedSender || '') && ctx.verifiedSender === ctx.senderNum;
const unverified = (ctx) => text(ctx, 'No pude identificar tu cuenta. Prueba este comando en privado con el bot.');
const fmt = (n) => new Intl.NumberFormat('es').format(n || 0);

export function parseBirthday(value, now = new Date()) {
  const match = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(value);
  if (!match) return null;
  const [, day, month, yy] = match;
  const current = now.getUTCFullYear();
  let year = Number(yy);
  if (yy.length === 2) { year += Math.floor(current / 100) * 100; if (new Date(Date.UTC(year, Number(month) - 1, Number(day))) > now) year -= 100; }
  if (year < current - 120 || year > current) return null;
  const date = new Date(Date.UTC(year, Number(month) - 1, Number(day)));
  if (date > now || date.getUTCDate() !== Number(day) || date.getUTCMonth() + 1 !== Number(month)) return null;
  return `${day}/${month}/${year}`;
}

export async function recordProfileUse(ctx, now = Date.now()) {
  if (!verified(ctx)) return;
  const u = user(ctx);
  const stats = (u.activity ??= {});
  if (now - (stats.lastXP || 0) < 30_000) return;
  stats.messages = (stats.messages || 0) + 1;
  progressForUser(u);
  stats.xp += 10;
  stats.lastXP = now;
  await ctx.saveDB(ctx.db);
}

export const profileCommands = {
  async profile(ctx) {
    if (!verified(ctx)) return unverified(ctx);
    const u = user(ctx);
    const progress = progressForUser(u);
    const name = (ctx.userName || 'Tu cuenta').replace(/[\r\n*]/g, ' ').slice(0, 60);
    const caption = `╭─ 👤 *PERFIL DE ${name}*\n│ ⭐ Nivel: *${progress.level}* · ${fmt(progress.currentXp)}/${fmt(progress.neededXp)} XP al siguiente nivel\n│ 🎯 Actividad registrada: ${fmt(u.activity?.messages)}\n│ 💰 Monedas: ${fmt(u.coins)} · Banco: ${fmt(u.bank)}\n│ 🎴 Personajes: ${fmt(u.chars?.length)}\n│ 🎂 Cumpleaños: ${u.birthday ? u.birthday.slice(0, 5) : 'Sin configurar'}\n│ 💍 Estado: ${u.partner ? 'Casado/a' : 'Soltero/a'}\n╰─ #setprofilebanner · #sethbirt`;
    let content = { text: caption };
    try {
      if (u.profileBanner === 'anime') content = await buildAnimeClip(pick(anime), caption, undefined, 480);
      if (u.profileBanner === 'photo') content = { image: await fs.readFile(photoPath(ctx.senderNum)), caption };
    } catch (err) { console.warn('Banner de perfil no disponible:', err.message); }
    return reply(ctx, content);
  },
  async sethbirt(ctx) {
    if (!verified(ctx)) return unverified(ctx);
    const value = ctx.args[0]?.toLowerCase() || '';
    const date = parseBirthday(value);
    if (!date && value !== 'quitar') return text(ctx, 'Usa #sethbirt DD/MM/AA o DD/MM/AAAA. Ejemplo: #sethbirt 09/04/00. En el perfil solo se muestra el día y el mes. Para quitarlo: #sethbirt quitar.');
    const u = user(ctx);
    if (date) u.birthday = date.slice(0, 5); else delete u.birthday;
    await ctx.saveDB(ctx.db);
    return text(ctx, date ? `🎂 Cumpleaños guardado: ${u.birthday}.` : 'Cumpleaños eliminado.');
  },
  async setprofilebanner(ctx) {
    if (!verified(ctx)) return unverified(ctx);
    const mode = ctx.args[0]?.toLowerCase();
    const u = user(ctx);
    const file = photoPath(ctx.senderNum);
    if (mode === 'aleatorio' || mode === 'quitar') {
      if (mode === 'aleatorio') u.profileBanner = 'anime'; else delete u.profileBanner;
      await ctx.saveDB(ctx.db);
      await fs.unlink(file).catch(() => {});
      return text(ctx, mode === 'aleatorio' ? '✅ Tu perfil mostrará un banner de anime animado al azar.' : '✅ Banner eliminado.');
    }
    const image = ctx.msg.message?.imageMessage || ctxInfo(ctx).quotedMessage?.imageMessage;
    if (!image || (mode && mode !== 'foto')) return text(ctx, 'Usa #setprofilebanner aleatorio, #setprofilebanner quitar, o envía/responde a una foto con #setprofilebanner foto.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.mimetype) || !Number.isSafeInteger(Number(image.fileLength)) || Number(image.fileLength) < 1 || Number(image.fileLength) > PHOTO_LIMIT) return text(ctx, 'Elige una foto JPG, PNG o WebP de hasta 3 MB.');
    const media = await mediaOf(ctx).catch(() => null);
    if (!media?.buffer?.length || media.buffer.length > PHOTO_LIMIT) return text(ctx, 'No pude leer esa foto. Intenta reenviarla.');
    const photo = await withTmp(media.buffer, 'img', (f) => ffmpeg(['-i', f, '-vf', 'scale=640:640:force_original_aspect_ratio=decrease', '-frames:v', '1', '-an', '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1'])).catch(() => null);
    if (!photo?.length || photo.length > 512 * 1024) return text(ctx, 'No pude preparar esa foto. Prueba con otra.');
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, photo);
    u.profileBanner = 'photo';
    await ctx.saveDB(ctx.db);
    return text(ctx, '🖼️ Foto guardada como banner de tu perfil.');
  },
};
