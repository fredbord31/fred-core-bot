import { coreCommands } from './core.js';
import { mediaCommands } from './media.js';
import { animeCommands } from './anime.js';
import { utilCommands } from './util.js';

const ALIASES = {
  sticker: 's',
  saldo: 'bal',
  work: 'daily',
  top: 'topharem',
  kickall: 'kick',
  mute: 'cerrar',
  unmute: 'abrir',
  tag: 'hidetag',
  gpt: 'ai',
  x: 'tw',
};

export function createCommandRegistry() {
  const handlers = { ...coreCommands, ...utilCommands, ...mediaCommands, ...animeCommands };

  for (const [alias, target] of Object.entries(ALIASES)) {
    if (!handlers[alias] && handlers[target]) handlers[alias] = handlers[target];
  }

  return {
    has: (cmd) => Object.hasOwn(handlers, cmd),
    list: () => Object.keys(handlers),
    run: (cmd, ctx) => handlers[cmd](ctx),
  };
}
