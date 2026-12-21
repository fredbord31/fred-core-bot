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
import { toolCommands } from './tools.js';
import { SHORTCUTS } from './meta.js';

const ALIASES = {
  sticker: 's', sgif: 's', svideo: 's', saludo: 'wave',
  saldo: 'bal', kickall: 'kick', mute: 'cerrar', unmute: 'abrir', tag: 'hidetag',
  x: 'yt', yaml: 'json', serbot: 'subbot', play2: 'play', ytv: 'yt',
  tt: 'tiktok', ig: 'instagram', fb: 'facebook', mf: 'mediafire', spdl: 'spotifydl',
  ...SHORTCUTS,
};

export function createCommandRegistry() {
  // El orden importa: los últimos pisan a los primeros (economía reemplaza daily/bal de core)
  const handlers = { ...coreCommands, ...utilCommands, ...mediaCommands, ...animeCommands, ...socialCommands, ...aiCommands, ...groupCommands, ...ownerCommands, ...economyCommands, ...gameCommands, ...toolCommands };
  delete handlers.hidetag_; // placeholder
  for (const [alias, target] of Object.entries(ALIASES)) {
    if (!handlers[alias] && handlers[target]) handlers[alias] = handlers[target];
  }
  return {
    has: (cmd) => Object.hasOwn(handlers, cmd),
    list: () => Object.keys(handlers),
    run: (cmd, ctx) => handlers[cmd](ctx),
  };
}
