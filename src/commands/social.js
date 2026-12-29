import { anonymous } from './util.js';
import { text, reply, getJSON, target, ctxInfo, sendAnimeClip, pick } from '../lib/h.js';

const REACTIONS = {
  hug: ['hug', 'abraza a'], kiss: ['kiss', 'besa a'], slap: ['slap', 'abofetea a'], pat: ['pat', 'acaricia a'],
  cry: ['cry', 'llora por'], angry: ['pout', 'se enoja con'], baka: ['baka', 'le dice baka a'], dance: ['dance', 'baila con'],
  poke: ['poke', 'molesta a'], bonk: ['punch', 'golpea a'], kill: ['shoot', 'elimina a'], cuddle: ['cuddle', 'se acurruca con'],
  smile: ['smile', 'le sonríe a'], wink: ['wink', 'le guiña a'], bite: ['bite', 'muerde a'], blush: ['blush', 'se sonroja con'],
  laugh: ['laugh', 'se ríe de'], wave: ['wave', 'saluda a'], highfive: ['highfive', 'choca los cinco con'], tickle: ['tickle', 'hace cosquillas a'],
  sleep: ['sleep', 'se duerme con'], yeet: ['yeet', 'lanza a'], stare: ['stare', 'mira fijamente a'], facepalm: ['facepalm', 'se frustra con'],
};

const anilistInfo = async (type, name) => {
  const d = await getJSON('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `query($s:String,$t:MediaType){Media(search:$s,type:$t){title{romaji english} description(asHtml:false) averageScore episodes chapters status genres startDate{year} coverImage{extraLarge} siteUrl}}`,
      variables: { s: name, t: type },
    }),
  });
  return d.data?.Media;
};
const info = (type) => async (ctx) => {
  const name = ctx.args.join(' ');
  if (!name) return text(ctx, `Uso: *.${type === 'ANIME' ? 'anime' : 'manga'} nombre*`);
  const m = await anilistInfo(type, name);
  if (!m) return text(ctx, '❌ No encontré nada.');
  const desc = (m.description || '').replace(/<[^>]+>/g, '').slice(0, 500);
  await reply(ctx, {
    image: { url: m.coverImage.extraLarge },
    caption: `📺 *${m.title.english || m.title.romaji}*\n⭐ ${m.averageScore ?? '?'}/100 • ${m.status}\n${type === 'ANIME' ? `🎞️ ${m.episodes ?? '?'} eps` : `📚 ${m.chapters ?? '?'} caps`} • ${m.startDate?.year ?? ''}\n🏷️ ${m.genres.join(', ')}\n\n${desc}\n\n🔗 ${m.siteUrl}`,
  });
};

export const socialCommands = {
  anime: info('ANIME'),
  manga: info('MANGA'),
  ship: (ctx) => text(ctx, `💘 ${ctx.args.join(' ') || 'Ustedes'}: *${Math.floor(Math.random() * 101)}%* de compatibilidad`),
  cg: (ctx) => text(ctx, `🎯 Compatibilidad de grupo: *${Math.floor(Math.random() * 101)}%*`),
  anon: (ctx) => anonymous(ctx, '🕶️ *Mensaje anónimo:*', 'Uso: *.anon mensaje*'),
};
for (const [cmd, [cat, verb]] of Object.entries(REACTIONS)) {
  socialCommands[cmd] = async (ctx) => {
    const t = target(ctx);
    const me = `@${ctx.senderNum}`;
    const other = t ? `@${ctx.normNum(t)}` : pick(['todos', 'el aire']);
    const mentions = [`${ctx.senderNum}@s.whatsapp.net`, ...(t ? [t] : [])];
    await sendAnimeClip(ctx, cat, `🌸 ${me} ${verb} ${other}`, mentions);
  };
}
export { REACTIONS };
