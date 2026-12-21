// Descargas con varias fuentes: si una falla, prueba la siguiente.
// 1) yt-dlp (binario en el PATH o vía `npx yt-dlp`) — el más fiable para YouTube/TikTok/etc.
// 2) @distube/ytdl-core (el método anterior)
// 3) APIs públicas de respaldo (Invidious/Piped para YouTube, tikwm/cobalt para TikTok…)
import { spawn } from 'node:child_process';
import { Ytdl } from '@distube/ytdl-core';

const yt = new Ytdl();
const UA = { 'User-Agent': 'FredCoreBot/3.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchBuf(url, opts = {}, ms = 60000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), redirect: 'follow', ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url.slice(0, 80)}`);
  return Buffer.from(await r.arrayBuffer());
}
async function fetchJSON(url, opts = {}, ms = 30000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// ---------- yt-dlp ----------
function runYtDlp(args, ms = 180000) {
  return new Promise((resolve, reject) => {
    const bin = process.env.YTDLP_BIN || 'yt-dlp';
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [], err = [];
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('yt-dlp: tiempo agotado')); }, ms);
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => err.push(d));
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (c) => { clearTimeout(timer); c === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`yt-dlp ${c}: ${Buffer.concat(err).toString().slice(-300)}`)); });
  });
}

async function ytDlpAudio(url) {
  // -o - manda el audio por stdout
  return runYtDlp(['-x', '--audio-format', 'mp3', '--audio-quality', '0', '-o', '-', '--no-playlist', '--no-warnings', url]);
}
async function ytDlpVideo(url) {
  return runYtDlp(['-f', 'bv*[height<=720]+ba/b[height<=720]/b', '--merge-output-format', 'mp4', '-o', '-', '--no-playlist', '--no-warnings', url]);
}
async function ytDlpInfo(url) {
  const raw = await runYtDlp(['-j', '--no-playlist', url], 60000);
  return JSON.parse(raw.toString());
}

// ---------- ytdl-core (respaldo) ----------
async function ytdlAudio(url) {
  const info = await yt.getInfo(url);
  const f = info.formats.find((x) => x.hasAudio && !x.hasVideo && x.container === 'mp4') || info.formats.find((x) => x.hasAudio);
  if (!f) throw new Error('Sin formato de audio');
  const chunks = [];
  for await (const c of yt.download(info, { format: f })) chunks.push(c);
  return Buffer.concat(chunks);
}
async function ytdlVideo(url) {
  const info = await yt.getInfo(url);
  const f = info.formats.find((x) => x.hasAudio && x.hasVideo && x.container === 'mp4');
  if (!f) throw new Error('Sin formato de video compatible');
  const chunks = [];
  for await (const c of yt.download(info, { format: f })) chunks.push(c);
  return Buffer.concat(chunks);
}

// ---------- APIs de respaldo para YouTube ----------
const PIPED = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.private.coffee',
];
const INVIDIOUS = [
  'https://inv.nadeko.net',
  'https://invidious.privacyredirect.com',
  'https://yewtu.be',
];

function videoId(url) {
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
  return m?.[1];
}

async function pipedAudio(url) {
  const id = videoId(url);
  if (!id) throw new Error('No es un enlace de YouTube');
  let last;
  for (const base of PIPED) {
    try {
      const d = await fetchJSON(`${base}/streams/${id}`);
      const a = (d.audioStreams || []).find((s) => s.mimeType?.includes('mp4')) || d.audioStreams?.[0];
      if (!a?.url) throw new Error('Sin audio en Piped');
      return { buffer: await fetchBuf(a.url), title: d.title, author: d.uploader, duration: d.duration, thumb: d.thumbnailUrl };
    } catch (e) { last = e; }
  }
  throw last || new Error('Piped falló');
}
async function invidiousAudio(url) {
  const id = videoId(url);
  if (!id) throw new Error('No es un enlace de YouTube');
  let last;
  for (const base of INVIDIOUS) {
    try {
      const d = await fetchJSON(`${base}/api/v1/videos/${id}`);
      const a = (d.adaptiveFormats || []).filter((f) => f.type?.startsWith('audio/')).sort((x, y) => (y.bitrate || 0) - (x.bitrate || 0))[0];
      if (!a?.url) throw new Error('Sin audio en Invidious');
      return { buffer: await fetchBuf(a.url), title: d.title, author: d.author, duration: d.lengthSeconds, thumb: d.videoThumbnails?.at(-1)?.url };
    } catch (e) { last = e; }
  }
  throw last || new Error('Invidious falló');
}

async function searchYouTube(query) {
  // Primero yt-dlp (búsqueda plana), luego Piped
  try {
    const info = await ytDlpInfo(`ytsearch8:${query}`);
    const e = (info.entries || []).find((x) => x.webpage_url || x.id);
    if (e) return e.webpage_url || `https://www.youtube.com/watch?v=${e.id}`;
  } catch {}
  try {
    const d = await fetchJSON(`${PIPED[0]}/search?q=${encodeURIComponent(query)}&filter=videos`);
    const v = d.items?.find((i) => i.url?.startsWith('/watch'));
    if (v) return `https://www.youtube.com${v.url}`;
  } catch {}
  const results = await yt.search(query, { limit: 8 });
  const v = results.find((r) => r.url?.includes('watch?v=')) || results[0];
  if (!v) throw new Error(`Sin resultados para "${query}"`);
  return v.url || `https://www.youtube.com/watch?v=${v.id}`;
}

