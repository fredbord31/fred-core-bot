import { downloadYouTubeAudio, downloadYouTubeVideo, downloadTikTok, downloadInstagram, downloadFacebook, downloadTwitter, downloadMediaFire, downloadSpotify, fetchJSON, MAX_VIDEO_SECONDS } from '../lib/downloaders.js';

const getJSONLocal = fetchJSON;
export { getJSONLocal as getJSON };

const reply = (ctx, content) => ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
const text = (ctx, t) => reply(ctx, { text: t });
const react = (ctx, emoji) => reply(ctx, { react: { text: emoji, key: ctx.msg.key } }).catch(() => {});
// Los videos que no caben como video llegan como documento, leídos desde disco.
async function sendVideo(ctx, r, caption) {
  if (!r.path) return reply(ctx, { video: r.buffer, mimetype: 'video/mp4', caption });
  try {
    const name = (r.title || 'video').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80);
    await reply(ctx, { document: { url: r.path }, mimetype: 'video/mp4', fileName: `${name}.mp4`, caption });
  } finally { await r.cleanup(); }
}
const fmtTime = (s) => { s = Math.round(Number(s) || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const isUrl = (q) => /^https?:\/\//i.test(q);

async function artistInfo(query, strict = false) {
  try {
    const d = await getJSONLocal(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=8`);
    const ql = query.toLowerCase();
    const t = d.results?.find((r) => ql.includes(r.artistName.toLowerCase())) || (strict ? null : d.results?.[0]);
    if (!t) return null;
    return { artist: t.artistName, album: t.collectionName, genre: t.primaryGenreName, year: t.releaseDate?.slice(0, 4), cover: t.artworkUrl100?.replace('100x100', '600x600'), title: t.trackName };
  } catch { return null; }
}

const frame = (title, lines) => ['╭─── 🎧 *' + title + '* ───╮', ...lines, '╰──────────────────────╯'].join('\n');

async function play(ctx) {
  const q = ctx.args.join(' ').trim();
  if (!q) return text(ctx, '🎧 *Uso:* *.play nombre de la canción*\nEjemplo: .play Bad Bunny - Tití Me Preguntó\nTambién acepta enlaces de YouTube.');
  react(ctx, '⏳'); // sin mensajes antes del audio
  const dlP = downloadYouTubeAudio(q);
  // La ficha sale primero: con los datos del catálogo si los hay, mientras se descarga el audio.
  const card = async (info) => {
    if (!info.cover) return false;
    return reply(ctx, { image: { url: info.cover }, caption: frame('REPRODUCIENDO', [
      `🎵 *${info.title}*`, `🎤 Artista: *${info.artist || 'Desconocido'}*`, info.album ? `💿 Álbum: ${info.album}` : null,
      info.duration ? `⏱️ Duración: ${fmtTime(info.duration)}` : null,
    ].filter(Boolean)) }).then(() => true, () => false);
  };
  const cardP = isUrl(q) ? Promise.resolve(false) : artistInfo(q).then((found) => !!found && card(found)).catch(() => false);
  let dl;
  try { dl = await dlP; } catch (e) {
    console.error('play audio fallo:', e?.message);
    return text(ctx, `❌ No pude descargar "${q}". ${e?.message || 'Prueba con otro nombre o con el enlace de YouTube.'}`);
  }
  const baseTitle = dl.title || q;
  const clean = baseTitle.replace(/\(.*?\)|\[.*?\]|official|video|oficial|audio|letra|- topic/gi, ' ').replace(/\s+/g, ' ').trim();
  const mimetype = dl.mimetype || 'audio/mp4';
  const fileName = `${(clean || 'cancion').slice(0, 75)}.${dl.ext || 'm4a'}`;
  // sin datos del catálogo (p. ej. un enlace), la ficha sale de la descarga, también antes del audio
  if (!(await cardP)) await card({ title: clean, artist: dl.author, cover: dl.thumb, duration: dl.duration });
  try { await reply(ctx, { audio: dl.buffer, mimetype, fileName }); }
  catch (e1) {
    console.error('play audio fallo:', e1?.message);
    try { await reply(ctx, { document: dl.buffer, mimetype, fileName }); }
    catch (e2) { console.error('play documento fallo:', e2?.message); await text(ctx, '❌ No pude enviar el audio de "' + clean + '". Prueba otra canción.'); }
  }
}

async function ytVideo(ctx) {
  const q = ctx.args.join(' ').trim();
  if (!q) return text(ctx, `🎬 *Uso:* *.yt nombre o enlace*\nEjemplo: .yt MrBeast nuevo video\nMáximo ${MAX_VIDEO_SECONDS / 3600} horas; los videos largos llegan como documento.`);
  await text(ctx, `🎬 Buscando y descargando *${q}*…`);
  const dl = await downloadYouTubeVideo(q);
  await sendVideo(ctx, dl, `🎬 ${dl.title || 'Video de YouTube'}`);
}

const dlCmd = (name, icon, fn, usage) => async (ctx) => {
  // también vale responder con el comando a un mensaje que tenga el enlace
  const url = ctx.args.find((a) => /^https?:\/\//i.test(a)) || ctx.args.join(' ').trim() || ctx.quotedText?.match(/https?:\/\/\S+/i)?.[0];
  if (!url) return text(ctx, `${icon} *Uso:* ${usage}`);
  if (name === 'spotifydl') react(ctx, '⏳');
  else await text(ctx, `${icon} Descargando…`);
  let r;
  try { r = await fn(url); } catch (e) {
    console.error(`${name} fallo:`, e.message);
    return text(ctx, `❌ No pude descargarlo: ${e.message.slice(0, 200)}`);
  }
  if (name === 'mediafire') {
    return reply(ctx, { document: r.buffer, mimetype: 'application/octet-stream', fileName: r.filename || 'archivo' });
  }
  if (name === 'spotifydl') {
    await reply(ctx, { audio: r.buffer, mimetype: r.mimetype || 'audio/mp4', fileName: `${(r.title || 'cancion').slice(0, 75)}.${r.ext || 'm4a'}` });
    return text(ctx, `🎧 ${r.title || 'Canción de Spotify'}${r.author ? ` — ${r.author}` : ''}`);
  }
  if (r.image) return reply(ctx, { image: r.buffer, caption: `${icon} Listo` });
  await sendVideo(ctx, r, `${icon} ${r.title || 'Listo'}`.slice(0, 200));
};

async function lyrics(ctx) {
  const q = ctx.args.join(' ').trim();
  if (!q) return text(ctx, '🎤 *Uso:* *.lyrics artista - canción*\nEjemplo: .lyrics Bad Bunny - Tití Me Preguntó');
  let a, t;
  if (q.includes('-')) [a, t] = q.split('-').map((s) => s.trim());
  else {
    const m = await artistInfo(q);
    if (!m) return text(ctx, '❌ No encontré esa canción. Usa: .lyrics artista - canción');
    a = m.artist; t = m.title;
  }
  try {
    const d = await getJSONLocal(`https://api.lyrics.ovh/v1/${encodeURIComponent(a)}/${encodeURIComponent(t)}`);
    await text(ctx, `🎤 *${a} - ${t}*\n\n${(d.lyrics || 'Sin letra disponible').slice(0, 3500)}`);
  } catch { await text(ctx, '❌ No encontré la letra de esa canción.'); }
}

async function cover(ctx) {
  const m = await artistInfo(ctx.args.join(' '));
  if (!m?.cover) return text(ctx, '💿 *Uso:* *.cover nombre de la canción*');
  await reply(ctx, { image: { url: m.cover }, caption: `💿 ${m.title} — ${m.artist}` });
}

export const mediaCommands = {
  play,
  play2: play,
  p: play,
  ytmp3: play,
  yt: ytVideo,
  ytmp4: ytVideo,
  ytv: ytVideo,
  tiktok: dlCmd('tiktok', '🎵', downloadTikTok, '*.tiktok <enlace de TikTok>*'),
  tt: dlCmd('tiktok', '🎵', downloadTikTok, '*.tiktok <enlace>*'),
  instagram: dlCmd('instagram', '📸', downloadInstagram, '*.instagram <enlace de Reel/foto>*'),
  ig: dlCmd('instagram', '📸', downloadInstagram, '*.instagram <enlace>*'),
  facebook: dlCmd('facebook', '👍', downloadFacebook, '*.facebook <enlace>*'),
  fb: dlCmd('facebook', '👍', downloadFacebook, '*.facebook <enlace>*'),
  twitter: dlCmd('twitter', '🐦', downloadTwitter, '*.twitter <enlace de X>*'),
  xdl: dlCmd('twitter', '🐦', downloadTwitter, '*.twitter <enlace>*'),
  mediafire: dlCmd('mediafire', '📁', downloadMediaFire, '*.mediafire <enlace>*'),
  mf: dlCmd('mediafire', '📁', downloadMediaFire, '*.mediafire <enlace>*'),
  spotifydl: dlCmd('spotifydl', '🎧', downloadSpotify, '*.spotifydl <enlace de Spotify track>*'),
  lyrics,
  cover,
  spotify: async (ctx) => {
    const m = await artistInfo(ctx.args.join(' '));
    if (!m) return text(ctx, '🎵 *Uso:* *.spotify nombre de la canción*');
    await text(ctx, frame('SPOTIFY', [`🎵 *${m.title}*`, `🎤 ${m.artist}`, `💿 ${m.album}`, `🎼 ${m.genre} • ${m.year}`]));
  },
};
