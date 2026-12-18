import { coreCommands } from './core.js';

const ALIASES = {
  sticker: 's',
  sgif: 's',
  toimg: 's',
  saldo: 'bal',
  work: 'daily',
  top: 'bal',
  kickall: 'kick',
  mute: 'cerrar',
  unmute: 'abrir',
};

const FAMILY_PREFIXES = ['s', 'fx', 'g', 'ai', 'u'];

export function createCommandRegistry() {
  const handlers = { ...coreCommands };

  for (const [alias, target] of Object.entries(ALIASES)) {
    if (!handlers[alias] && handlers[target]) {
      handlers[alias] = handlers[target];
    }
  }

  return {
    has(cmd) {
      if (handlers[cmd]) return true;
      return FAMILY_PREFIXES.some((p) => cmd.startsWith(p) && cmd.length > p.length);
    },
    async run(cmd, ctx) {
      if (handlers[cmd]) return handlers[cmd](ctx);
      return ctx.sock.sendMessage(
        ctx.jid,
        { text: `⚙️ Módulo *${cmd}* activo en cola (conecta su API/servicio en .env para salida externa).` },
        { quoted: ctx.msg }
      );
    },
  };
}