// ---------- API genérica principal ----------
export async function resolveYouTubeUrl(q) {
  if (/^https?:\/\//i.test(q)) return q;
  return searchYouTube(q);
}

export async function downloadYouTubeAudio(q) {
  const url = await resolveYouTubeUrl(q);
  const errors = [];
  try {
    const [buf, info] = await Promise.all([ytDlpAudio(url), ytDlpInfo(url).catch(() => null)]).then(([b, i]) => [b, i]);
    return { buffer: buf, url, title: info?.title, author: info?.uploader || info?.channel, duration: info?.duration, thumb: info?.thumbnail };
  } catch (e) { errors.push(`yt-dlp: ${e.message}`); }
  try { const r = await pipedAudio(url); return { ...r, url }; } catch (e) { errors.push(`Piped: ${e.message}`); }
  try { const r = await invidiousAudio(url); return { ...r, url }; } catch (e) { errors.push(`Invidious: ${e.message}`); }
  try {
    const info = await yt.getInfo(url);
    return { buffer: await ytdlAudio(url), url, title: info.videoDetails.title, author: info.videoDetails.author?.name, duration: Number(info.videoDetails.lengthSeconds), thumb: info.videoDetails.thumbnails?.at(-1)?.url };
  } catch (e) { errors.push(`ytdl-core: ${e.message}`); }
  throw new Error('No pude descargar el audio.\n' + errors.join('\n'));
}

export async function downloadYouTubeVideo(q) {
  const url = await resolveYouTubeUrl(q);
  const errors = [];
  for (const [name, fn] of [['yt-dlp', ytDlpVideo], ['ytdl-core', ytdlVideo]]) {
    try { return { buffer: await fn(url), url }; } catch (e) { errors.push(`${name}: ${e.message}`); }
  }
  // Respaldo: Piped (formatos combinados muxed)
  try {
    const id = videoId(url);
    const d = await fetchJSON(`${PIPED[0]}/streams/${id}`);
    const v = (d.videoStreams || []).find((s) => !s.videoOnly && s.mimeType?.includes('mp4'));
    if (v) return { buffer: await fetchBuf(v.url, {}, 120000), url, title: d.title };
    throw new Error('Sin video combinado en Piped');
  } catch (e) { errors.push(`Piped: ${e.message}`); }
  throw new Error('No pude descargar el video.\n' + errors.join('\n'));
}

// ---------- TikTok / Instagram / Facebook / X / MediaFire / Spotify ----------
const COBALT = (process.env.COBALT_API || 'https://api.cobalt.tools').replace(/\/$/, '');

async function cobaltDownload(url, { audioOnly = false } = {}) {
  const r = await fetch(`${COBALT}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA['User-Agent'] },
    body: JSON.stringify({ url, downloadMode: audioOnly ? 'audio' : 'auto', videoQuality: '720' }),
    signal: AbortSignal.timeout(60000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.url) throw new Error(d.text || `Cobalt HTTP ${r.status}`);
  return { buffer: await fetchBuf(d.url, {}, 120000), filename: d.filename };
}

export async function downloadTikTok(url) {
  // 1) tikwm (sin marca)
  try {
    const d = await fetchJSON('https://www.tikwm.com/api/?url=' + encodeURIComponent(url));
    const v = d.data?.play || d.data?.wmplay;
    if (v) return { buffer: await fetchBuf(v, {}, 120000), title: d.data?.title };
    throw new Error('TikWM sin video');
  } catch {}
  // 2) yt-dlp
  try { return { buffer: await ytDlpVideo(url) }; } catch {}
  // 3) cobalt
  return cobaltDownload(url);
}

export async function downloadInstagram(url) {
  try { return { buffer: await ytDlpVideo(url) }; } catch {}
  return cobaltDownload(url);
}

export async function downloadFacebook(url) {
  try { return { buffer: await ytDlpVideo(url) }; } catch {}
  return cobaltDownload(url);
}

export async function downloadTwitter(url) {
  try { return { buffer: await ytDlpVideo(url) }; } catch {}
  return cobaltDownload(url);
}

export async function downloadMediaFire(url) {
  const html = (await fetchBuf(url)).toString('utf8');
  const link = html.match(/href="(https:\/\/download[^"]+)"/)?.[1] || html.match(/https:\/\/download\d+\.mediafire\.com[^"'\s]+/)?.[0];
  if (!link) throw new Error('No encontré el enlace directo de MediaFire');
  const name = link.split('/').pop()?.split('?')[0] || 'archivo';
  return { buffer: await fetchBuf(link, {}, 300000), filename: decodeURIComponent(name) };
}

export async function downloadSpotify(url) {
  // Spotify no da el MP3 directo: buscamos la canción en YouTube y la descargamos como audio
  const m = url.match(/track\/(\w+)/);
  let query = url;
  if (m) {
    try {
      const d = await fetchJSON(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`);
      query = d.title || url;
    } catch {}
    try {
      const t = await fetchJSON(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=1`);
      const r = t.results?.[0];
      if (r) query = `${r.artistName} ${r.trackName}`;
    } catch {}
  }
  return downloadYouTubeAudio(query);
}

export { fetchBuf, fetchJSON, ytDlpInfo, videoId };
