import tls from 'node:tls';
import figlet from 'figlet';
import fs from 'node:fs/promises';
import { Quality, Ytdl } from '@distube/ytdl-core';
import { text, reply, getJSON, getBuffer, ffmpeg, withTmp, mediaOf } from '../lib/h.js';

const yt = new Ytdl();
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
const audioFx = (name, filter) => async (ctx) => {
  const media = await mediaOf(ctx);
  if (!media?.msg.audioMessage) return text(ctx, `Responde a un audio con *.${name}*`);
  const out = await withTmp(media.buffer, 'ogg', async (f) => {
    const o = f + '.m4a'; await ffmpeg(['-i', f, '-af', filter, '-c:a', 'aac', '-b:a', '128k', o]);
    try { return await fs.readFile(o); } finally { fs.unlink(o).catch(() => {}); }
  });
  await reply(ctx, { audio: out, mimetype: 'audio/mp4' });
};
async function ytVideo(ctx) {
  const q = ctx.args.join(' ');
  if (!q) return text(ctx, 'Uso: *.yt nombre o enlace*');
  await text(ctx, '🎬 Descargando video...');
  const url = /^https?:\/\//.test(q) ? q : (await yt.search(q, { limit: 5 })).find((r) => r.url?.includes('watch?v=')).url;
  const info = await yt.getInfo(url);
  if (Number(info.videoDetails.lengthSeconds) > 600) return text(ctx, '❌ Máximo 10 minutos.');
  const f = info.formats.find((x) => x.hasAudio && x.hasVideo && x.container === 'mp4');
  if (!f) return text(ctx, '❌ No encontré un formato de video compatible.');
  const chunks = []; for await (const c of yt.download(info, { format: f })) chunks.push(c);
  await reply(ctx, { video: Buffer.concat(chunks), caption: `🎬 ${info.videoDetails.title}`, mimetype: 'video/mp4' });
}

export const toolCommands = {
  s: sticker, toimg,
  bass: audioFx('bass', 'bass=g=15'),
  nightcore: audioFx('nightcore', 'asetrate=44100*1.25,aresample=44100'),
  slowed: audioFx('slowed', 'asetrate=44100*0.85,aresample=44100'),
  reverb: audioFx('reverb', 'aecho=0.8:0.88:60:0.4'),
  pitch: audioFx('pitch', 'asetrate=44100*1.15,aresample=44100'),
  denoise: audioFx('denoise', 'afftdn=nf=-25'),
  yt: ytVideo, ytmp4: ytVideo,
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
