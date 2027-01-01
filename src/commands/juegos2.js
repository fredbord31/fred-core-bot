// Juegos nuevos jugables dentro de WhatsApp (por turnos, con tablero en texto/emoji).
import { text, pick, rand, user } from '../lib/h.js';
import { webUrl } from '../lib/web-url.js';

const save = (ctx) => ctx.saveDB(ctx.db);
const G = (ctx) => (ctx.db.__g2 ??= {});
const key = (ctx) => ctx.jid + ctx.senderNum;
const reward = async (ctx, n, msg) => { const u = user(ctx); u.coins += n; await save(ctx); return msg; };

// ---------- AJEDREZ contra la IA (movimientos en formato e2e4, IA aleatoria con captura simple) ----------
const PIECE = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟', K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' };
const START = ['rnbqkbnr', 'pppppppp', '........', '........', '........', '........', 'PPPPPPPP', 'RNBQKBNR'];
const sq = (f, r) => 'abcdefgh'[f] + (8 - r);
const inb = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const white = (c) => c >= 'A' && c <= 'Z';
function moves(b, white_) {
  const out = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const c = b[r][f]; if (c === '.' || white(c) !== white_) continue;
    const t = c.toLowerCase();
    const add = (nf, nr) => { if (inb(nf, nr) && (b[nr][nf] === '.' || white(b[nr][nf]) !== white_)) out.push([f, r, nf, nr]); };
    const ray = (dirs) => dirs.forEach(([df, dr]) => { let nf = f + df, nr = r + dr; while (inb(nf, nr)) { if (b[nr][nf] === '.') out.push([f, r, nf, nr]); else { if (white(b[nr][nf]) !== white_) out.push([f, r, nf, nr]); break; } nf += df; nr += dr; } });
    if (t === 'p') {
      const d = white_ ? -1 : 1, st = white_ ? 6 : 1;
      if (inb(f, r + d) && b[r + d][f] === '.') { out.push([f, r, f, r + d]); if (r === st && b[r + 2 * d][f] === '.') out.push([f, r, f, r + 2 * d]); }
      for (const df of [-1, 1]) if (inb(f + df, r + d) && b[r + d][f + df] !== '.' && white(b[r + d][f + df]) !== white_) out.push([f, r, f + df, r + d]);
    } else if (t === 'n') [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(([a, b2]) => add(f + a, r + b2));
    else if (t === 'k') { for (let a = -1; a <= 1; a++) for (let b2 = -1; b2 <= 1; b2++) if (a || b2) add(f + a, r + b2); }
    else if (t === 'b') ray([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
    else if (t === 'r') ray([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    else if (t === 'q') ray([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]);
  }
  return out;
}
const apply = (b, m) => { const n = b.map((row) => [...row]); const [f, r, nf, nr] = m; let p = n[r][f]; if (p === 'P' && nr === 0) p = 'Q'; if (p === 'p' && nr === 7) p = 'q'; n[nr][nf] = p; n[r][f] = '.'; return n; };
const kingAlive = (b, w) => b.some((row) => row.includes(w ? 'K' : 'k'));
const board = (b) => ['8', '7', '6', '5', '4', '3', '2', '1'].map((n, r) => `${n} ` + b[r].map((c, f) => (c === '.' ? ((r + f) % 2 ? '🟫' : '⬜') : PIECE[c])).join('')).join('\n') + '\n   a b c d e f g h';
const parse = (s) => { const m = /^([a-h][1-8])([a-h][1-8])$/i.exec(s.trim()); if (!m) return null; const fx = (q) => [q.charCodeAt(0) - 97, 8 - Number(q[1])]; const [f, r] = fx(m[1].toLowerCase()), [nf, nr] = fx(m[2].toLowerCase()); return [f, r, nf, nr]; };
const sqName = (m) => sq(m[0], m[1]) + sq(m[2], m[3]);
function aiMove(b) {
  const ms = moves(b, false);
  if (!ms.length) return null;
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const capt = ms.filter((m) => b[m[3]][m[2]] !== '.');
  return capt.length && Math.random() < 0.7 ? capt.sort((x, y) => (val[b[y[3]][y[2]].toLowerCase()] || 0) - (val[b[x[3]][x[2]].toLowerCase()] || 0))[0] : pick(ms);
}

const chess = {
  async start(ctx, level) {
    const G2 = G(ctx); G2[key(ctx)] = { game: 'ajedrez', b: START.map((r) => [...r]), level };
    await text(ctx, `♟️ *AJEDREZ* · IA ${level}\nTú juegas blancas (mayúsculas). Escribe tu jugada así: *#jugar e2e4*\n\n${board(G2[key(ctx)].b)}\n\n🌐 Juega también en la web: ${webUrl('/juegos?game=chess')}`);
  },
  async move(ctx, s) {
    const st = G(ctx)[key(ctx)];
    const m = parse(s); if (!m) return text(ctx, 'Formato: *#jugar e2e4*');
    const legal = moves(st.b, true).find((x) => x.join() === m.join());
    if (!legal) return text(ctx, '❌ Movimiento no válido.');
    st.b = apply(st.b, legal);
    if (!kingAlive(st.b, false)) { delete G(ctx)[key(ctx)]; return reward(ctx, 150, `${board(st.b)}\n🏆 ¡Ganaste la partida! +150`); }
    const am = aiMove(st.b);
    if (!am) { delete G(ctx)[key(ctx)]; return reward(ctx, 150, `${board(st.b)}\n🤝 La IA no tiene jugadas. +150`); }
    st.b = apply(st.b, am);
    if (!kingAlive(st.b, true)) { delete G(ctx)[key(ctx)]; return text(ctx, `${board(st.b)}\n💀 Ganó la IA.`); }
    await text(ctx, `${board(st.b)}\n🤖 IA jugó *${sqName(am)}*. Tu turno: *#jugar ...*`);
  },
};

// ---------- Juegos de turnos rápidos (por chat, sin tablero) ----------
const QUIZ = [['¿Cuál es la capital de Francia?', 'paris'], ['¿Cuántos lados tiene un hexágono?', '6'], ['¿Qué planeta es el más grande?', 'jupiter'], ['¿Cuánto es 12 x 12?', '144'], ['¿Qué animal ladra?', 'perro'], ['¿Cuál es el océano más grande?', 'pacifico']];
const ADIV = [['fruta de color amarillo y curva', 'platano'], ['animal con rayas que vive en África', 'cebra'], ['lo que usas para escribir en la pared', 'tiza'], ['se abre y cierra para ver el mundo', 'ojos']];
const TRIVIA_ACTIVE = new Map();

export const juegos2Commands = {
  ajedrez: async (ctx) => {
    const lvl = (ctx.args[0] || 'facil').toLowerCase();
    const map = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil', extremo: 'Extremo' };
    if (!map[lvl]) return text(ctx, '♟️ *AJEDREZ* — elige nivel:\n*#ajedrez facil* · *#ajedrez medio* · *#ajedrez dificil* · *#ajedrez extremo*\nLuego juega con *#jugar e2e4*');
    await chess.start(ctx, map[lvl]);
  },
  jugar: (ctx) => {
    const st = G(ctx)[key(ctx)];
    if (!st || st.game !== 'ajedrez') return text(ctx, 'No tienes partida. Empieza con *#ajedrez facil*.');
    return chess.move(ctx, ctx.args.join(''));
  },
  rendirse: async (ctx) => { const st = G(ctx)[key(ctx)]; if (!st) return text(ctx, 'No tienes partida activa.'); delete G(ctx)[key(ctx)]; await text(ctx, '🏳️ Te rendiste. Partida cerrada.'); },
  trivia: async (ctx) => {
    const [q, a] = pick(QUIZ); TRIVIA_ACTIVE.set(key(ctx), a);
    await text(ctx, `🧠 *TRIVIA* (+50 monedas)\n${q}\nResponde con *#respuesta tu_respuesta*`);
  },
  respuesta: async (ctx) => {
    const a = TRIVIA_ACTIVE.get(key(ctx)); if (!a) return text(ctx, 'No hay trivia activa. Pide una con *#trivia*.');
    const ok = ctx.args.join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim() === a;
    TRIVIA_ACTIVE.delete(key(ctx));
    if (ok) return reward(ctx, 50, '✅ ¡Correcto! +50 monedas');
    await text(ctx, `❌ No es. La respuesta era: *${a}*`);
  },
  adivina: async (ctx) => {
    const [pista, a] = pick(ADIV); G(ctx)[key(ctx)] = { game: 'adivina', a };
    await text(ctx, `🔍 *ADIVINA* (+80 monedas)\nPista: ${pista}\nResponde con *#responde tu_respuesta*`);
  },
  responde: async (ctx) => {
    const st = G(ctx)[key(ctx)]; if (!st || st.game !== 'adivina') return text(ctx, 'No hay adivinanza. Usa *#adivina*.');
    const ok = ctx.args.join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim() === st.a;
    delete G(ctx)[key(ctx)];
    if (ok) return reward(ctx, 80, '🎉 ¡Acertaste! +80 monedas');
    await text(ctx, `❌ Era *${st.a}*`);
  },
  dado: async (ctx) => { const a = rand(1, 6), b = rand(1, 6); await reward(ctx, a > b ? 30 : 0, `🎲 Tú: *${a}* · Bot: *${b}*\n${a > b ? '🏆 ¡Ganas! +30' : a < b ? '💀 Pierdes.' : '🤝 Empate.'}`); },
  moneda: async (ctx) => { const s = Math.random() < 0.5; await text(ctx, `🪙 Salió *${s ? 'cara' : 'cruz'}*`); },
  piedra: async (ctx) => {
    const op = ['piedra', 'papel', 'tijera']; const me = (ctx.args[0] || '').toLowerCase(); const b = pick(op);
    if (!op.includes(me)) return text(ctx, 'Uso: *#piedra piedra|papel|tijera*');
    const win = (me === 'piedra' && b === 'tijera') || (me === 'papel' && b === 'piedra') || (me === 'tijera' && b === 'papel');
    const tie = me === b;
    await reward(ctx, win ? 25 : 0, `✊ Tú: *${me}* · Bot: *${b}*\n${tie ? '🤝 Empate' : win ? '🏆 Ganas +25' : '💀 Pierdes'}`);
  },
  reto: async (ctx) => {
    const retos = ['Escribe un poema de 4 versos sobre el chat.', 'Manda un audio diciendo un trabalenguas.', 'Di un chiste y espera que alguien se ría.', 'Pon tu estado como "soy un campeón" durante 10 minutos.'];
    await text(ctx, `🔥 *RETO ÉPICO*\n${pick(retos)}`);
  },
  cartas: async (ctx) => {
    const c = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']; const s = ['♠', '♥', '♦', '♣'];
    const me = `${pick(c)}${pick(s)}`, bot = `${pick(c)}${pick(s)}`;
    const v = (x) => ('AJQK'.includes(x[0]) ? (x[0] === 'A' ? 11 : 10) : Number(x.replace(/[^0-9]/g, '')));
    const r = v(me) > v(bot) ? '🏆 Ganas +25' : v(me) < v(bot) ? '💀 Pierdes' : '🤝 Empate';
    await reward(ctx, v(me) > v(bot) ? 25 : 0, `🃏 Tú: *${me}* · Bot: *${bot}*\n${r}`);
  },
  numero: async (ctx) => {
    const n = rand(1, 100); G(ctx)[key(ctx)] = { game: 'numero', n, t: 7 };
    await text(ctx, '🔢 *ADIVINA EL NÚMERO* (1-100, 7 intentos)\nEscribe *#num 50* para probar.');
  },
  num: async (ctx) => {
    const st = G(ctx)[key(ctx)]; if (!st || st.game !== 'numero') return text(ctx, 'Empieza con *#numero*.');
    const g = Number(ctx.args[0]); st.t--;
    if (g === st.n) { delete G(ctx)[key(ctx)]; return reward(ctx, 100, `🎉 ¡Era *${st.n}*! +100`); }
    if (st.t <= 0) { delete G(ctx)[key(ctx)]; return text(ctx, `💀 Se acabaron los intentos. Era *${st.n}*`); }
    await text(ctx, `${g > st.n ? '⬇️ Más bajo' : '⬆️ Más alto'} · te quedan ${st.t}`);
  },
};
