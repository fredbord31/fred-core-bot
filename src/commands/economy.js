import { text, reply, target, user, cooldown, fmtMs, pick, rand, getJSON } from '../lib/h.js';

const SHOP = { pocion: [300, '🧪 Poción'], espada: [1500, '⚔️ Espada'], escudo: [1200, '🛡️ Escudo'], gato: [2500, '🐱 Gato'], laptop: [5000, '💻 Laptop'], corona: [20000, '👑 Corona'] };
const ASSETS = { bitcoin: 3000, ethereum: 900, tesla: 400, apple: 250, oro: 120 };
const price = (db, a) => {
  db.market ??= {};
  const m = (db.market[a] ??= { p: ASSETS[a], t: Date.now() });
  const steps = Math.min(48, Math.floor((Date.now() - m.t) / 600000));
  for (let i = 0; i < steps; i++) m.p = Math.max(ASSETS[a] * 0.3, Math.min(ASSETS[a] * 3, m.p * (0.92 + Math.random() * 0.17)));
  if (steps) m.t = Date.now();
  return Math.round(m.p);
};
const amount = (arg, max) => (arg === 'all' ? max : Math.floor(Number(arg)));
const need = async (ctx, n, max) => {
  if (!n || n < 1) { await text(ctx, 'Indica una cantidad válida.'); return false; }
  if (n > max) { await text(ctx, `❌ No tienes suficiente (${max}).`); return false; }
  return true;
};
const save = (ctx) => ctx.saveDB(ctx.db);

const jobCmd = (key, ms, win, lose, label) => async (ctx) => {
  const u = user(ctx);
  const left = cooldown(u, key, ms);
  if (left) return text(ctx, `⏳ Espera *${fmtMs(left)}*.`);
  const ok = Math.random() > lose;
  const amt = rand(win[0], win[1]);
  u.coins = Math.max(0, u.coins + (ok ? amt : -Math.floor(amt / 2)));
  await save(ctx);
  await text(ctx, ok ? `${label[0]} *+${amt}* monedas. Saldo: *${u.coins}*` : `${label[1]} *-${Math.floor(amt / 2)}* monedas. Saldo: *${u.coins}*`);
};

