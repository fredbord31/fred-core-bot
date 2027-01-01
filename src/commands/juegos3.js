// Más juegos jugables en WhatsApp y el menú épico #juegos.
import { text, pick, rand, user } from '../lib/h.js';

const save = (ctx) => ctx.saveDB(ctx.db);
const G = (ctx) => (ctx.db.__g3 ??= {});
const key = (ctx) => ctx.jid + ctx.senderNum;
const reward = async (ctx, n, msg) => { const u = user(ctx); u.coins += n; await save(ctx); return msg; };
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const WORDS = ['dragon', 'pirata', 'ninja', 'samurai', 'guitarra', 'chocolate', 'robot', 'galaxia', 'volcan', 'tigre'];
const EMOJIS = [['🍕🍔🍟', 'comida rapida'], ['🐶🐱🐭', 'mascotas'], ['⚽🏀🏈', 'deportes'], ['🌧️☂️🌈', 'clima']];

export const juegos3Commands = {
  juegos: (ctx) => text(ctx, [
    '╔══════════════════════╗',
    '      🎮 *CENTRO DE JUEGOS* 🎮',
    '╚══════════════════════╝',
    '',
    '⚔️ *DUELOS Y AZAR*',
    '• *#duel* @persona · *#ruleta* · *#russian* · *#mines*',
    '• *#blackjack* · *#dado* · *#moneda* · *#cartas*',
    '• *#tragaperras* · *#carrera* · *#batalla* · *#tiro*',
    '',
    '🧠 *MENTE*',
    '• *#trivia* / *#respuesta* · *#adivina* / *#responde*',
    '• *#numero* / *#num* · *#mates* · *#palabra* · *#emojis*',
    '• *#memoria* · *#mayor* · *#verdad* / *#reto*',
    '',
    '♟️ *ESTRATEGIA*',
    '• *#ajedrez facil|medio|dificil|extremo* → *#jugar e2e4*',
    '• *#ttt* (tres en raya) · *#piedra* piedra|papel|tijera',
    '',
    '⚔️ *AVENTURAS · DESDE NIVEL 7*',
    '• *#mazmorra* (3 salas) · *#boss* · *#atacar* · *#curar* · *#huir*',
    '',
    '🏆 Juega aquí mismo con los comandos. *#rendirse* cierra la partida de ajedrez.',
  ].join('\n')),

  tragaperras: async (ctx) => {
    const s = ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣'];
    const r = [pick(s), pick(s), pick(s)];
    const win = r[0] === r[1] && r[1] === r[2];
    const pay = win ? (r[0] === '💎' ? 500 : 150) : 0;
    await reward(ctx, pay, `🎰 ${r.join(' ')}\n${win ? `🏆 ¡Premio! +${pay}` : '💀 Sin suerte esta vez'}`);
  },
  carrera: async (ctx) => {
    const me = rand(1, 10), bot = rand(1, 10);
    const win = me > bot;
    await reward(ctx, win ? 60 : 0, `🏁 Tú sacaste *${me}* · Bot *${bot}*\n${me === bot ? '🤝 Empate' : win ? '🏆 ¡Ganas la carrera! +60' : '💀 Te ganó el bot'}`);
  },
  batalla: async (ctx) => {
    let hp1 = 30, hp2 = 30, log = [];
    while (hp1 > 0 && hp2 > 0) {
      const a = rand(3, 9), b = rand(3, 9);
      hp2 -= a; hp1 -= b; log.push(`⚔️ ${a} · 🛡️ ${b}`);
      if (log.length > 20) break;
    }
    const win = hp2 <= 0 && hp1 > 0;
    await reward(ctx, win ? 120 : 0, `${log.slice(-3).join('\n')}\n❤️ Tú ${Math.max(hp1, 0)} · Bot ${Math.max(hp2, 0)}\n${win ? '🏆 ¡Victoria épica! +120' : hp1 <= 0 && hp2 <= 0 ? '🤝 Empate' : '💀 Derrota'}`);
  },
  tiro: async (ctx) => {
    const ok = Math.random() < 0.55;
    await reward(ctx, ok ? 40 : 0, `🎯 ${ok ? '¡Diana! +40' : 'Fallaste el tiro.'}`);
  },
  mayor: async (ctx) => {
    const a = rand(1, 100), b = rand(1, 100);
    if (a === b) return text(ctx, `🔢 Ambos sacaron *${a}*. Empate.`);
    G(ctx)[key(ctx)] = { game: 'mayor', a, b };
    await text(ctx, `🔢 *MAYOR O MENOR*\nTu número: *${a}*\nEl del bot: ?\nResponde con *#mayor mayor* o *#mayor menor*`);
  },
  mates: async (ctx) => {
    const x = rand(2, 12), y = rand(2, 12), op = pick(['+', '-', 'x']);
    const res = op === '+' ? x + y : op === '-' ? x - y : x * y;
    G(ctx)[key(ctx)] = { game: 'mates', res, t: Date.now() };
    await text(ctx, `🧮 *MATES RÁPIDO* (+40)\n¿Cuánto es *${x} ${op} ${y}*?\nResponde con *#mates tu_numero*`);
  },
  palabra: async (ctx) => {
    const w = pick(WORDS); const mix = w.split('').sort(() => Math.random() - 0.5).join('');
    G(ctx)[key(ctx)] = { game: 'palabra', w };
    await text(ctx, `🔤 *PALABRA REVUELTA* (+70)\nDescifra: *${mix.toUpperCase()}*\nResponde con *#palabra tu_respuesta*`);
  },
  emojis: async (ctx) => {
    const [e, a] = pick(EMOJIS);
    G(ctx)[key(ctx)] = { game: 'emojis', a };
    await text(ctx, `😄 *ADIVINA CON EMOJIS* (+50)\n${e}\nResponde con *#emojis tu_respuesta*`);
  },
  memoria: async (ctx) => {
    const seq = Array.from({ length: 4 }, () => rand(1, 9));
    G(ctx)[key(ctx)] = { game: 'memoria', seq };
    await text(ctx, `🧠 *MEMORIA* (+90)\nMira la secuencia: *${seq.join(' ')}*\n(Escribe *#memoria* de nuevo para ver otra; responde con *#repite ${seq.join(' ')}*)`);
  },
  repite: async (ctx) => {
    const st = G(ctx)[key(ctx)]; if (!st || st.game !== 'memoria') return text(ctx, 'Empieza con *#memoria*.');
    delete G(ctx)[key(ctx)];
    if (ctx.args.join(' ') === st.seq.join(' ')) return reward(ctx, 90, '🎉 ¡Memoria perfecta! +90');
    await text(ctx, `❌ Era *${st.seq.join(' ')}*`);
  },
};

