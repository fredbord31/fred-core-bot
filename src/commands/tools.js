import tls from 'node:tls';
import figlet from 'figlet';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

import { text, reply, getJSON, getBuffer, ffmpeg, withTmp, mediaOf, user } from '../lib/h.js';
import { DATA_DIR } from '../paths.js';


const host = (s = '') => s.replace(/^https?:\/\//, '').split('/')[0];

async function sticker(ctx) {
  const media = await mediaOf(ctx);
  if (!media || !(media.msg.imageMessage || media.msg.videoMessage || media.msg.stickerMessage)) return text(ctx, 'Envía o responde a una imagen/video/gif con *.s*');
  const video = !!media.msg.videoMessage;
  const vf = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=0x00000000,format=rgba';
  const out = await withTmp(media.buffer, video ? 'mp4' : 'png', async (f) => {
    const o = f + '.webp';
    await ffmpeg(video ? ['-i', f, '-t', '6', '-vf', `fps=12,${vf}`, '-loop', '0', '-c:v', 'libwebp', '-quality', '50', '-an', o] : ['-i', f, '-vf', vf, '-c:v', 'libwebp', '-quality', '75', o]);
    try { return await fs.readFile(o); } finally { fs.unlink(o).catch(() => {}); }
  });
  await reply(ctx, { sticker: out });
}
async function toimg(ctx) {
  const media = await mediaOf(ctx);
  if (!media?.msg.stickerMessage) return text(ctx, 'Responde a un sticker con *.toimg*');
  const out = await withTmp(media.buffer, 'webp', async (f) => {
    const o = f + '.png'; await ffmpeg(['-i', f, o]);
    try { return await fs.readFile(o); } finally { fs.unlink(o).catch(() => {}); }
  });
  await reply(ctx, { image: out, caption: '🖼️ Listo' });
}
const audioDir = (num) => path.join(DATA_DIR, 'sticker-audio', num);
const audioPath = (num, id) => path.join(audioDir(num), `${id}.audio`);
const cleanName = (s) => String(s || '').replace(/[\r\n*]/g, ' ').trim().slice(0, 40);
const MAX_SAVED_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_SAVED_AUDIO_ITEMS = 20;
const STICKER_VF = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=0x00000000,format=rgba';
const MAX_STICKER_BYTES = 1_000_000;
const VIDEO_STICKER_SECONDS = 10;

// Foto o video a webp. Si el animado pesa demasiado para WhatsApp, se baja la calidad.
export async function toStickerWebp(buffer, video) {
  return withTmp(buffer, video ? 'mp4' : 'img', async (file) => {
    const out = `${file}.webp`;
    try {
      let webp;
      for (const [fps, quality, seconds] of [[12, 50, VIDEO_STICKER_SECONDS], [8, 30, VIDEO_STICKER_SECONDS], [6, 10, 8], [5, 1, 4]]) {
        await ffmpeg(video
          ? ['-i', file, '-t', String(seconds), '-vf', `fps=${fps},${STICKER_VF}`, '-loop', '0', '-c:v', 'libwebp', '-quality', String(quality), '-an', out]
          : ['-i', file, '-vf', STICKER_VF, '-c:v', 'libwebp', '-quality', '75', out]);
        webp = await fs.readFile(out);
        if (!video || webp.length <= MAX_STICKER_BYTES) return webp;
      }
      return webp; // la versión más ligera posible
    } finally { await fs.unlink(out).catch(() => {}); }
  });
}

// WhatsApp admite hasta 30 s y 1 MB; se corta un poco antes porque AAC añade unas milésimas.
// Devuelve null si el archivo no tiene sonido.
export async function toStickerSound(buffer, seconds = 29.5) {
  return withTmp(buffer, 'media', async (file) => {
    const out = `${file}.m4a`;
    try {
      await ffmpeg(['-i', file, '-vn', '-t', String(seconds), '-ac', '1', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', out]);
      return await fs.readFile(out);
    } catch (e) {
      if (/does not contain any stream/i.test(e.message)) return null;
      throw e;
    } finally { await fs.unlink(out).catch(() => {}); }
  });
}

async function videoSoundSticker(ctx) {
  const media = await mediaOf(ctx);
  if (!media?.msg.videoMessage) return text(ctx, 'Envía o responde a un video con *.sa* para crear un sticker con su audio.');
  const sound = await toStickerSound(media.buffer, VIDEO_STICKER_SECONDS);
  if (!sound) return text(ctx, '🔇 Ese video no tiene audio.');
  await reply(ctx, { sticker: await toStickerWebp(media.buffer, true), sound });
}

async function saveStickerAudio(ctx) {
  const media = await mediaOf(ctx);
  if (!media || !(media.msg.audioMessage || media.msg.videoMessage)) return text(ctx, 'Responde a un audio o video con *.guardarudio nombre* para guardarlo en tu lista.');
  if (media.buffer.length > MAX_SAVED_AUDIO_BYTES) return text(ctx, 'Ese audio supera el límite de guardado de 25 MB.');
  const u = user(ctx);
  u.stickerSounds ??= [];
  if (u.stickerSounds.length >= MAX_SAVED_AUDIO_ITEMS || u.stickerSounds.reduce((sum, item) => sum + (item.bytes || 0), 0) + media.buffer.length > MAX_SAVED_AUDIO_BYTES) {
    return text(ctx, 'Tu lista alcanzó el límite de almacenamiento. Borra audios con *.audios borrar número* antes de guardar más.');
  }
  const id = crypto.randomUUID();
  const name = cleanName(ctx.args.join(' ')) || `Audio ${u.stickerSounds.length + 1}`;
  await fs.mkdir(audioDir(ctx.senderNum), { recursive: true });
  await fs.writeFile(audioPath(ctx.senderNum, id), media.buffer, { flag: 'wx' });
  u.stickerSounds.push({ id, name, bytes: media.buffer.length, createdAt: Date.now() });
  await ctx.saveDB(ctx.db);
  return text(ctx, `🔊 Guardé *${name}* (#${u.stickerSounds.length}). Úsalo con *.sa número* sobre una foto.`);
}
async function stickerAudios(ctx) {
  const u = user(ctx);
  u.stickerSounds ??= [];
  const action = (ctx.args[0] || '').toLowerCase();
  if (action === 'borrar') {
    const index = Number(ctx.args[1]) - 1;
    if (!Number.isInteger(index) || !u.stickerSounds[index]) return text(ctx, 'Uso: *.audios borrar número*');
    const [removed] = u.stickerSounds.splice(index, 1);
    await fs.unlink(audioPath(ctx.senderNum, removed.id)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    await ctx.saveDB(ctx.db);
    return text(ctx, `🗑️ Eliminé el audio *${removed.name}*.`);
  }
  if (!u.stickerSounds.length) return text(ctx, 'No guardaste audios. Responde a uno con *.guardarudio nombre*.');
  return text(ctx, `🔊 *TUS AUDIOS*\n${u.stickerSounds.map((item, index) => `${index + 1}. ${item.name}`).join('\n')}\n\nBorrar: *.audios borrar número* · Sticker: envía o responde a una foto con *.sa número*`);
}
async function soundSticker(ctx) {
  const media = await mediaOf(ctx);
  if (!media || !(media.msg.imageMessage || media.msg.videoMessage || media.msg.stickerMessage)) return text(ctx, 'Envía o responde a una foto, video o sticker con *.sa número* para crear un sticker con sonido.');
  // "#sa" sobre un video, sin número: el sticker lleva el audio del propio video
  if (media.msg.videoMessage && !ctx.args.length) return videoSoundSticker(ctx);
  const u = user(ctx);
  u.stickerSounds ??= [];
  if (!u.stickerSounds.length) return text(ctx, 'Primero guarda un audio: responde a uno con *.guardarudio nombre*.');
  const requested = Number(ctx.args[0]);
  const index = ctx.args.length ? requested - 1 : (u.stickerSounds.length === 1 ? 0 : -1);
  const sound = u.stickerSounds[index];
  if (!sound) return text(ctx, `Elige un audio con *.sa número*.\n${u.stickerSounds.map((item, i) => `${i + 1}. ${item.name}`).join('\n')}`);
  const audioFile = audioPath(ctx.senderNum, sound.id);
  const saved = await fs.readFile(audioFile).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!saved) {
    u.stickerSounds.splice(index, 1);
    await ctx.saveDB(ctx.db);
    return text(ctx, 'No encontré ese audio guardado. Se quitó de la lista; vuelve a guardarlo.');
  }
  // un sticker ya es webp (ffmpeg no lee los animados), así que se usa tal cual
  const sticker = media.msg.stickerMessage ? media.buffer : await toStickerWebp(media.buffer, !!media.msg.videoMessage);
  const soundBytes = await toStickerSound(saved);
  if (!soundBytes) return text(ctx, '🔇 Ese audio guardado no tiene sonido. Guarda otro.');
  if (soundBytes.length > MAX_STICKER_BYTES) return text(ctx, 'No pude comprimir el audio al límite de sticker (1 MB). Guarda un audio más corto.');
  await reply(ctx, { sticker, sound: soundBytes });
}
const audioFx = (name, filter) => async (ctx) => {
  const media = await mediaOf(ctx);
  if (!media?.msg.audioMessage) return text(ctx, `Responde a un audio con *.${name}*`);
  const out = await withTmp(media.buffer, 'ogg', async (f) => {
    const o = f + '.m4a'; await ffmpeg(['-i', f, '-af', filter, '-c:a', 'aac', '-b:a', '128k', o]);
    try { return await fs.readFile(o); } finally { fs.unlink(o).catch(() => {}); }
  });
  await reply(ctx, { audio: out, mimetype: 'audio/mp4' });
};

export const toolCommands = {
  s: sticker, toimg,
  sa: soundSticker, stickeraudio: soundSticker,
  sav: videoSoundSticker, stickervideo: videoSoundSticker,
  guardarudio: saveStickerAudio, saveaudio: saveStickerAudio,
  audios: stickerAudios, listaudiosaudio: stickerAudios,
  bass: audioFx('bass', 'bass=g=15'),
  nightcore: audioFx('nightcore', 'asetrate=44100*1.25,aresample=44100'),
  slowed: audioFx('slowed', 'asetrate=44100*0.85,aresample=44100'),
  reverb: audioFx('reverb', 'aecho=0.8:0.88:60:0.4'),
  pitch: audioFx('pitch', 'asetrate=44100*1.15,aresample=44100'),
  denoise: audioFx('denoise', 'afftdn=nf=-25'),
  // yt / ytmp4 están en media.js (con yt-dlp + respaldos). Estos alias quedan por compatibilidad:
  figlet: (ctx) => text(ctx, '```\n' + figlet.textSync(ctx.args.join(' ').slice(0, 20) || 'Hola') + '\n```'),
  ascii: (ctx) => text(ctx, '```\n' + figlet.textSync(ctx.args.join(' ').slice(0, 20) || 'Hola', { font: 'Small' }) + '\n```'),
  barcode: async (ctx) => {
    const t = ctx.args.join(' '); if (!t) return text(ctx, 'Uso: *.barcode texto*');
    await reply(ctx, { image: { url: `https://barcodeapi.org/api/128/${encodeURIComponent(t)}` }, caption: `▮▯ ${t}` });
  },
  dns: async (ctx) => {
    const h = host(ctx.args[0]); if (!h) return text(ctx, 'Uso: *.dns dominio.com*');
    const out = [];
    for (const t of ['A', 'AAAA', 'MX', 'NS', 'TXT']) {
      const d = await getJSON(`https://cloudflare-dns.com/dns-query?name=${h}&type=${t}`, { headers: { accept: 'application/dns-json' } });
      (d.Answer || []).slice(0, 4).forEach((a) => out.push(`${t}: ${a.data}`));
    }
    await text(ctx, `🌐 *${h}*\n${out.join('\n') || 'Sin registros.'}`);
  },
  ssl: (ctx) => new Promise((resolve) => {
    const h = host(ctx.args[0]); if (!h) return resolve(text(ctx, 'Uso: *.ssl dominio.com*'));
    const s = tls.connect(443, h, { servername: h, timeout: 10000 }, () => {
      const c = s.getPeerCertificate(); s.end();
      resolve(text(ctx, `🔒 *${h}*\nEmisor: ${c.issuer?.O || c.issuer?.CN}\nVálido hasta: ${c.valid_to}\nDesde: ${c.valid_from}`));
    });
    s.on('error', (e) => resolve(text(ctx, `❌ ${e.message}`)));
    s.on('timeout', () => { s.destroy(); resolve(text(ctx, '❌ Tiempo agotado.')); });
  }),
  whois: async (ctx) => {
    const h = host(ctx.args[0]); if (!h) return text(ctx, 'Uso: *.whois dominio.com*');
    const d = await getJSON(`https://rdap.org/domain/${h}`);
    const ev = (n) => d.events?.find((e) => e.eventAction === n)?.eventDate?.slice(0, 10) || '?';
    await text(ctx, `🔎 *${d.ldhName || h}*\nRegistrado: ${ev('registration')}\nExpira: ${ev('expiration')}\nActualizado: ${ev('last changed')}\nEstado: ${(d.status || []).join(', ')}\nNS: ${(d.nameservers || []).map((n) => n.ldhName).join(', ')}`);
  },
  pinghost: async (ctx) => {
    const h = host(ctx.args[0]); if (!h) return text(ctx, 'Uso: *.pinghost dominio.com*');
    const t = Date.now();
    try { const r = await fetch(`https://${h}`, { method: 'HEAD', signal: AbortSignal.timeout(10000) }); await text(ctx, `🏓 ${h}: HTTP ${r.status} en *${Date.now() - t}ms*`); }
    catch (e) { await text(ctx, `❌ ${h} no responde (${e.message}).`); }
  },
  base64d: (ctx) => text(ctx, Buffer.from(ctx.args.join(' '), 'base64').toString() || 'Uso: *.base64d texto*'),
};
