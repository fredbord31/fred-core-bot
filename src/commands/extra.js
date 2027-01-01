import { text, reply, target, user, cooldown, fmtMs, pick, rand } from '../lib/h.js';

const MIN30 = 1800000;
const save = (ctx) => ctx.saveDB(ctx.db);
import { animeCommands } from './anime.js';
import { addExperience, progressForUser } from '../lib/progression.js';

const jidOf = (n) => `${n}@s.whatsapp.net`;
const shortName = (j) => String(j || '').split('@')[0];
const addXP = (u, n) => {
  return addExperience(u, n).level;
};
const bar = (p) => {
  const filled = Math.round(p / 10);
  return '█'.repeat(filled) + '░'.repeat(10 - filled);
};

// Trabajos: cada uno con su propio enfriamiento de 30 minutos
const JOBS = {
  pescar: ['🎣 Pescaste', '🎣 Se te escapó el pez, perdiste', [80, 300], 0.2],
  minar: ['⛏️ Minaste', '⛏️ Se derrumbó la mina, perdiste', [100, 350], 0.25],
  cazar: ['🏹 Cazaste', '🏹 La presa escapó, perdiste', [90, 320], 0.25],
  cosechar: ['🌾 Cosechaste', '🌾 Se malogró la cosecha, perdiste', [70, 250], 0.15],
  programar: ['💻 Programaste una app y cobraste', '💻 El cliente no pagó, perdiste', [150, 500], 0.3],
  cocinar: ['🍳 Vendiste tu comida', '🍳 Se quemó todo, perdiste', [60, 220], 0.2],
  taxi: ['🚕 Llevaste pasajeros y ganaste', '🚕 Multa de tránsito, perdiste', [80, 280], 0.2],
  repartir: ['📦 Repartiste paquetes y ganaste', '📦 Perdiste un paquete, perdiste', [70, 260], 0.2],
  limpiar: ['🧹 Limpiaste y te pagaron', '🧹 Rompiste algo, perdiste', [50, 200], 0.1],
  pintar: ['🎨 Pintaste un mural y cobraste', '🎨 Te quedó mal, perdiste', [90, 330], 0.25],
};

async function jobReply(ctx, key) {
  const u = user(ctx);
  const left = cooldown(u, key, MIN30);
  if (left) return text(ctx, `⏳ Espera *${fmtMs(left)}* para volver a ${key}.`);
  const [okLabel, failLabel, [lo, hi], lose] = JOBS[key];
  const ok = Math.random() > lose;
  const amt = rand(lo, hi);
  u.coins = Math.max(0, u.coins + (ok ? amt : -Math.floor(amt / 2)));
  const lvl = addXP(u, ok ? 10 : 3);
  await save(ctx);
  return text(ctx, ok ? `${okLabel} *+${amt}* monedas. Saldo: *${u.coins}* · +${ok ? 10 : 3} XP (nivel ${lvl})` : `${failLabel} *-${Math.floor(amt / 2)}* monedas. Saldo: *${u.coins}*`);
}

const jobHandlers = Object.fromEntries(Object.keys(JOBS).map((k) => [k, (ctx) => jobReply(ctx, k)]));

