import { coreCommands } from './core.js';
import { mediaCommands } from './media.js';
import { animeCommands } from './anime.js';
import { utilCommands } from './util.js';
import { socialCommands } from './social.js';
import { aiCommands } from './ai.js';
import { groupCommands } from './group.js';
import { ownerCommands } from './owner.js';
import { economyCommands } from './economy.js';
import { gameCommands } from './games.js';
import { juegos2Commands } from './juegos2.js';
import { juegos3Commands } from './juegos3.js';
import { toolCommands } from './tools.js';
import { SHORTCUTS } from './meta.js';
import { profileCommands } from './profile.js';
import { moneyCommands } from './money.js';
import { extraCommands } from './extra.js';
import { rpgCommands } from './rpg.js';
import { utilityPackCommands } from './utility-pack.js';
import { movieCommands } from './movie.js';
import { nsfwCommands } from './nsfw.js';
import { text } from '../lib/h.js';

const ALIASES = {
  sticker: 's', sgif: 's', svideo: 's', saludo: 'wave',
  saldo: 'bal', kickall: 'kick', tag: 'hidetag', close: 'cerrar', open: 'abrir',
  x: 'yt', yaml: 'json', serbot: 'subbot', play2: 'play', ytv: 'yt',
  tt: 'tiktok', ig: 'instagram', fb: 'facebook', mf: 'mediafire', spdl: 'spotifydl',
  ...SHORTCUTS,
};

export function createCommandRegistry() {
  // El orden importa: los últimos pisan a los primeros (economía reemplaza daily/bal de core)
  const handlers = { ...coreCommands, ...utilCommands, ...mediaCommands, ...animeCommands, ...socialCommands, ...aiCommands, ...groupCommands, ...ownerCommands, ...economyCommands, ...gameCommands, ...juegos2Commands, ...juegos3Commands, ...toolCommands, ...profileCommands, ...moneyCommands, ...extraCommands, ...rpgCommands, ...utilityPackCommands, ...movieCommands, ...nsfwCommands };
  const ownerOnly = new Set(Object.keys(ownerCommands).filter((cmd) => !['badge', 'mybot'].includes(cmd)));
  delete handlers.hidetag_; // placeholder
  for (const [alias, target] of Object.entries(ALIASES)) {
    if (!Object.hasOwn(handlers, alias) && Object.hasOwn(handlers, target)) {
      handlers[alias] = handlers[target];
      if (ownerOnly.has(target)) ownerOnly.add(alias);
    }
  }
  return {
    has: (cmd) => Object.hasOwn(handlers, cmd),
    list: () => Object.keys(handlers),
    isOwnerOnly: (cmd) => ownerOnly.has(cmd),
    run: (cmd, ctx) => ownerOnly.has(cmd) && !ctx.isOwner
      ? text(ctx, '⛔ Solo el dueño del bot puede usar ese comando.') : handlers[cmd](ctx),
  };
}
