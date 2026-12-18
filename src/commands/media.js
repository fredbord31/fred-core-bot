import { Quality, Ytdl } from '@distube/ytdl-core';

const yt = new Ytdl();
const UA = { 'User-Agent': 'FredCoreBot/2.0' };

export const getJSON = async (url, opts = {}) => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

const reply = (ctx, content) => ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
const text = (ctx, t) => reply(ctx, { text: t });

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const MAX_SECONDS = 15 * 60;

async function artistInfo(query, strict = false) {
  try {
    const d = await getJSON(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=8`);
    const ql = query.toLowerCase();
    const t = d.results?.find((r) => ql.includes(r.artistName.toLowerCase())) || (strict ? null : d.results?.[0]);
    if (!t) return null;
    return {
      artist: t.artistName,
      album: t.collectionName,
      genre: t.primaryGenreName,
      year: t.releaseDate?.slice(0, 4),
      cover: t.artworkUrl100?.replace('100x100', '600x600'),
      title: t.trackName,
    };
  } catch {
    return null;
  }
}

async function findVideo(query) {
  const results = await yt.search(query, { limit: 8 });
  const vids = results.filter((r) => r.url?.includes('watch?v='));
  const bad = /lullaby|karaoke|cover|instrumental|piano version|tutorial|reaction|8d|slowed|nightcore/i;
  const wantsBad = bad.test(query);
  const video = (wantsBad ? vids[0] : vids.find((r) => !bad.test(r.title || ''))) || vids[0] || results[0];
  if (!video) throw new Error('Sin resultados');
  return video.url || `https://www.youtube.com/watch?v=${video.id}`;
}

async function downloadAudio(url) {
  const info = await yt.getInfo(url);
  const secs = Number(info.videoDetails.lengthSeconds || 0);
  if (secs > MAX_SECONDS) throw new Error(`Muy largo (${fmtTime(secs)}). Máximo ${MAX_SECONDS / 60} min.`);
  const m4a = info.formats.find((f) => f.hasAudio && !f.hasVideo && f.container === 'mp4');
  const stream = m4a
    ? yt.download(info, { format: m4a })
    : yt.download(info, { quality: Quality.HighestAudio, filter: { hasAudio: true, hasVideo: false } });
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return { info, buffer: Buffer.concat(chunks), secs };
}

async function play(ctx) {
  const q = ctx.args.join(' ').trim();
  if (!q) return text(ctx, '🎧 Uso: *.play nombre de la canción*\nEjemplo: .play Yellow Coldplay');
  await text(ctx, `🔎 Buscando *${q}*...`);
  const url = /^https?:\/\//.test(q) ? q : await findVideo(q);
  const dl = await downloadAudio(url);
  const d = dl.info.videoDetails;
  const clean = `${d.title} ${d.author?.name || ''}`.replace(/\(.*?\)|\[.*?\]|official|video|oficial|audio|lyrics|letra|- topic/gi, ' ').replace(/\s+/g, ' ').trim();
  const meta = await artistInfo(clean, true);
  const lines = [
    '╭─── 🎧 *REPRODUCIENDO* ───╮',
    `🎵 *${meta?.title || d.title}*`,
    `🎤 Artista: *${meta?.artist || d.author?.name || 'Desconocido'}*`,
    meta?.album ? `💿 Álbum: ${meta.album}` : null,
    meta?.genre ? `🎼 Género: ${meta.genre}` : null,
    meta?.year ? `📅 Año: ${meta.year}` : null,
    `⏱️ Duración: ${fmtTime(dl.secs)}`,
    `🔗 ${url}`,
    '╰──────────────────╯',
  ].filter(Boolean);
  const thumb = meta?.cover || d.thumbnails?.at(-1)?.url;
  if (thumb) await reply(ctx, { image: { url: thumb }, caption: lines.join('\n') });
  else await text(ctx, lines.join('\n'));
  await reply(ctx, { audio: dl.buffer, mimetype: 'audio/mp4', fileName: `${d.title}.mp3` });
}

async function lyrics(ctx) {
  const q = ctx.args.join(' ').trim();
  if (!q) return text(ctx, 'Uso: *.lyrics artista - canción*');
  let a, t;
  if (q.includes('-')) [a, t] = q.split('-').map((s) => s.trim());
  else {
    const m = await artistInfo(q);
    if (!m) return text(ctx, '❌ No encontré esa canción. Usa: .lyrics artista - canción');
    a = m.artist; t = m.title;
  }
  const d = await getJSON(`https://api.lyrics.ovh/v1/${encodeURIComponent(a)}/${encodeURIComponent(t)}`);
  await text(ctx, `🎤 *${a} - ${t}*\n\n${(d.lyrics || 'Sin letra').slice(0, 3500)}`);
}

async function cover(ctx) {
  const m = await artistInfo(ctx.args.join(' '));
  if (!m?.cover) return text(ctx, 'Uso: *.cover canción*');
  await reply(ctx, { image: { url: m.cover }, caption: `💿 ${m.title} — ${m.artist}` });
}

export const mediaCommands = {
  play,
  play2: play,
  ytmp3: play,
  lyrics,
  cover,
  spotify: async (ctx) => {
    const m = await artistInfo(ctx.args.join(' '));
    if (!m) return text(ctx, 'Uso: *.spotify canción*');
    await text(ctx, `🎵 *${m.title}*\n🎤 ${m.artist}\n💿 ${m.album}\n🎼 ${m.genre} • ${m.year}`);
  },
};
