import { getJSON } from './media.js';
import { fetchBuf } from '../lib/downloaders.js';

const reply = (ctx, content) => ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
const text = (ctx, t) => reply(ctx, { text: t });

const ANILIST = 'https://graphql.anilist.co';
const gql = async (query, variables) =>
  (await getJSON(ANILIST, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'FredCoreBot/2.0' },
    body: JSON.stringify({ query, variables }),
  })).data;

const CHAR_FIELDS = `id name{full} image{large} favourites gender media(perPage:1,sort:POPULARITY_DESC){nodes{title{romaji}}}`;

const toChar = (c) => ({
  id: c.id,
  name: c.name.full,
  img: c.image.large,
  anime: c.media?.nodes?.[0]?.title?.romaji || 'Desconocido',
  favs: c.favourites || 0,
  value: Math.max(50, Math.min(5000, Math.round((c.favourites || 0) / 20))),
});

async function randomChar() {
  // páginas de personajes populares (AniList ordena por favoritos); ~3000 personajes
  const page = 1 + Math.floor(Math.random() * 60);
  const d = await gql(
    `query($page:Int){Page(page:$page,perPage:25){characters(sort:FAVOURITES_DESC){${CHAR_FIELDS}}}}`,
    { page }
  );
  const list = d.Page.characters;
  return toChar(list[Math.floor(Math.random() * list.length)]);
}

async function searchChar(name) {
  const d = await gql(`query($s:String){Character(search:$s){${CHAR_FIELDS}}}`, { s: name });
  return d.Character ? toChar(d.Character) : null;
}

const card = (c, extra = '') =>
  `🌸 *${c.name}*\n📺 ${c.anime}\n❤️ ${c.favs} favoritos\n💎 Valor: *${c.value}*${extra}`;

function userOf(ctx) {
  ctx.db.users[ctx.senderNum] ??= { coins: 0, lastDaily: 0 };
  ctx.db.users[ctx.senderNum].chars ??= [];
  return ctx.db.users[ctx.senderNum];
}

export const animeCommands = {
  rw: async (ctx) => {
    const c = await randomChar();
    ctx.db.drops ??= {};
    ctx.db.drops[ctx.jid] = c;
    await reply(ctx, { image: { url: c.img }, caption: `${card(c)}\n\n✨ Responde con *.claim* para reclamarla.` });
  },
  claim: async (ctx) => {
    const drop = ctx.db.drops?.[ctx.jid];
    if (!drop) return text(ctx, '❌ No hay personaje disponible. Usa *.rw* primero.');
    const taken = Object.entries(ctx.db.users).find(([, u]) => u.chars?.some((x) => x.id === drop.id));
    if (taken) return text(ctx, `💔 *${drop.name}* ya fue reclamada por +${taken[0]}.`);
    const u = userOf(ctx);
    u.chars.push(drop);
    delete ctx.db.drops[ctx.jid];
    await ctx.saveDB(ctx.db);
    await text(ctx, `💖 ¡Reclamaste a *${drop.name}*! (${u.chars.length} en tu harem)`);
  },
  harem: async (ctx) => {
    const u = userOf(ctx);
    if (!u.chars.length) return text(ctx, '💔 Tu harem está vacío. Usa *.rw* y *.claim*.');
    const total = u.chars.reduce((s, c) => s + c.value, 0);
    const lines = u.chars.slice(0, 40).map((c, i) => `${i + 1}. ${c.name} — _${c.anime}_ (${c.value})`);
    await text(ctx, `🌸 *HAREM DE +${ctx.senderNum}*\n💎 Valor total: *${total}*\n\n${lines.join('\n')}`);
  },
  topharem: async (ctx) => {
    const rows = Object.entries(ctx.db.users)
      .map(([n, u]) => [n, (u.chars || []).reduce((s, c) => s + c.value, 0), (u.chars || []).length])
      .filter(([, , n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    if (!rows.length) return text(ctx, 'Nadie tiene personajes todavía.');
    await text(ctx, `🏆 *TOP HAREM*\n\n${rows.map(([n, v, k], i) => `${i + 1}. +${n} — ${k} pj • ${v} 💎`).join('\n')}`);
  },
  charinfo: async (ctx) => {
    const name = ctx.args.join(' ');
    if (!name) return text(ctx, 'Uso: *.charinfo nombre*');
    const c = await searchChar(name);
    if (!c) return text(ctx, '❌ No encontré ese personaje.');
    await reply(ctx, { image: { url: c.img }, caption: card(c) });
  },
  searchchar: async (ctx) => animeCommands.charinfo(ctx),
  givechar: async (ctx) => {
    const target = ctx.msg.message?.extendedTextMessage?.contextInfo?.participant;
    const name = ctx.args.join(' ').toLowerCase();
    if (!target || !name) return text(ctx, 'Responde al mensaje de alguien con *.givechar nombre*');
    const u = userOf(ctx);
    const i = u.chars.findIndex((c) => c.name.toLowerCase().includes(name));
    if (i < 0) return text(ctx, '❌ No tienes ese personaje.');
    const [c] = u.chars.splice(i, 1);
    const tn = ctx.normNum(target);
    ctx.db.users[tn] ??= { coins: 0, lastDaily: 0 };
    (ctx.db.users[tn].chars ??= []).push(c);
    await ctx.saveDB(ctx.db);
    await text(ctx, `🎁 Diste a *${c.name}* a +${tn}.`);
  },
};

// Imágenes anime (nekos.best, sin API key)
const NEKOS = { waifu: 'waifu', neko: 'neko', husbando: 'husbando', kitsune: 'kitsune', wallpaper: 'waifu' };
export const nekosImage = async (cat) => {
  const d = await getJSON(`https://nekos.best/api/v2/${cat}`);
  return d.results[0];
};
for (const [cmd, cat] of Object.entries(NEKOS)) {
  animeCommands[cmd] = async (ctx) => {
    let results;
    try {
      ({ results } = await getJSON(`https://nekos.best/api/v2/${cat}?amount=3`, {}, 10000));
    } catch { return text(ctx, 'No pude contactar con el proveedor de imágenes de anime. Prueba en un momento.'); }
    for (const { url, artist_name } of results || []) {
      if (!/^https:\/\/nekos\.best\/api\/v2\//i.test(url)) continue;
      const image = await fetchBuf(url, {}, 5000).catch(() => null);
      if (image?.length) return reply(ctx, { image, caption: `🌸 ${cmd}${artist_name ? `\n🎨 ${artist_name}` : ''}` });
    }
    return text(ctx, 'Las imágenes de anime no están disponibles ahora. Prueba en un momento.');
  };
}