export const economyCommands = {
  work: jobCmd('work', 3600000, [150, 500], 0, ['💼 Trabajaste y ganaste', '']),
  crime: jobCmd('crime', 3600000, [300, 900], 0.45, ['🦹 Crimen exitoso:', '🚓 Te atraparon y perdiste']),
  slut: jobCmd('slut', 3600000, [200, 600], 0.3, ['💃 Ganaste', '😬 Mala noche, perdiste']),
  dep: async (ctx) => {
    const u = user(ctx); const n = amount(ctx.args[0], u.coins);
    if (!(await need(ctx, n, u.coins))) return;
    u.coins -= n; u.bank += n; await save(ctx);
    await text(ctx, `🏦 Depositaste *${n}*. Banco: *${u.bank}* • Cartera: *${u.coins}*`);
  },
  with: async (ctx) => {
    const u = user(ctx); const n = amount(ctx.args[0], u.bank);
    if (!(await need(ctx, n, u.bank))) return;
    u.bank -= n; u.coins += n; await save(ctx);
    await text(ctx, `💵 Retiraste *${n}*. Banco: *${u.bank}* • Cartera: *${u.coins}*`);
  },
  rob: async (ctx) => {
    const t = target(ctx); if (!t) return text(ctx, 'Menciona o responde a quien quieres robar.');
    const tn = ctx.normNum(t); if (tn === ctx.senderNum) return text(ctx, '🤨 No puedes robarte a ti.');
    const me = user(ctx); const v = user(ctx, tn);
    const left = cooldown(me, 'rob', 1800000); if (left) return text(ctx, `⏳ Espera *${fmtMs(left)}*.`);
    if (v.coins < 100) return text(ctx, '😅 No vale la pena, tiene muy poco en la cartera.');
    if (Math.random() < 0.5) { const n = Math.floor(v.coins * (0.1 + Math.random() * 0.2)); v.coins -= n; me.coins += n; await save(ctx); return text(ctx, `🥷 Le robaste *${n}* a @${tn}.`); }
    const fine = Math.min(me.coins, 200); me.coins -= fine; await save(ctx);
    await text(ctx, `🚓 Te atraparon. Multa: *${fine}*.`);
  },
  robbank: async (ctx) => {
    const me = user(ctx);
    const left = cooldown(me, 'robbank', 7200000); if (left) return text(ctx, `⏳ Espera *${fmtMs(left)}*.`);
    if (Math.random() < 0.25) { const n = rand(2000, 6000); me.coins += n; await save(ctx); return text(ctx, `🏦💰 ¡Asaltaste el banco! *+${n}*`); }
    const fine = Math.min(me.coins, 1000); me.coins -= fine; await save(ctx);
    await text(ctx, `🚔 Fallaste y pagas *${fine}* de fianza.`);
  },
  shop: (ctx) => text(ctx, `🛒 *TIENDA*\n${Object.entries(SHOP).map(([k, [p, n]]) => `• ${n} — *${k}* — ${p} 💰`).join('\n')}\n\nCompra con *.buy nombre*`),
  buy: async (ctx) => {
    const k = (ctx.args[0] || '').toLowerCase(); const item = SHOP[k];
    if (!item) return text(ctx, 'Uso: *.buy nombre* (mira *.shop*)');
    const u = user(ctx); const n = Math.max(1, Math.floor(Number(ctx.args[1])) || 1);
    if (u.coins < item[0] * n) return text(ctx, '❌ Saldo insuficiente.');
    u.coins -= item[0] * n; u.items[k] = (u.items[k] || 0) + n; await save(ctx);
    await text(ctx, `✅ Compraste ${n} × ${item[1]}.`);
  },
  sell: async (ctx) => {
    const k = (ctx.args[0] || '').toLowerCase(); const item = SHOP[k]; const u = user(ctx);
    if (!item || !u.items[k]) return text(ctx, 'Uso: *.sell nombre* (de tu inventario)');
    u.items[k]--; const g = Math.floor(item[0] * 0.6); u.coins += g; await save(ctx);
    await text(ctx, `💱 Vendiste ${item[1]} por *${g}*.`);
  },
  inventory: (ctx) => {
    const u = user(ctx);
    const items = Object.entries(u.items).filter(([, n]) => n > 0).map(([k, n]) => `• ${SHOP[k]?.[1] || k} × ${n}`);
    return text(ctx, `🎒 *INVENTARIO*\n💰 Cartera: ${u.coins}\n🏦 Banco: ${u.bank}\n${items.join('\n') || 'Sin objetos.'}`);
  },
  stocks: (ctx) => text(ctx, `📈 *MERCADO*\n${Object.keys(ASSETS).map((a) => `• ${a}: *${price(ctx.db, a)}* 💰`).join('\n')}\n\nCompra: *.invest bitcoin 500*  •  Vende: *.invest sell bitcoin*`),
  invest: async (ctx) => {
    const u = user(ctx); u.stocks ??= {};
    if ((ctx.args[0] || '') === 'sell') {
      const a = (ctx.args[1] || '').toLowerCase(); const h = u.stocks[a];
      if (!h) return text(ctx, 'No tienes de eso.');
      const v = Math.floor(h.units * price(ctx.db, a)); u.coins += v; delete u.stocks[a]; await save(ctx);
      return text(ctx, `💹 Vendiste ${a} por *${v}* (invertido ${h.cost}, ${v >= h.cost ? '+' : ''}${v - h.cost}).`);
    }
    const a = (ctx.args[0] || '').toLowerCase(); const n = amount(ctx.args[1], u.coins);
    if (!ASSETS[a]) return text(ctx, 'Uso: *.invest bitcoin 500* (mira *.stocks*)');
    if (!(await need(ctx, n, u.coins))) return;
    u.coins -= n; const units = n / price(ctx.db, a);
    u.stocks[a] = { units: (u.stocks[a]?.units || 0) + units, cost: (u.stocks[a]?.cost || 0) + n }; await save(ctx);
    await text(ctx, `📊 Invertiste *${n}* en ${a}.`);
  },
  crypto: (ctx) => economyCommands.stocks(ctx),
  loan: async (ctx) => {
    const u = user(ctx); if (u.debt) return text(ctx, `Ya debes *${u.debt}*. Paga con *.payloan*`);
    const n = Math.min(5000, Math.floor(Number(ctx.args[0]))); if (!n || n < 100) return text(ctx, 'Uso: *.loan 1000* (máx 5000, 10% de interés)');
    u.coins += n; u.debt = Math.ceil(n * 1.1); await save(ctx);
    await text(ctx, `🏦 Recibiste *${n}*. Debes *${u.debt}*.`);
  },
  payloan: async (ctx) => {
    const u = user(ctx); if (!u.debt) return text(ctx, '✅ No tienes deudas.');
    const n = Math.min(u.coins, u.debt); if (!n) return text(ctx, '❌ No tienes monedas.');
    u.coins -= n; u.debt -= n; await save(ctx);
    await text(ctx, u.debt ? `💳 Pagaste *${n}*. Aún debes *${u.debt}*.` : '✅ Deuda saldada.');
  },
  lottery: async (ctx) => {
    const u = user(ctx); const L = (ctx.db.lottery ??= { pot: 0, tickets: [] });
    if (ctx.args[0] === 'draw' && ctx.isOwner) {
      if (!L.tickets.length) return text(ctx, 'Sin boletos.');
      const w = pick(L.tickets); user(ctx, w).coins += L.pot; const pot = L.pot; L.pot = 0; L.tickets = []; await save(ctx);
      return ctx.sock.sendMessage(ctx.jid, { text: `🎟️ *GANADOR DE LA LOTERÍA*: @${w}\n💰 Premio: ${pot}`, mentions: [`${w}@s.whatsapp.net`] });
    }
    if (u.coins < 100) return text(ctx, '❌ Un boleto cuesta *100*.');
    u.coins -= 100; L.pot += 100; L.tickets.push(ctx.senderNum); await save(ctx);
    await text(ctx, `🎟️ Boleto comprado. Bote: *${L.pot}* • Boletos: ${L.tickets.length}\nEl dueño sortea con *.lottery draw*`);
  },
  casino: async (ctx) => {
    const u = user(ctx); const n = amount(ctx.args[0], u.coins);
    if (!(await need(ctx, n, u.coins))) return;
    const win = Math.random() < 0.45; u.coins += win ? n : -n; await save(ctx);
    await text(ctx, `🎲 ${win ? `🏆 Ganaste *+${n}*` : `💀 Perdiste *-${n}*`} • Saldo: *${u.coins}*`);
  },
  gacha: async (ctx) => {
    const u = user(ctx); if (u.coins < 500) return text(ctx, '❌ Una tirada cuesta *500*.');
    const page = 1 + Math.floor(Math.random() * 40);
    const d = await getJSON('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `query($p:Int){Page(page:$p,perPage:25){characters(sort:FAVOURITES_DESC){id name{full} image{large} favourites media(perPage:1){nodes{title{romaji}}}}}}`, variables: { p: page } }) });
    const c = pick(d.data.Page.characters);
    const ch = { id: c.id, name: c.name.full, img: c.image.large, anime: c.media.nodes[0]?.title.romaji || '?', favs: c.favourites, value: Math.max(50, Math.min(5000, Math.round(c.favourites / 20))) };
    const owner = Object.entries(ctx.db.users).find(([, x]) => x.chars?.some((y) => y.id === ch.id));
    u.coins -= 500;
    if (owner) { u.coins += 200; await save(ctx); return text(ctx, `🎰 Salió *${ch.name}* pero ya es de @${owner[0]}. Te devolvemos 200.`); }
    u.chars.push(ch); await save(ctx);
    await reply(ctx, { image: { url: ch.img }, caption: `🎰 *¡GACHA!*\n🌸 ${ch.name}\n📺 ${ch.anime}\n💎 ${ch.value}\nAñadido a tu harem.` });
  },
  marry: async (ctx) => {
    const t = target(ctx); if (!t) return text(ctx, 'Menciona a quien quieres proponer matrimonio.');
    const tn = ctx.normNum(t);
    if (!tn || tn === ctx.senderNum) return text(ctx, 'Menciona a otra persona del chat.');
    const me = user(ctx); const o = user(ctx, tn);
    if (me.partner) return text(ctx, '💍 Ya estás casado/a.');
    if (o.partner) return text(ctx, '💔 Esa persona ya está casada.');
    if (o.proposal === ctx.senderNum) { me.partner = tn; o.partner = ctx.senderNum; me.proposal = null; o.proposal = null; await save(ctx); return ctx.sock.sendMessage(ctx.jid, { text: `💒 ¡@${ctx.senderNum} y @${tn} se casaron!`, mentions: [`${ctx.senderNum}@s.whatsapp.net`, t] }); }
    me.proposal = tn; await save(ctx);
    await ctx.sock.sendMessage(ctx.jid, { text: `💍 @${ctx.senderNum} le propuso matrimonio a @${tn}.\nPara aceptar, @${tn} escribe *.marry* mencionándole.`, mentions: [`${ctx.senderNum}@s.whatsapp.net`, t] });
  },
  divorce: async (ctx) => {
    const me = user(ctx); if (!me.partner) return text(ctx, 'No estás casado/a.');
    const o = user(ctx, me.partner); o.partner = null; const p = me.partner; me.partner = null; await save(ctx);
    await text(ctx, `💔 Te divorciaste de @${p}.`);
  },
  top: (ctx) => {
    const rows = Object.entries(ctx.db.users).map(([n, u]) => [n, (u.coins || 0) + (u.bank || 0)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return text(ctx, `🏆 *TOP MONEDAS*\n${rows.map(([n, v], i) => `${i + 1}. @${n} — ${v} 💰`).join('\n') || 'Nadie aún.'}`);
  },
  daily: async (ctx) => {
    const u = user(ctx);
    const left = cooldown(u, 'daily', 86400000); if (left) return text(ctx, `⏳ Vuelve en *${fmtMs(left)}*.`);
    u.coins += 500; await save(ctx);
    await text(ctx, `💰 +500 monedas. Saldo: *${u.coins}*`);
  },
  bal: (ctx) => { const u = user(ctx, ctx.normNum(target(ctx) || ctx.senderNum)); return text(ctx, `💎 Cartera: *${u.coins}*\n🏦 Banco: *${u.bank}*${u.debt ? `\n💳 Deuda: *${u.debt}*` : ''}${u.partner ? `\n💍 Pareja: +${u.partner}` : ''}`); },
  weekly: async (ctx) => {
    const u = user(ctx);
    const left = cooldown(u, 'weekly', 604800000); if (left) return text(ctx, `⏳ Vuelve en *${fmtMs(left)}*.`);
    u.coins += 3000; await save(ctx);
    await text(ctx, `💰 +3000 monedas. Saldo: *${u.coins}*`);
  },
  monthly: async (ctx) => {
    const u = user(ctx);
    const left = cooldown(u, 'monthly', 2592000000); if (left) return text(ctx, `⏳ Vuelve en *${fmtMs(left)}*.`);
    u.coins += 15000; await save(ctx);
    await text(ctx, `💰 +15000 monedas. Saldo: *${u.coins}*`);
  },
};
