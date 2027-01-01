// Descargas con yt-dlp. YouTube bloquea a menudo a los servidores ("confirm you're not a bot"):
// para la música hay respaldo en SoundCloud; para los videos hace falta YTDLP_COOKIES.
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DATA_DIR } from '../paths.js';
import { FFMPEG, ffmpeg } from './h.js';
import { unzip } from './unzip.js';

const UA = { 'User-Agent': 'FredCoreBot/3.0' };
const MB = 1024 * 1024;
const MAX_BYTES = 95 * MB;
const MAX_SEND_BYTES = 90 * MB; // hasta aquí se envía como audio o video normal
const MAX_DOCUMENT_BYTES = 1500 * MB; // los videos largos se envían como documento
export const MAX_AUDIO_SECONDS = 3 * 60 * 60;
export const MAX_VIDEO_SECONDS = 3 * 60 * 60;

export async function fetchBuf(url, opts = {}, ms = 60000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), redirect: 'follow', ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (Number(r.headers.get('content-length')) > MAX_BYTES) throw new Error('El archivo pesa demasiado (máx. 95 MB).');
  return Buffer.from(await r.arrayBuffer());
}
export async function fetchJSON(url, opts = {}, ms = 30000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// ---------- binario yt-dlp: se descarga solo y se renueva cada 3 días ----------
const BIN_DIR = path.join(DATA_DIR, 'bin');
const BIN_MAX_AGE = 3 * 86400000;
const exec = promisify(execFile);
let binReady = null;
const canRun = async (file) => {
  try {
    await exec(file, ['--version'], { timeout: 15000, maxBuffer: 65536 });
    return true;
  } catch { return false; }
};
// La versión en carpeta arranca en ~0,5 s; la de un solo archivo se descomprime en cada uso (1-3 s).
async function prepareFolderBin(variants, suffix) {
  const dirs = (await fs.readdir(BIN_DIR)).filter((d) => d.startsWith('onedir-')).sort().reverse();
  const exe = (dir, variant) => path.join(BIN_DIR, dir, `yt-dlp_${variant}${suffix}`);
  const find = async (dir) => {
    for (const v of variants) if (await canRun(exe(dir, v))) return exe(dir, v);
    return null;
  };
  const current = dirs[0] && await find(dirs[0]);
  if (current && Date.now() - Number(dirs[0].slice(7)) < BIN_MAX_AGE) return current;
  for (const variant of variants) {
    const name = `onedir-${Date.now()}`;
    try {
      const zip = await fetchBuf(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_${variant}${suffix}.zip`, {}, 60000);
      await unzip(zip, path.join(BIN_DIR, name));
      if (await canRun(exe(name, variant))) {
        // se conserva la anterior por si hay una descarga usándola
        for (const old of dirs.slice(1)) await fs.rm(path.join(BIN_DIR, old), { recursive: true, force: true });
        return exe(name, variant);
      }
    } catch (e) { console.error(`Instalación de yt-dlp (${variant}):`, e.message); }
    await fs.rm(path.join(BIN_DIR, name), { recursive: true, force: true });
  }
  return current;
}

async function prepareBin() {
  if (process.env.YTDLP_BIN) {
    if (!await canRun(process.env.YTDLP_BIN)) throw new Error('El descargador configurado no se puede ejecutar.');
    return process.env.YTDLP_BIN;
  }
  const suffix = process.arch === 'arm64' ? '_aarch64' : '';
  const libc = process.report.getReport().header.glibcVersionRuntime;
  const variants = libc ? ['linux', 'musllinux'] : ['musllinux', 'linux'];
  await fs.mkdir(BIN_DIR, { recursive: true });
  if (process.platform === 'linux') {
    const folder = await prepareFolderBin(variants, suffix).catch((e) => { console.error('yt-dlp:', e.message); return null; });
    if (folder) return folder;
  }
  if (await canRun('yt-dlp')) return 'yt-dlp';
  let stale;
  for (const name of [`yt-dlp_${variants[0]}${suffix}`, `yt-dlp_${variants[1]}${suffix}`, 'yt-dlp']) {
    const file = path.join(BIN_DIR, name);
    const stat = await fs.stat(file).catch(() => null);
    if (stat && await canRun(file)) {
      if (Date.now() - stat.mtimeMs < BIN_MAX_AGE) return file;
      stale ||= file;
    }
  }
  const work = await fs.mkdtemp(path.join(BIN_DIR, 'install-'));
  try {
    for (const variant of variants) {
      const asset = `yt-dlp_${variant}${suffix}`;
      const tmp = path.join(work, asset);
      try {
        const buf = await fetchBuf(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`, {}, 20000);
        await fs.writeFile(tmp, buf, { mode: 0o755 });
        if (!await canRun(tmp)) continue;
        const file = path.join(BIN_DIR, asset);
        await fs.rename(tmp, file);
        return file;
      } catch (e) { console.error(`Instalación de ${asset}:`, e.message); }
    }
    if (stale) return stale;
    throw new Error('No pude preparar un descargador compatible con el servidor.');
  } finally { await fs.rm(work, { recursive: true, force: true }).catch(() => {}); }
}
let binCheckedAt = 0;
export function ytDlpBin() {
  if (!binReady || Date.now() - binCheckedAt > BIN_MAX_AGE) {
    binCheckedAt = Date.now();
    binReady = prepareBin().catch((e) => { binReady = null; throw e; });
  }
  return binReady;
}

