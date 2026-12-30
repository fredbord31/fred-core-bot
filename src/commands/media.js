import { downloadYouTubeAudio, downloadYouTubeVideo, downloadTikTok, downloadInstagram, downloadFacebook, downloadTwitter, downloadMediaFire, downloadSpotify, fetchJSON } from '../lib/downloaders.js';

const getJSONLocal = fetchJSON;
export { getJSONLocal as getJSON };

const reply = (ctx, content) => ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
const text = (ctx, t) => reply(ctx, { text: t });
const fmtTime = (s) => { s = Math.round(Number(s) || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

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
  // La descarga y la ficha (portada iTunes) van en paralelo
  const dlP = downloadYouTubeAudio(q);
  const quickP = artistInfo(q).catch(() => null);
  const quick = await quickP;
  const dlSafe = dlP.catch((e) => ({ error: e }));
  // Ficha con portada en cuanto hay datos, antes del audio
  const card = (t, a, al, d, cover) => {
    const lines = [`🎵 *${t}*`, `🎤 Artista: *${a}*`, al ? `💿 Álbum: ${al}` : null, d ? `⏱️ Duración: ${d}` : null].filter(Boolean);
    return { caption: frame('REPRODUCIENDO', lines), cover };
  };
  const first = card(quick?.title || q, quick?.artist || 'Buscando…', quick?.album, null, quick?.cover);
  if (first.cover) { try { await reply(ctx, { image: { url: first.cover }, caption: first.caption }); } catch { await text(ctx, first.caption); } }
  else await text(ctx, first.caption);
  const dl = await dlSafe;
  if (dl.error) return text(ctx, `❌ No pude descargar "${q}". Prueba con otro nombre o con el enlace de YouTube.`);
  const baseTitle = dl.title || q;
  const clean = baseTitle.replace(/\(.*?\)|\[.*?\]|official|video|oficial|audio|letra|- topic/gi, ' ').replace(/\s+/g, ' ').trim();
  const fileName = `${clean || 'cancion'}.m4a`.slice(0, 80);
  try { await reply(ctx, { audio: dl.buffer, mimetype: 'audio/mp4', fileName }); }
  catch (e1) {
    console.error('play audio fallo:', e1?.message);
    try { await reply(ctx, { document: dl.buffer, mimetype: 'audio/mp4', fileName }); }
    catch (e2) { console.error('play documento fallo:', e2?.message); await text(ctx, '❌ No pude enviar el audio de "' + clean + '". Prueba otra canción.'); }
  }
  if (!quick?.cover && dl.thumb) {
    try { await reply(ctx, { image: { url: dl.thumb }, caption: frame('REPRODUCIENDO', [`🎵 *${clean}*`, `🎤 Artista: *${dl.author || 'Desconocido'}*`, `⏱️ Duración: ${fmtTime(dl.duration)}`]) }); } catch {}
  }
}

async function ytVideo(ctx) {
  const q = ctx.args.join(' ').trim();
  if (!q) return text(ctx, '🎬 *Uso:* *.yt nombre o enlace*\nEjemplo: .yt MrBeast nuevo video\nMáximo 10 minutos.');
  await text(ctx, `🎬 Buscando y descargando *${q}*…`);
  const dl = await downloadYouTubeVideo(q);
  await reply(ctx, { video: dl.buffer, caption: `🎬 ${dl.title || 'Video de YouTube'}`, mimetype: 'video/mp4' });
}

const dlCmd = (name, icon, fn, usage) => async (ctx) => {
  const url = ctx.args.find((a) => /^https?:\/\//i.test(a)) || ctx.args.join(' ').trim();
  if (!url) return text(ctx, `${icon} *Uso:* ${usage}`);
  await text(ctx, `${icon} Descargando…`);
  const r = await fn(url);
  if (name === 'mediafire') {
    return reply(ctx, { document: r.buffer, mimetype: 'application/octet-stream', fileName: r.filename || 'archivo' });
  }
  if (name === 'spotifydl') {
    await reply(ctx, { audio: r.buffer, mimetype: 'audio/mp4', fileName: `${r.title || 'cancion'}.m4a`.slice(0, 80) });
    return text(ctx, `🎧 ${r.title || 'Canción de Spotify'}${r.author ? ` — ${r.author}` : ''}`);
  }
  if (r.image) return reply(ctx, { image: r.buffer, caption: `${icon} Listo` });
  await reply(ctx, { video: r.buffer, mimetype: 'video/mp4', caption: `${icon} ${r.title || 'Listo'}`.slice(0, 200) });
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
