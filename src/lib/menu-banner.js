import { buildAnimeClip, pick } from './h.js';
import { buildMenu } from './menu.js';

const CLIPS = ['dance', 'happy', 'wave', 'smile', 'smug', 'nod', 'highfive', 'laugh', 'wink', 'think', 'thumbsup'];

export async function sendAnimatedMenu(ctx, menu, prepareClip = buildAnimeClip) {
  const { text: caption } = buildMenu(menu);
  let content;
  try {
    content = await prepareClip(pick(CLIPS), caption, undefined, 480);
  } catch (e) {
    console.error('Banner del menú no disponible:', e.message);
    content = { text: caption };
  }
  return ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
}
