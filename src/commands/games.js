import { text, reply, pick, rand, user } from '../lib/h.js';

const TRUTHS = ['¿Cuál ha sido tu mayor vergüenza?', '¿Quién fue tu primer crush?', '¿Qué es lo más raro que has buscado en internet?', '¿Qué secreto nunca le has contado a nadie?', '¿A quién del grupo le escribirías a las 3am?', '¿Cuál es tu peor hábito?'];
const DARES = ['Manda un audio cantando tu canción favorita.', 'Cambia tu foto de perfil por una de anime 1 hora.', 'Escribe tu última búsqueda de YouTube.', 'Manda un sticker al último chat que abriste.', 'Di 3 cosas buenas de la persona que menciones.', 'Haz 10 sentadillas y manda prueba.'];
const WORDS = ['anime', 'whatsapp', 'goku', 'naruto', 'pikachu', 'bot', 'pizza', 'musica', 'dragon', 'ninja', 'pirata', 'samurai', 'chocolate', 'guitarra', 'robot'];
const hang = new Map();
const rr = new Map();

const show = (h) => `${h.word.split('').map((c) => (h.got.has(c) ? c : '_')).join(' ')}\n❌ Fallos: ${h.miss.join(' ') || '-'} (${h.miss.length}/6)`;
const card = () => pick(['A♠', '2♥', '3♦', '4♣', '5♠', '6♥', '7♦', '8♣', '9♠', '10♥', 'J♦', 'Q♣', 'K♠']);
const val = (c) => { const r = c.slice(0, -1); return r === 'A' ? 11 : ['J', 'Q', 'K'].includes(r) ? 10 : Number(r); };
const total = (hand) => { let t = hand.reduce((s, c) => s + val(c), 0); let aces = hand.filter((c) => c.startsWith('A')).length; while (t > 21 && aces--) t -= 10; return t; };
const bj = new Map();

