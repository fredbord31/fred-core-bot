// Comandos +18 de anime/hentai. Apagados por defecto; solo funcionan en grupos donde un admin
// los encendió con #nsfw on. Las imágenes salen de Danbooru (dibujos, no fotos reales).
import { text, reply, group, isGroup, needAdmin, getJSON, getBuffer, pick } from '../lib/h.js';

// Solo se acepta lo etiquetado como personaje adulto...
const ADULT_TAG = 'mature_female';
// ...y aun así se descarta cualquier rastro de menores, falta de consentimiento o fotos reales.
const BLOCKED = /loli|shota|child|toddler|baby|infant|underage|young|teen|aged_down|age_difference|age_regression|school|student|serafuku|gakuran|randoseru|kindergarten|petite|flat_chest|short_stature|size_difference|mother_and_|father_and_|incest|rape|forced|molestation|unconscious|sleep|drugged|crying|guro|gore|snuff|bestiality|photo|real_life/;

export function isAllowed(post) {
  const tags = (post.tag_string || '').split(' ');
  return post.rating === 'e'
    && tags.includes(ADULT_TAG)
    && !tags.some((t) => BLOCKED.test(t))
    && /^(?:jpg|jpeg|png)$/.test(post.file_ext)
    && !!(post.large_file_url || post.file_url);
}

async function findImage(tag) {
  const url = (page) => `https://danbooru.donmai.us/posts.json?tags=${tag}+${ADULT_TAG}&limit=100&page=${page}`;
  let posts = (await getJSON(url(1 + Math.floor(Math.random() * 10)))).filter(isAllowed);
  if (!posts.length) posts = (await getJSON(url(1))).filter(isAllowed);
  return posts.length ? pick(posts) : null;
}

const command = (tag, label) => async (ctx) => {
  if (!isGroup(ctx)) return text(ctx, '🔞 Los comandos +18 solo funcionan en grupos con *#nsfw on*.');
  if (!ctx.db.groups[ctx.jid]?.nsfw) return text(ctx, '🔞 Los comandos +18 están apagados en este grupo. Un admin puede encenderlos con *#nsfw on*.');
  try {
    const post = await findImage(tag);
    if (!post) return text(ctx, '❌ No encontré imágenes. Prueba otra vez.');
    const image = await getBuffer(post.large_file_url || post.file_url);
    await reply(ctx, { image, caption: `🔞 ${label}`, viewOnce: false });
  } catch (e) {
    console.error('nsfw:', e.message);
    await text(ctx, '❌ No pude traer la imagen. Prueba otra vez en un momento.');
  }
};

async function nsfw(ctx) {
  const a = (ctx.args[0] || '').toLowerCase();
  if (a !== 'on' && a !== 'off') {
    const on = isGroup(ctx) && ctx.db.groups[ctx.jid]?.nsfw;
    return text(ctx, `🔞 NSFW está *${on ? 'encendido' : 'apagado'}*.\nUsa *#nsfw on* o *#nsfw off* (admins del grupo). Solo para mayores de 18.`);
  }
  if (!(await needAdmin(ctx))) return;
  group(ctx).nsfw = a === 'on';
  await ctx.saveDB(ctx.db);
  await text(ctx, a === 'on'
    ? '🔞 NSFW *encendido*. Este grupo debe ser solo para mayores de 18.'
    : '⛔ NSFW *apagado*.');
}

export const nsfwCommands = {
  nsfw,
  hentai: command('sex', 'Hentai'),
  cum: command('cum', 'Cum'),
  cumshot: command('ejaculation', 'Cumshot'),
  blowjob: command('fellatio', 'Blowjob'),
  paizuri: command('paizuri', 'Paizuri'),
  anal: command('anal', 'Anal'),
};
