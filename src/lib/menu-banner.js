import { buildAnimeClip, pick } from './h.js';
import { MENU_FRAMES } from './menu.js';

const CLIPS = ['dance', 'happy', 'wave', 'smile', 'smug', 'nod', 'highfive', 'laugh', 'wink', 'think', 'thumbsup'];

export function compactMenu({ p, catalog, isListed, styleName }) {
  const frame = MENU_FRAMES[styleName];
  const prefix = p.length <= 12 ? p : '#';
  const rows = catalog.flatMap(([name, emoji, cmds]) => {
    const available = cmds.filter(([cmd]) => isListed(cmd));
    if (!available.length) return [];
    const category = name.split(/[ (]/)[0].toLowerCase();
    return [`${emoji} *${prefix}menu ${category}* · ${available.slice(0, 2).map(([cmd]) => prefix + cmd).join(' ')}`];
  });
  return [frame.top, frame.title, '*FRED CORE BOT*', '', ...rows,
    '', `*${prefix}menu completo* · Todos los comandos`, `*${prefix}help comando* · Cómo usarlo`, frame.bot].join('\n');
}

export async function sendAnimatedMenu(ctx, menu, prepareClip = buildAnimeClip) {
  const caption = compactMenu(menu);
  let content;
  try {
    content = await prepareClip(pick(CLIPS), caption, undefined, 480);
    // Algunas apps de WhatsApp rechazan pies de vídeo largos.
    if (content.caption.length > 970) content = { ...content, caption };
  } catch (e) {
    console.error('Banner del menú no disponible:', e.message);
    content = { text: caption };
  }
  return ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
}