export const gameCommands = {
  truth: (ctx) => text(ctx, `🧐 *VERDAD*\n${pick(TRUTHS)}`),
  dare: (ctx) => text(ctx, `😈 *RETO*\n${pick(DARES)}`),
  duel: async (ctx) => {
    const ci = ctx.msg.message?.extendedTextMessage?.contextInfo;
    const t = ci?.mentionedJid?.[0] || ci?.participant;
    if (!t) return text(ctx, 'Menciona o responde a quien quieres retar.');
    const a = `${ctx.senderNum}@s.whatsapp.net`;
    const w = Math.random() < 0.5 ? a : t;
    await ctx.sock.sendMessage(ctx.jid, { text: `⚔️ @${ctx.senderNum} vs @${ctx.normNum(t)}\n🏆 Ganó @${ctx.normNum(w)}`, mentions: [a, t] }, { quoted: ctx.msg });
  },
  russian: (ctx) => {
    const k = ctx.jid + ctx.senderNum;
    const s = rr.get(k) || { bullet: rand(1, 6), n: 0 };
    s.n++;
    if (s.n === s.bullet) { rr.delete(k); return text(ctx, `💥 *BANG* en el disparo ${s.n}. Perdiste.`); }
    rr.set(k, s);
    return text(ctx, `🔫 *click*... sobreviviste (${s.n}/6). Escribe *.russian* otra vez.`);
  },
  roulette: async (ctx) => {
    const u = user(ctx);
    const color = (ctx.args[0] || '').toLowerCase(); const bet = Math.floor(Number(ctx.args[1]));
    if (!['rojo', 'negro', 'verde'].includes(color) || !bet || bet < 1 || bet > u.coins) return text(ctx, 'Uso: *.roulette rojo|negro|verde apuesta*');
    const n = rand(0, 36); const res = n === 0 ? 'verde' : n % 2 ? 'rojo' : 'negro';
    const win = res === color; const gain = win ? bet * (color === 'verde' ? 14 : 1) : -bet;
    u.coins += gain; await ctx.saveDB(ctx.db);
    await text(ctx, `🎡 Salió *${n} ${res}*\n${win ? `🏆 +${gain}` : `💀 ${gain}`} • Saldo: *${u.coins}*`);
  },
  mines: async (ctx) => {
    const u = user(ctx); const bet = Math.floor(Number(ctx.args[0])); const pickN = Math.floor(Number(ctx.args[1]));
    if (!bet || bet < 1 || bet > u.coins || !(pickN >= 1 && pickN <= 9)) return text(ctx, 'Uso: *.mines apuesta casilla(1-9)*  Hay 3 minas ocultas en 9 casillas.');
    const mines = new Set(); while (mines.size < 3) mines.add(rand(1, 9));
    const win = !mines.has(pickN);
    u.coins += win ? Math.floor(bet * 0.5) : -bet; await ctx.saveDB(ctx.db);
    const board = Array.from({ length: 9 }, (_, i) => (mines.has(i + 1) ? '💣' : '💎')).join('').match(/.{1,6}/g).join('\n');
    await text(ctx, `${board}\n${win ? `🏆 Casilla segura +${Math.floor(bet * 0.5)}` : `💥 Era mina -${bet}`} • Saldo: *${u.coins}*`);
  },
  hangman: (ctx) => {
    const h = { word: pick(WORDS), got: new Set(), miss: [] };
    hang.set(ctx.jid, h);
    return text(ctx, `🔤 *AHORCADO*\n${show(h)}\n\nAdivina con *.guess letra* o *.guess palabra*`);
  },
  guess: async (ctx) => {
    const h = hang.get(ctx.jid);
    if (!h) return text(ctx, 'No hay partida. Inicia con *.hangman*');
    const g = (ctx.args[0] || '').toLowerCase();
    if (!g) return text(ctx, 'Uso: *.guess letra*');
    if (g.length > 1) {
      if (g === h.word) { hang.delete(ctx.jid); return text(ctx, `🏆 ¡Correcto! Era *${h.word}*`); }
      h.miss.push('✖');
    } else if (h.word.includes(g)) h.got.add(g);
    else if (!h.miss.includes(g)) h.miss.push(g);
    if (h.word.split('').every((c) => h.got.has(c))) { hang.delete(ctx.jid); return text(ctx, `🏆 ¡Ganaste! La palabra era *${h.word}*`); }
    if (h.miss.length >= 6) { hang.delete(ctx.jid); return text(ctx, `💀 Perdiste. Era *${h.word}*`); }
    await text(ctx, show(h));
  },
  blackjack: async (ctx) => {
    const u = user(ctx); const k = ctx.senderNum; const a = (ctx.args[0] || '').toLowerCase();
    const g = bj.get(k);
    if (g && (a === 'hit' || a === 'pedir')) {
      g.me.push(card()); const t = total(g.me);
      if (t > 21) { bj.delete(k); u.coins -= g.bet; await ctx.saveDB(ctx.db); return text(ctx, `🃏 ${g.me.join(' ')} = ${t}\n💥 Te pasaste. -${g.bet}`); }
      return text(ctx, `🃏 ${g.me.join(' ')} = *${t}*\n*.blackjack hit* o *.blackjack stand*`);
    }
    if (g && (a === 'stand' || a === 'plantar')) {
      while (total(g.dealer) < 17) g.dealer.push(card());
      const m = total(g.me); const d = total(g.dealer); bj.delete(k);
      const res = d > 21 || m > d ? g.bet : m === d ? 0 : -g.bet;
      u.coins += res; await ctx.saveDB(ctx.db);
      return text(ctx, `🃏 Tú: ${g.me.join(' ')} = ${m}\n🏠 Casa: ${g.dealer.join(' ')} = ${d}\n${res > 0 ? `🏆 +${res}` : res === 0 ? '🤝 Empate' : `💀 ${res}`} • Saldo: *${u.coins}*`);
    }
    const bet = Math.floor(Number(a));
    if (!bet || bet < 1 || bet > u.coins) return text(ctx, 'Uso: *.blackjack apuesta* y luego *hit* o *stand*');
    const s = { bet, me: [card(), card()], dealer: [card(), card()] }; bj.set(k, s);
    await text(ctx, `🃏 Tus cartas: ${s.me.join(' ')} = *${total(s.me)}*\n🏠 Casa: ${s.dealer[0]} ?\n*.blackjack hit* o *.blackjack stand*`);
  },
  ttt: async (ctx) => {
    const S = (ctx.db.__ttt ??= {}); const k = ctx.jid + ctx.senderNum;
    const draw = (b) => b.map((c, i) => c || `${i + 1}`).join('').match(/.{3}/g).map((r) => r.split('').map((c) => ({ X: '❌', O: '⭕' }[c] || `${c}️⃣`)).join('')).join('\n');
    const win = (b, p) => [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]].some((l) => l.every((i) => b[i] === p));
    let b = S[k];
    const pos = Math.floor(Number(ctx.args[0])) - 1;
    if (!b || !(pos >= 0 && pos < 9)) { S[k] = Array(9).fill(''); return text(ctx, `⭕ *TRES EN RAYA* (tú ❌, bot ⭕)\n${draw(S[k])}\nJuega con *.ttt 1-9*`); }
    if (b[pos]) return text(ctx, '❌ Casilla ocupada.');
    b[pos] = 'X';
    if (win(b, 'X')) { delete S[k]; const u = user(ctx); u.coins += 100; await ctx.saveDB(ctx.db); return text(ctx, `${draw(b)}\n🏆 ¡Ganaste! +100`); }
    const free = b.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) { delete S[k]; return text(ctx, `${draw(b)}\n🤝 Empate`); }
    const tryWin = (p) => free.find((i) => { const c = [...b]; c[i] = p; return win(c, p); });
    b[tryWin('O') ?? tryWin('X') ?? (b[4] ? pick(free) : 4)] = 'O';
    if (win(b, 'O')) { delete S[k]; return text(ctx, `${draw(b)}\n💀 Ganó el bot`); }
    await text(ctx, draw(b));
  },
};