// Respuestas de los juegos de esta parte (#mayor, #mates, #palabra, #emojis).
const juegos3Answer = {
  mayor: async (ctx) => {
    const st = G(ctx)[key(ctx)]; if (!st || st.game !== 'mayor') return text(ctx, 'Empieza con *#mayor*.');
    delete G(ctx)[key(ctx)];
    const g = norm(ctx.args[0] || ''); const right = st.a > st.b ? 'mayor' : 'menor';
    if (g === right) return reward(ctx, 35, `✅ Era *${st.b}* · ${right}. +35`);
    await text(ctx, `❌ Tu número ${st.a} era ${right} que el bot (${st.b}).`);
  },
  mates: async (ctx) => {
    const st = G(ctx)[key(ctx)]; if (!st || st.game !== 'mates') return text(ctx, 'Empieza con *#mates*.');
    delete G(ctx)[key(ctx)];
    if (Number(ctx.args[0]) === st.res) return reward(ctx, 40, `✅ ¡Correcto! Era *${st.res}*. +40`);
    await text(ctx, `❌ Era *${st.res}*`);
  },
  palabra: async (ctx) => {
    const st = G(ctx)[key(ctx)]; if (!st || st.game !== 'palabra') return text(ctx, 'Empieza con *#palabra*.');
    delete G(ctx)[key(ctx)];
    if (norm(ctx.args.join(' ')) === st.w) return reward(ctx, 70, '🎉 ¡Correcto! +70');
    await text(ctx, `❌ Era *${st.w.toUpperCase()}*`);
  },
  emojis: async (ctx) => {
    const st = G(ctx)[key(ctx)]; if (!st || st.game !== 'emojis') return text(ctx, 'Empieza con *#emojis*.');
    delete G(ctx)[key(ctx)];
    if (norm(ctx.args.join(' ')) === st.a) return reward(ctx, 50, '🎉 ¡Correcto! +50');
    await text(ctx, `❌ Era *${st.a}*`);
  },
};

// Un mismo comando sirve para empezar y para responder: si hay partida activa, responde.
for (const name of Object.keys(juegos3Answer)) {
  const start = juegos3Commands[name];
  juegos3Commands[name] = (ctx) => (G(ctx)[key(ctx)]?.game === name ? juegos3Answer[name](ctx) : start(ctx));
}
