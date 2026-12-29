import { text, target, user, rand } from '../lib/h.js';

// Sorteos de dinero, regalos y pagos entre usuarios. Todo usa la cartera (coins).
const RAFFLE_MS = 5 * 60 * 1000;
const RAFFLE_MAX = 1_000_000;

const parseAmount = (v) => {
  const n = Math.floor(Number(String(v || '').replace(/[.,](?=\d{3}\b)/g, '')));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const firstAmount = (ctx) => parseAmount(ctx.args.find((a) => /^\d[\d.,]*$/.test(a)));
const fmt = (n) => new Intl.NumberFormat('es').format(n);

// Si el sorteo ya caducó o alguien lo tira, se elige ganador al azar.
async function drawIfDue(ctx, force = false) {
  const r = ctx.db.raffle;
  if (!r) return null;
  if (!force && Date.now() < r.ends) return null;
  delete ctx.db.raffle;
  await ctx.saveDB(ctx.db);
  if (!r.entries.length) {
    await text(ctx, '🎉 El sorteo terminó sin participantes. Nadie ganó.');
    return null;
  }
  const winner = r.entries[rand(0, r.entries.length - 1)];
  user(ctx, winner).coins += r.amount;
  await ctx.saveDB(ctx.db);
  await ctx.sock.sendMessage(ctx.jid, { text: `🎉 *SORTEO TERMINADO*\n🏆 Ganador: @${winner}\n💰 Premio: *${fmt(r.amount)}* monedas\n👥 Participantes: ${r.entries.length}`, mentions: [`${winner}@s.whatsapp.net`] }, { quoted: ctx.msg });
  return winner;
}

export const moneyCommands = {
  sorteo: async (ctx) => {
    const arg = (ctx.args[0] || '').toLowerCase();
    if (arg === 'unirse') return moneyCommands.su(ctx);
    if (arg === 'tirar') {
      if (!ctx.db.raffle) return text(ctx, 'No hay ningún sorteo activo.');
      return void (await drawIfDue(ctx, true));
    }
    await drawIfDue(ctx);
    if (ctx.db.raffle) {
      const left = Math.max(0, Math.ceil((ctx.db.raffle.ends - Date.now()) / 60000));
      return text(ctx, `🎟️ Ya hay un sorteo de *${fmt(ctx.db.raffle.amount)}* monedas (${ctx.db.raffle.entries.length} participantes). Únete con *#su*. Queda ~${left} min.`);
    }
    const amount = firstAmount(ctx);
    if (!amount || amount > RAFFLE_MAX) return text(ctx, 'Uso: *#sorteo cantidad*, por ejemplo *#sorteo 500*');
    ctx.db.raffle = { amount, entries: [], ends: Date.now() + RAFFLE_MS, by: ctx.senderNum, jid: ctx.jid };
    await ctx.saveDB(ctx.db);
    await text(ctx, `🎉 *SORTEO*: premio de *${fmt(amount)}* monedas.\nÚnete con *#su* o *#sorteo unirse*. Se sortea solo en 5 min, o antes con *#sorteo tirar*.`);
  },

  su: async (ctx) => {
    await drawIfDue(ctx);
    const r = ctx.db.raffle;
    if (!r) return text(ctx, 'No hay ningún sorteo activo. Crea uno con *#sorteo cantidad*.');
    if (r.entries.includes(ctx.senderNum)) return text(ctx, 'Ya estás dentro del sorteo. 🍀');
    r.entries.push(ctx.senderNum);
    await ctx.saveDB(ctx.db);
    await text(ctx, `✅ Te uniste al sorteo de *${fmt(r.amount)}* monedas. Participantes: ${r.entries.length}.`);
  },

  give: transfer('regalaste'),
  pay: transfer('pagaste'),
};

function transfer(verb) {
  return async (ctx) => {
    const to = ctx.normNum(target(ctx) || '');
    const amount = firstAmount(ctx);
    if (!to) return text(ctx, `Uso: *#${verb === 'regalaste' ? 'give' : 'pay'} cantidad* respondiendo al mensaje o mencionando a alguien.`);
    if (to === ctx.senderNum) return text(ctx, 'No puedes enviarte dinero a ti mismo.');
    if (!amount) return text(ctx, 'Indica una cantidad válida.');
    const from = user(ctx);
    if (from.coins < amount) return text(ctx, `❌ No tienes suficiente. Cartera: *${fmt(from.coins)}*`);
    const dest = user(ctx, to);
    from.coins -= amount;
    dest.coins += amount;
    await ctx.saveDB(ctx.db);
    await ctx.sock.sendMessage(ctx.jid, { text: `💸 Has ${verb} *${fmt(amount)}* monedas a @${to}. Tu cartera: *${fmt(from.coins)}*`, mentions: [`${to}@s.whatsapp.net`] }, { quoted: ctx.msg });
  };
}