export const extraCommands = {
  ...jobHandlers,

  // #rw: personaje con enfriamiento propio de 30 minutos por persona
  rw: async (ctx) => {
    const u = user(ctx);
    const left = cooldown(u, 'rw', MIN30);
    if (left) return text(ctx, `⏳ Puedes volver a pedir personaje en *${fmtMs(left)}*.`);
    await save(ctx);
    return animeCommands.rw(ctx);
  },

  // #allw: ejecuta todos los trabajos que estén disponibles
  allw: async (ctx) => {
    const lines = [];
    const u = user(ctx);
    for (const key of Object.keys(JOBS)) {
      const left = cooldown(u, key, MIN30);
      if (left) { lines.push(`⏳ ${key}: ${fmtMs(left)}`); continue; }
      const [okLabel, failLabel, [lo, hi], lose] = JOBS[key];
      const ok = Math.random() > lose;
      const amt = rand(lo, hi);
      u.coins = Math.max(0, u.coins + (ok ? amt : -Math.floor(amt / 2)));
      addXP(u, ok ? 10 : 3);
      lines.push(ok ? `${okLabel} +${amt}` : `${failLabel} -${Math.floor(amt / 2)}`);
    }
    await save(ctx);
    const lvl = progressForUser(u).level;
    await text(ctx, `🧰 *TODOS LOS TRABAJOS*\n${lines.join('\n')}\n\n💰 Saldo: *${u.coins}* · ⭐ Nivel ${lvl}`);
  },

  // #top: sin texto, ranking de monedas; con texto, ranking aleatorio de ese tema
  top: async (ctx) => {
    const topic = ctx.args.join(' ').trim();
    if (!topic) {
      const rows = Object.entries(ctx.db.users).map(([n, u]) => [n, (u.coins || 0) + (u.bank || 0)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const mentions = rows.map(([n]) => jidOf(n));
      return reply(ctx, { text: `🏆 *TOP MONEDAS*\n${rows.map(([n, v], i) => `${i + 1}. @${n} — ${v} 💰`).join('\n') || 'Nadie aún.'}`, mentions });
    }
    const names = Object.keys(ctx.db.users).filter((n) => /^\d+$/.test(n)).slice(0, 10);
    if (!names.length) return text(ctx, 'Todavía no hay nadie para el ranking.');
    const lines = [...names].sort(() => Math.random() - 0.5).map((n, i) => `${i + 1}. @${n} — ${rand(1, 100)}`);
    return reply(ctx, { text: `🏆 *TOP ${topic.toUpperCase()}* (aleatorio)\n${lines.join('\n')}`, mentions: names.map(jidOf) });
  },

  // #tagtop: menciona a los 10 primeros del ranking de monedas
  tagtop: async (ctx) => {
    const rows = Object.entries(ctx.db.users).map(([n, u]) => [n, (u.coins || 0) + (u.bank || 0)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    if (!rows.length) return text(ctx, 'Nadie aún.');
    const mentions = rows.map(([n]) => jidOf(n));
    return reply(ctx, { text: `📣 *Top 10 mencionados*\n${rows.map(([n], i) => `${i + 1}. @${n}`).join('\n')}`, mentions });
  },

  // #gay: porcentaje aleatorio con barra y mención
  gay: async (ctx) => {
    const t = target(ctx);
    const who = t ? `@${shortName(t)}` : 'tú';
    const p = rand(0, 100);
    return reply(ctx, { text: `🏳️‍🌈 Gay: ${who} → *${p}%*\n${bar(p)}`, mentions: t ? [t] : [] });
  },

  // #menuowner: todos los comandos de dueño
  menuowner: async (ctx) => {
    if (!ctx.isOwner) return text(ctx, '⛔ Solo el dueño del bot puede usar ese comando.');
    return text(ctx, `👑 *MENÚ DE DUEÑO*
• #setowner @persona — añade un dueño
• #ownerdel @persona — quita un dueño
• #darme cantidad — te da monedas
• #banuser / #unbanuser — banear
• #vipadd / #vipdel / #viplist — VIP
• #broadcast — mensaje a todos
• #bcgroup — mensaje a grupos
• #block / #unblock — bloquear
• #setname / #setbio / #setppbot — perfil del bot
• #setprefix — cambiar prefijo
• #setmoney cantidad @persona — pone monedas (negativo = baja)
• #setlevel nivel @persona — pone nivel
• #setbanner — banner del menú
• #bots / #delsubbot — subbots
• #join / #leave — grupos
• #maintenance — modo mantenimiento
• #logs / #restart / #dbbackup — sistema
• #badge — insignia
• #menu — menú general`);
  },
};

export { JOBS };

// #mute @persona: silencia a una persona en el grupo (sus mensajes se borran al instante)
extraCommands.mute = async (ctx) => {
  if (!ctx.jid.endsWith('@g.us')) return text(ctx, '❌ Solo funciona en grupos.');
  const t = target(ctx);
  if (!t) return text(ctx, 'Uso: *#mute @persona* (menciona o responde a esa persona)');
  const n = ctx.normNum(t); // el mismo número con el que se revisan los mensajes
  if (n === ctx.ownerNum) return text(ctx, '😎 Al dueño no se le puede silenciar.');
  const g = ctx.db.groups[ctx.jid] ??= {};
  g.muted ??= {};
  g.muted[n] = true;
  await save(ctx);
  await ctx.sock.sendMessage(ctx.jid, { text: `🔇 @${t.split('@')[0]} silenciado.`, mentions: [t] });
};

extraCommands.unmute = async (ctx) => {
  if (!ctx.jid.endsWith('@g.us')) return text(ctx, '❌ Solo funciona en grupos.');
  const t = target(ctx);
  if (!t) return text(ctx, 'Uso: *#unmute @persona*');
  const g = ctx.db.groups[ctx.jid] ??= {};
  if (g.muted) { delete g.muted[ctx.normNum(t)]; delete g.muted[t.split('@')[0]]; }
  await save(ctx);
  await ctx.sock.sendMessage(ctx.jid, { text: `🔊 @${t.split('@')[0]} ya puede escribir.`, mentions: [t] });
};

// #añonuevo: sorpresa de Año Nuevo (una al azar)
extraCommands.añonuevo = async (ctx) => {
  const sorpresas = [
    '🎆🎇 *¡FELIZ AÑO NUEVO!* 🎇🎆\n🔥 Que este año sea épico, con grandes victorias y cero rendirse.',
    '🥂 *¡FELIZ AÑO NUEVO!* 🥂\n🏆 Brindo porque 2027 sea tu mejor año. ¡Salud!',
    '🎉 *¡FELIZ AÑO NUEVO!* 🎉\n🌟 Predicción oficial del bot: este año te va a ir de maravilla. Te lo juro.',
    '🧨💥 *¡FELIZ AÑO NUEVO!* 💥🧨\n👑 Hoy empieza tu año legendario. ¡A por todas!',
  ];
  await text(ctx, pick(sorpresas));
};
extraCommands.anonuevo = extraCommands.añonuevo;

extraCommands.cf = async (ctx) => {
  const u = user(ctx);
  const bet = Math.floor(Number(ctx.args[0]) || 0);
  const side = (ctx.args[1] || '').toLowerCase();
  if (bet < 1 || bet > u.coins || !['cara', 'cruz'].includes(side)) return text(ctx, 'Uso: *#cf cantidad cara* o *#cf cantidad cruz* (necesitas saldo)');
  if (bet > 3000) return text(ctx, 'La apuesta máxima en *#cf* es *3000*.');
  const result = Math.random() < 0.5 ? 'cara' : 'cruz';
  const won = result === side;
  u.coins += won ? bet : -bet;
  await save(ctx);
  const face = result === 'cara' ? '😵 ¡SALIÓ CARA! 😵' : '✝️ ¡SALIÓ CRUZ! ✝️';
  const line = '━'.repeat(14);
  const tail = won ? pick(['🔥 ¡SEGUIDA ASÍ!', '🤑 ¡Qué suerte!', '😎 Otra vez?']) : pick(['😤 ¡LA PRÓXIMA TE VENGÁS!', '😭 Mala racha...', '😒 Revancha ya']);
  await text(ctx, `🪙💀 *CARA O CRUZ* 💀🪙\n${line}\n   ${face}\n${line}\n${won ? `🏆 *GANASTE +${bet}*` : `💸 *PERDISTE -${bet}*`}\n💰 *SALDO: ${u.coins}*\n${tail}`);
};

// #robar @persona: si la víctima no tiene nada en el banco, es fácil; si tiene ahorros, casi imposible
extraCommands.robar = async (ctx) => {
  const t = target(ctx);
  if (!t) return text(ctx, 'Uso: *#robar @persona* (menciona a quien quieras robar)');
  const victimNum = t.split('@')[0];
  if (victimNum === ctx.senderNum) return text(ctx, 'No puedes robarte a ti mismo.');
  const me = user(ctx);
  const left = cooldown(me, 'robar', MIN30);
  if (left) return text(ctx, `⏳ Puedes robar otra vez en *${fmtMs(left)}*.`);
  const victim = user(ctx, victimNum);
  if (!victim.coins || victim.coins < 1) return text(ctx, `💀 @${victimNum} no tiene monedas que robar.`);
  const protectedBank = (victim.bank || 0) > 0;
  const chance = protectedBank ? 0.05 : 0.5;
  if (Math.random() < chance) {
    const pct = rand(10, 30) / 100;
    const amt = Math.max(1, Math.floor(victim.coins * pct));
    victim.coins -= amt; me.coins += amt;
    await save(ctx);
    return reply(ctx, { text: `🥷 *ROBO EXITOSO*\n✅ Le robaste *${amt}* a @${victimNum}\n💰 Tu saldo: *${me.coins}*`, mentions: [t] });
  }
  const fine = Math.min(me.coins, 100);
  me.coins -= fine;
  await save(ctx);
  return reply(ctx, { text: `🚓 *TE ATRAPARON*\n💸 Multa: *-${fine}*\n💰 Tu saldo: *${me.coins}*${protectedBank ? '\n🏦 @' + victimNum + ' tiene ahorros en el banco, es muy difícil.' : ''}`, mentions: [t] });
};

extraCommands.nalg = async (ctx) => {
  const t = target(ctx);
  const who = t ? `@${shortName(t)}` : (ctx.args.join(' ') || 'alguien');
  const frames = [
    `👋 *${who}* recibe una nalgueada...`,
    `💥 *PAF!* Nalgueada directa a ${who}`,
    `😳 ${who} se sonroja y sale corriendo 🏃💨`,
  ];
  await reply(ctx, { text: frames[0], mentions: t ? [t] : [] });
  for (const f of frames.slice(1)) {
    await new Promise((r) => setTimeout(r, 900));
    await reply(ctx, { text: f, mentions: t ? [t] : [] });
  }
};