async function runYtDlp(args, target, { ms = 20 * 60_000, partial = false } = {}) {
  const bin = await ytDlpBin();
  const base = ['--no-warnings', '--no-progress', '--no-config', '--socket-timeout', '20', '--concurrent-fragments', '4', '--ffmpeg-location', FFMPEG, '--js-runtimes', `node:${process.execPath}`];
  if (process.env.YTDLP_COOKIES) base.push('--cookies', process.env.YTDLP_COOKIES);
  return new Promise((resolve, reject) => {
    // "--" evita que un texto que empiece por guion se interprete como opción
    const p = spawn(bin, [...base, ...args, '--', target], { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = []; let err = '';
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('La descarga tardó demasiado.')); }, ms);
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (c) => { clearTimeout(timer); // En una búsqueda, los resultados descartados dan código distinto de 0 aunque otro sí se descargue.
      if (c === 0 || (partial && out.length)) resolve(Buffer.concat(out).toString()); else reject(new Error(err.match(/ERROR: (.+)/)?.[1] || `yt-dlp ${c}`)); });
  });
}

async function withDir(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fredbot-'));
  const cleanup = () => fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  let result;
  try { result = await fn(dir); } catch (e) { await cleanup(); throw e; }
  // un resultado con "path" sigue en disco: quien lo envía llama a cleanup()
  if (result.path) return { ...result, cleanup };
  await cleanup();
  return result;
}

/** Descarga con yt-dlp a un archivo y lo deja en un formato que WhatsApp reproduce. */
async function grab(target, { audio, maxSeconds, minSeconds = 0 }) {
  // "scsearch6:..." busca y descarga el primer resultado válido en un solo proceso de yt-dlp.
  const searching = /^(?:yt|sc)search\d*:/.test(target);
  return withDir(async (dir) => {
    const format = audio
      ? 'ba[ext=m4a][abr<=128]/ba[ext=mp3]/ba[abr<=128]/ba/b'
      // la mejor calidad que quepa como video; si es muy largo, 360p
      : 'bv*[vcodec^=avc1][height<=720][filesize<?70M]+ba[ext=m4a]/bv*[vcodec^=avc1][height<=480][filesize<?70M]+ba[ext=m4a]/bv*[vcodec^=avc1][height<=360]+ba[ext=m4a]/b[vcodec^=avc1][height<=720]/bv*[height<=360]+ba/b[height<=720]/b';
    const out = await runYtDlp([
      '-f', format, ...(audio ? [] : ['--merge-output-format', 'mp4']),
      ...(searching ? ['--ignore-errors', '--max-downloads', '1'] : ['--no-playlist', '--playlist-items', '1']),
      '--max-filesize', audio ? '450M' : '1500M', '--match-filters', `duration<=?${maxSeconds} & duration>=?${minSeconds}`,
      '--no-simulate', '-j', '-o', path.join(dir, 'media.%(ext)s'),
    ], target, { partial: searching });
    const info = out.trim() ? JSON.parse(out.trim().split('\n').at(-1)) : {};
    const file = (await fs.readdir(dir)).find((f) => f.startsWith('media.') && !f.endsWith('.part'));
    if (!file) throw new Error(searching ? 'Sin resultados que se puedan descargar.' : `Supera las ${maxSeconds / 3600} horas permitidas o el límite de descarga.`);
    const src = path.join(dir, file);
    const dst = path.join(dir, audio ? 'final.m4a' : 'final.mp4');
    let output = dst;
    let mimetype = audio ? 'audio/mp4' : 'video/mp4';
    let ext = audio ? 'm4a' : 'mp4';
    if (audio) {
      const sourceSize = (await fs.stat(src)).size;
      const copyAudio = info.ext === 'm4a' && /^(?:aac|mp4a)/i.test(info.acodec || '') && sourceSize <= MAX_SEND_BYTES;
      const bitrate = info.duration > 60 * 60 ? '56k' : '96k';
      // WhatsApp reproduce MP3 tal cual: convertirlo solo añadía espera
      const mp3 = info.ext === 'mp3' && sourceSize <= MAX_SEND_BYTES;
      if (mp3) { mimetype = 'audio/mpeg'; ext = 'mp3'; }
      if (copyAudio || mp3) output = src;
      else await ffmpeg(['-i', src, '-vn', '-ac', '2', '-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart', dst]);
    }
    else {
      const codecs = [info.vcodec, ...(info.requested_formats || []).map((f) => f.vcodec)].filter((c) => c && c !== 'none');
      const needsH264 = codecs.some((c) => !/^(avc|h264)/i.test(c));
      const audioCodecs = [info.acodec, ...(info.requested_formats || []).map((f) => f.acodec)].filter((c) => c && c !== 'none');
      const copyAac = audioCodecs.length > 0 && audioCodecs.every((c) => /^(?:aac|mp4a)/i.test(c));
      await ffmpeg(['-i', src, ...(needsH264 ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']), '-c:a', copyAac ? 'copy' : 'aac', '-movflags', '+faststart', dst]);
    }
    const { size } = await fs.stat(output);
    const limit = audio ? MAX_SEND_BYTES : MAX_DOCUMENT_BYTES;
    if (size > limit) {
      throw new Error(`El archivo supera el límite de envío (${Math.floor(limit / MB)} MB). Prueba con un audio o video más corto.`);
    }
    const media = size > MAX_SEND_BYTES ? { path: output } : { buffer: await fs.readFile(output) };
    return { ...media, mimetype, ext, url: info.webpage_url || target, title: info.title, author: info.artist || info.uploader || info.channel, duration: info.duration, thumb: info.thumbnail };
  });
}

// ---------- enlaces permitidos por servicio ----------
const SITES = {
  youtube: ['youtube.com', 'youtu.be'], tiktok: ['tiktok.com'], instagram: ['instagram.com'],
  facebook: ['facebook.com', 'fb.watch'], twitter: ['twitter.com', 'x.com'], mediafire: ['mediafire.com'], spotify: ['spotify.com'],
};
function checkUrl(raw, site, label) {
  let u;
  try { u = new URL(raw); } catch { throw new Error(`Envía un enlace de ${label}.`); }
  const ok = /^https?:$/.test(u.protocol) && SITES[site].some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`));
  if (!ok) throw new Error(`Ese enlace no es de ${label}.`);
  return u.href;
}

// ---------- YouTube / música ----------
async function search(prefix, query, maxSeconds) {
  const out = await runYtDlp(['--flat-playlist', '-j'], `${prefix}:${query}`, { ms: 60000 });
  return out.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
    .filter((e) => !e.duration || (e.duration <= maxSeconds))
    .map((e) => ({ url: e.webpage_url || e.url, title: e.title, author: e.channel || e.uploader }));
}
const isUrl = (q) => /^https?:\/\//i.test(q);
const BLOCKED = /not a bot|sign in to confirm|login required/i;
const friendly = (e) => (BLOCKED.test(e.message) ? 'YouTube bloquea las descargas desde este servidor.' : e.message);

// por debajo de 45 s suelen ser fragmentos de muestra
const soundcloudAudio = (query) => grab(`scsearch6:${query}`, { audio: true, maxSeconds: MAX_AUDIO_SECONDS, minSeconds: 45 });

// Si YouTube acaba de bloquear al servidor, no se vuelve a probar en cada canción.
const YOUTUBE_RETRY_MS = 60 * 60_000;
let youtubeBlockedUntil = 0;

// Caché pequeña para no retener canciones largas en memoria.
const audioCache = new Map();
const audioInFlight = new Map();
const AUDIO_CACHE_MAX_ITEMS = 8;
const AUDIO_CACHE_MAX_BYTES = 32 * MB;
const AUDIO_CACHE_ITEM_MAX_BYTES = 8 * MB;
const AUDIO_CACHE_TTL = 30 * 60_000;
let audioCacheBytes = 0;
export async function downloadYouTubeAudio(q) {
  const key = q.trim().toLowerCase();
  const cached = audioCache.get(key);
  if (cached?.expiresAt > Date.now()) {
    audioCache.delete(key);
    audioCache.set(key, cached);
    return cached.result;
  }
  if (cached) { audioCache.delete(key); audioCacheBytes -= cached.result.buffer.length; }
  if (audioInFlight.has(key)) return audioInFlight.get(key);
  const pending = downloadYouTubeAudioRaw(q).then((result) => {
    const size = result.buffer.length;
    if (size <= AUDIO_CACHE_ITEM_MAX_BYTES) {
      while (audioCache.size >= AUDIO_CACHE_MAX_ITEMS || audioCacheBytes + size > AUDIO_CACHE_MAX_BYTES) {
        const oldest = audioCache.keys().next().value;
        if (oldest === undefined) break;
        audioCacheBytes -= audioCache.get(oldest).result.buffer.length;
        audioCache.delete(oldest);
      }
      audioCache.set(key, { result, expiresAt: Date.now() + AUDIO_CACHE_TTL });
      audioCacheBytes += size;
    }
    return result;
  }).finally(() => audioInFlight.delete(key));
  audioInFlight.set(key, pending);
  return pending;
}

async function downloadYouTubeAudioRaw(q) {
  let query = q; let error;
  const target = isUrl(q) ? checkUrl(q, 'youtube', 'YouTube') : `ytsearch1:${q}`;
  try {
    if (Date.now() < youtubeBlockedUntil) throw new Error('Sign in to confirm you are not a bot');
    return await grab(target, { audio: true, maxSeconds: MAX_AUDIO_SECONDS });
  } catch (e) {
    error = e;
    if (BLOCKED.test(e.message)) { if (Date.now() >= youtubeBlockedUntil) youtubeBlockedUntil = Date.now() + YOUTUBE_RETRY_MS; }
    else if (isUrl(q)) throw e;
  }
  if (isUrl(q)) {
    const d = await fetchJSON(`https://www.youtube.com/oembed?url=${encodeURIComponent(q)}&format=json`).catch(() => null);
    if (!d?.title) throw new Error(friendly(error));
    query = d.title.replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  try { return await soundcloudAudio(query); }
  catch (e) { throw new Error(`No pude descargar el audio. ${friendly(error)} SoundCloud: ${e.message}`); }
}

export async function downloadYouTubeVideo(q) {
  const urls = isUrl(q) ? [checkUrl(q, 'youtube', 'YouTube')] : (await search('ytsearch6', q, MAX_VIDEO_SECONDS)).slice(0, 3).map((c) => c.url);
  if (!urls.length) throw new Error(`Sin resultados de menos de ${MAX_VIDEO_SECONDS / 60} min para "${q}"`);
  let last;
  for (const url of urls) {
    try { return await grab(url, { audio: false, maxSeconds: MAX_VIDEO_SECONDS }); } catch (e) {
      last = e;
      if (BLOCKED.test(e.message)) break; // los demás resultados fallarían igual
    }
  }
  throw new Error(friendly(last));
}

// ---------- TikTok / Instagram / Facebook / X / MediaFire / Spotify ----------
const video = (url) => grab(url, { audio: false, maxSeconds: MAX_VIDEO_SECONDS });

export async function downloadTikTok(raw) {
  const url = checkUrl(raw, 'tiktok', 'TikTok');
  try {
    const d = await fetchJSON(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`);
    const v = d.data?.play || d.data?.wmplay;
    if (v) return { buffer: await fetchBuf(v, {}, 120000), title: d.data?.title };
  } catch (e) { console.error('TikWM:', e.message); }
  return video(url);
}

export async function downloadInstagram(raw) {
  const url = checkUrl(raw, 'instagram', 'Instagram');
  try { return await video(url); } catch (e) {
    // Las fotos no las descarga yt-dlp: se leen de la vista incrustada
    const id = url.match(/\/(?:p|reel|tv)\/([\w-]+)/)?.[1];
    const html = id && await fetchBuf(`https://www.instagram.com/p/${id}/embed/captioned/`, { headers: { 'User-Agent': 'Mozilla/5.0' } }).then(String).catch(() => '');
    const src = html && html.match(/EmbeddedMediaImage"[^>]*?src="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
    if (!src) throw e;
    return { buffer: await fetchBuf(src), image: true };
  }
}
export const downloadFacebook = async (raw) => video(checkUrl(raw, 'facebook', 'Facebook'));
export const downloadTwitter = async (raw) => video(checkUrl(raw, 'twitter', 'X/Twitter'));

export async function downloadMediaFire(raw) {
  const html = (await fetchBuf(checkUrl(raw, 'mediafire', 'MediaFire'), { headers: { 'User-Agent': 'Mozilla/5.0' } })).toString('utf8');
  const scrambled = html.match(/data-scrambled-url="([^"]+)"/)?.[1];
  const link = html.match(/https:\/\/download\d+\.mediafire\.com[^"'\s]+/)?.[0] || (scrambled && Buffer.from(scrambled, 'base64').toString());
  if (!link) throw new Error('No encontré el archivo en MediaFire (¿enlace caducado o carpeta?).');
  const href = checkUrl(link, 'mediafire', 'MediaFire');
  return { buffer: await fetchBuf(href, {}, 300000), filename: decodeURIComponent(href.split('/').pop().split('?')[0]) || 'archivo' };
}

export async function downloadSpotify(raw) {
  // Spotify no entrega el audio: se busca esa misma canción por su título
  const url = checkUrl(raw, 'spotify', 'Spotify');
  if (!/\/track\/\w+/.test(url)) throw new Error('Envía el enlace de una canción (track), no de un álbum o lista.');
  const d = await fetchJSON(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`);
  const page = await fetchBuf(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }).then(String).catch(() => '');
  const artist = page.match(/property="og:description" content="([^"·]+)/)?.[1]?.trim() || '';
  return downloadYouTubeAudio(`${artist} ${d.title}`.trim());
}
