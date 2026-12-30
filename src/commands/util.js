import crypto from 'node:crypto';
import { getJSON } from './media.js';
import { canAdmin, updateGroupMember, ffmpeg } from '../lib/h.js';

const reply = (ctx, content) => ctx.sock.sendMessage(ctx.jid, content, { quoted: ctx.msg });
const text = (ctx, t) => reply(ctx, { text: t });
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const mentionedOrQuoted = (ctx) => {
  const ci = ctx.msg.message?.extendedTextMessage?.contextInfo;
  return ci?.mentionedJid?.[0] || ci?.participant || null;
};
const needGroup = async (ctx) => {
  if (!ctx.jid.endsWith('@g.us')) { await text(ctx, '❌ Solo funciona en grupos.'); return false; }
  return true;
};

const percent = (name) => (ctx) => {
  const who = ctx.args.join(' ') || 'tú';
  return text(ctx, `${name}: *${who}* → *${Math.floor(Math.random() * 101)}%*`);
};

// Sin citar el mensaje original (mostraría al autor) y borrándolo si el bot es admin del grupo
export const anonymous = async (ctx, title, usage) => {
  if (!ctx.args.length) return text(ctx, usage);
  await ctx.sock.sendMessage(ctx.jid, { text: `${title}\n${ctx.args.join(' ')}` });
  await ctx.sock.sendMessage(ctx.jid, { delete: ctx.msg.key }).catch(() => {});
};

export const utilCommands = {
  info: (ctx) => text(ctx, '🤖 *FRED CORE BOT*\nBot de WhatsApp con música, anime, utilidades y diversión.\nEscribe *.menu* para ver los comandos.'),
  owner: (ctx) => text(ctx, `👑 Dueño: Fred\n📱 +${ctx.ownerNum}`),
  report: async (ctx) => {
    if (!ctx.args.length) return text(ctx, 'Uso: *.report mensaje*');
    await ctx.sock.sendMessage(`${ctx.ownerNum}@s.whatsapp.net`, { text: `📩 *REPORTE* de +${ctx.senderNum}\n${ctx.args.join(' ')}` });
    await text(ctx, '📩 Reporte enviado al dueño, gracias.');
  },
  weather: async (ctx) => {
    const city = ctx.args.join(' ');
    if (!city) return text(ctx, 'Uso: *.weather ciudad*');
    const r = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=%l:+%c+%t+(sensación+%f)+💧%h+💨%w&lang=es`, { signal: AbortSignal.timeout(15000) });
    await text(ctx, `🌤️ ${(await r.text()).trim()}`);
  },
  time: (ctx) => {
    const tz = ctx.args[0] || 'UTC';
    try {
      return text(ctx, `🕒 ${tz}: *${new Date().toLocaleString('es-ES', { timeZone: tz })}*`);
    } catch {
      return text(ctx, 'Zona inválida. Ejemplo: *.time America/Mexico_City*');
    }
  },
  worldclock: (ctx) => {
    const zones = ['America/Mexico_City', 'America/Bogota', 'America/Argentina/Buenos_Aires', 'Europe/Madrid', 'Europe/Rome', 'Asia/Tokyo'];
    return text(ctx, `🌍 *RELOJ MUNDIAL*\n${zones.map((z) => `• ${z.split('/').pop()}: ${new Date().toLocaleTimeString('es-ES', { timeZone: z })}`).join('\n')}`);
  },
  ip: async (ctx) => {
    const q = ctx.args[0];
    if (!q) return text(ctx, 'Uso: *.ip 8.8.8.8*');
    const d = await getJSON(`http://ip-api.com/json/${encodeURIComponent(q)}?lang=es`);
    if (d.status !== 'success') return text(ctx, '❌ IP inválida.');
    await text(ctx, `🌐 *${d.query}*\n📍 ${d.city}, ${d.regionName}, ${d.country}\n🏢 ${d.isp}\n🕒 ${d.timezone}`);
  },
  currency: async (ctx) => {
    const [amt, from, , to] = ctx.args;
    const n = Number(amt);
    if (!n || !from) return text(ctx, 'Uso: *.currency 100 usd to mxn*');
    const d = await getJSON(`https://open.er-api.com/v6/latest/${from.toUpperCase()}`);
    const rate = d.rates?.[(to || 'USD').toUpperCase()];
    if (!rate) return text(ctx, '❌ Moneda inválida.');
    await text(ctx, `💱 ${n} ${from.toUpperCase()} = *${(n * rate).toFixed(2)} ${(to || 'USD').toUpperCase()}*`);
  },
  unit: (ctx) => {
    const [v, u] = ctx.args;
    const n = Number(v);
    const map = { km: ['mi', 0.621371], mi: ['km', 1.60934], kg: ['lb', 2.20462], lb: ['kg', 0.453592], c: ['f', null], f: ['c', null], m: ['ft', 3.28084], ft: ['m', 0.3048] };
    const m = map[(u || '').toLowerCase()];
    if (!n || !m) return text(ctx, 'Uso: *.unit 10 km* (km, mi, kg, lb, c, f, m, ft)');
    const out = u.toLowerCase() === 'c' ? n * 9 / 5 + 32 : u.toLowerCase() === 'f' ? (n - 32) * 5 / 9 : n * m[1];
    return text(ctx, `📏 ${n} ${u} = *${out.toFixed(2)} ${m[0]}*`);
  },
  qr: async (ctx) => {
    const t = ctx.args.join(' ');
    if (!t) return text(ctx, 'Uso: *.qr texto*');
    await reply(ctx, { image: { url: `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(t)}` }, caption: '🔳 Tu QR' });
  },
  shorturl: async (ctx) => {
    const u = ctx.args[0];
    if (!/^https?:\/\//.test(u || '')) return text(ctx, 'Uso: *.shorturl https://...*');
    const r = await fetch(`https://is.gd/create.php?format=simple&url=${encodeURIComponent(u)}`, { signal: AbortSignal.timeout(15000) });
    await text(ctx, `🔗 ${(await r.text()).trim()}`);
  },
  unshort: async (ctx) => {
    const u = ctx.args[0];
    if (!/^https?:\/\//.test(u || '')) return text(ctx, 'Uso: *.unshort https://...*');
    const r = await fetch(u, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(15000) });
    await text(ctx, `🔓 ${r.url}`);
  },
  translate: async (ctx) => {
    const [to, ...rest] = ctx.args;
    const t = rest.join(' ');
    if (!to || !t) return text(ctx, 'Uso: *.translate es hello world*');
    const d = await getJSON(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(t)}&langpair=autodetect|${to}`);
    await text(ctx, `🌐 ${d.responseData?.translatedText || 'Error al traducir'}`);
  },
  tts: async (ctx) => {
    const t = ctx.args.join(' ');
    if (!t) return text(ctx, 'Uso: *.tts texto*');
    const src = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(t.slice(0, 200))}&tl=es&client=tw-ob`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!src.ok) return text(ctx, 'No pude generar el audio. Inténtalo otra vez.');
    const mp3 = Buffer.from(await src.arrayBuffer());
    // WhatsApp solo reproduce notas de voz en Opus dentro de OGG; el MP3 directo no se abre.
    const ogg = await ffmpeg(['-i', 'pipe:0', '-vn', '-c:a', 'libopus', '-b:a', '32k', '-ac', '1', '-f', 'ogg', 'pipe:1'], mp3).catch(() => null);
    if (!ogg?.length) return text(ctx, 'No pude preparar el audio. Inténtalo otra vez.');
    await reply(ctx, { audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true });
  },
  password: (ctx) => {
    const len = Math.min(Math.max(Number(ctx.args[0]) || 16, 8), 64);
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
    return text(ctx, `🔑 ${Array.from({ length: len }, () => chars[crypto.randomInt(chars.length)]).join('')}`);
  },
  json: (ctx) => {
    try { return text(ctx, JSON.stringify(JSON.parse(ctx.args.join(' ') || ctx.quotedText), null, 2)); }
    catch { return text(ctx, '❌ JSON inválido.'); }
  },
  say: (ctx) => text(ctx, ctx.args.join(' ') || 'Uso: *.say texto*'),
  repeat: (ctx) => {
    const n = Math.min(Number(ctx.args[0]) || 0, 10);
    const t = ctx.args.slice(1).join(' ');
    return text(ctx, n && t ? Array(n).fill(t).join('\n') : 'Uso: *.repeat 3 texto*');
  },
  // Diversión
  dice: (ctx) => text(ctx, `🎲 Salió *${1 + Math.floor(Math.random() * 6)}*`),
  coin: (ctx) => text(ctx, `🪙 *${pick(['Cara', 'Cruz'])}*`),
  '8ball': (ctx) => text(ctx, ctx.args.length ? `🎱 ${pick(['Sí', 'No', 'Quizás', 'Definitivamente', 'Ni de broma', 'Pregunta luego', 'Todo apunta a que sí', 'No cuentes con ello'])}` : 'Uso: *.8ball pregunta*'),
  rps: (ctx) => {
    const opts = ['piedra', 'papel', 'tijera'];
    const me = (ctx.args[0] || '').toLowerCase();
    if (!opts.includes(me)) return text(ctx, 'Uso: *.rps piedra|papel|tijera*');
    const bot = pick(opts);
    const win = { piedra: 'tijera', papel: 'piedra', tijera: 'papel' };
    return text(ctx, `Tú: ${me}\nBot: ${bot}\n${me === bot ? '🤝 Empate' : win[me] === bot ? '🏆 Ganaste' : '💀 Perdiste'}`);
  },
  trivia: async (ctx) => {
    const d = await getJSON('https://opentdb.com/api.php?amount=1&type=multiple&encode=url3986');
    const q = d.results[0];
    const dec = decodeURIComponent;
    const opts = [...q.incorrect_answers, q.correct_answer].map(dec).sort(() => Math.random() - 0.5);
    await text(ctx, `❓ *${dec(q.question)}*\n${opts.map((o, i) => `${i + 1}. ${o}`).join('\n')}\n\n_Respuesta: ||${dec(q.correct_answer)}||_`);
  },
  ship: (ctx) => text(ctx, `💘 ${ctx.args.join(' ') || 'Ustedes'}: *${Math.floor(Math.random() * 101)}%* de compatibilidad`),
  love: percent('❤️ Amor'),
  gay: percent('🏳️‍🌈 Gay'),
  hot: percent('🔥 Hot'),
  iq: (ctx) => text(ctx, `🧠 IQ de ${ctx.args.join(' ') || 'ti'}: *${60 + Math.floor(Math.random() * 120)}*`),
  simprate: percent('🥺 Simp'),
  roast: (ctx) => text(ctx, `🔥 ${ctx.args.join(' ') || 'Tú'}: ${pick(['tienes WiFi pero no conexión con la realidad.', 'eres la razón por la que existen los manuales.', 'si fueras app, serías la que nunca actualiza.', 'tu batería social está al 1%.'])}`),
  compliment: (ctx) => text(ctx, `💖 ${ctx.args.join(' ') || 'Tú'}: ${pick(['eres increíble.', 'iluminas el chat.', 'tienes un gran estilo.', 'eres un crack.'])}`),
  horoscope: (ctx) => text(ctx, `🔮 ${ctx.args[0] || 'Tu signo'}: ${pick(['Hoy es día de decisiones valientes.', 'El amor llega cuando menos lo esperas.', 'Cuida tu dinero esta semana.', 'Una buena noticia viene en camino.'])}`),
  tarot: (ctx) => text(ctx, `🃏 Tu carta: *${pick(['El Loco', 'La Sacerdotisa', 'El Mago', 'La Muerte', 'Los Enamorados', 'La Estrella', 'La Torre', 'El Sol'])}*`),
  confess: (ctx) => anonymous(ctx, '🤫 *Confesión anónima:*', 'Uso: *.confess texto*'),
  spoiler: (ctx) => text(ctx, ctx.args.join(' ').split('').map((c) => c + '\u200b').join('')),
  zalgo: (ctx) => text(ctx, ctx.args.join(' ').split('').map((c) => c + '\u0336\u0305').join('')),
  emojify: (ctx) => text(ctx, ctx.args.join(' ').toLowerCase().replace(/[a-z]/g, (c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 97))),
  ascii: (ctx) => text(ctx, '```\n' + ctx.args.join(' ').split('').join(' ').toUpperCase() + '\n```'),
  randomuser: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    const meta = await ctx.sock.groupMetadata(ctx.jid);
    const p = pick(meta.participants);
    await ctx.sock.sendMessage(ctx.jid, { text: `🎯 @${p.id.split('@')[0]}`, mentions: [p.id] }, { quoted: ctx.msg });
  },
  // Grupos
  tagall: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    if (!(await canAdmin(ctx))) return text(ctx, '⛔ Solo admins del grupo o el dueño.');
    const meta = await ctx.sock.groupMetadata(ctx.jid);
    const ids = meta.participants.map((p) => p.id);
    await ctx.sock.sendMessage(ctx.jid, { text: `📢 ${ctx.args.join(' ') || 'Atención'}\n\n${ids.map((i) => `@${i.split('@')[0]}`).join(' ')}`, mentions: ids }, { quoted: ctx.msg });
  },
  link: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    const code = await ctx.sock.groupInviteCode(ctx.jid);
    await text(ctx, `🔗 https://chat.whatsapp.com/${code}`);
  },
  revoke: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    if (!(await canAdmin(ctx))) return text(ctx, '⛔ Solo admins del grupo o el dueño.');
    await ctx.sock.groupRevokeInvite(ctx.jid);
    await text(ctx, '♻️ Enlace restablecido.');
  },
  promote: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    if (!(await canAdmin(ctx))) return text(ctx, '⛔ Solo admins del grupo o el dueño.');
    const t = mentionedOrQuoted(ctx);
    if (!t) return text(ctx, 'Menciona o responde a alguien.');
    if (await updateGroupMember(ctx, t, 'promote')) await text(ctx, '⬆️ Ascendido a admin.');
  },
  demote: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    if (!(await canAdmin(ctx))) return text(ctx, '⛔ Solo admins del grupo o el dueño.');
    const t = mentionedOrQuoted(ctx);
    if (!t) return text(ctx, 'Menciona o responde a alguien.');
    if (await updateGroupMember(ctx, t, 'demote')) await text(ctx, '⬇️ Admin removido.');
  },
  listadmins: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    const meta = await ctx.sock.groupMetadata(ctx.jid);
    const admins = meta.participants.filter((p) => p.admin);
    await ctx.sock.sendMessage(ctx.jid, { text: `👮 *ADMINS*\n${admins.map((a) => `• @${a.id.split('@')[0]}`).join('\n')}`, mentions: admins.map((a) => a.id) }, { quoted: ctx.msg });
  },
  setdesc: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    if (!(await canAdmin(ctx))) return text(ctx, '⛔ Solo admins del grupo o el dueño.');
    await ctx.sock.groupUpdateDescription(ctx.jid, ctx.args.join(' '));
    await text(ctx, '✅ Descripción actualizada.');
  },
  setnamegc: async (ctx) => {
    if (!(await needGroup(ctx))) return;
    if (!(await canAdmin(ctx))) return text(ctx, '⛔ Solo admins del grupo o el dueño.');
    await ctx.sock.groupUpdateSubject(ctx.jid, ctx.args.join(' '));
    await text(ctx, '✅ Nombre actualizado.');
  },
  // Economía extra
  transfer: async (ctx) => {
    const t = mentionedOrQuoted(ctx);
    const n = Math.floor(Number(ctx.args.find((a) => /^\d+$/.test(a))));
    if (!t || !n || n < 1) return text(ctx, 'Responde/menciona a alguien: *.transfer 100*');
    const me = (ctx.db.users[ctx.senderNum] ??= { coins: 0, lastDaily: 0 });
    if (me.coins < n) return text(ctx, '❌ Saldo insuficiente.');
    const tn = ctx.normNum(t);
    const other = (ctx.db.users[tn] ??= { coins: 0, lastDaily: 0 });
    me.coins -= n; other.coins += n;
    await ctx.saveDB(ctx.db);
    await text(ctx, `💸 Enviaste *${n}* a +${tn}. Saldo: *${me.coins}*`);
  },
  weekly: async (ctx) => {
    const u = (ctx.db.users[ctx.senderNum] ??= { coins: 0, lastDaily: 0 });
    if (Date.now() - (u.lastWeekly || 0) < 7 * 86400000) return text(ctx, '⏳ Ya reclamaste tu semanal.');
    u.coins += 3000; u.lastWeekly = Date.now();
    await ctx.saveDB(ctx.db);
    await text(ctx, `💰 +3000 monedas. Saldo: *${u.coins}*`);
  },
  slots: async (ctx) => {
    const u = (ctx.db.users[ctx.senderNum] ??= { coins: 0, lastDaily: 0 });
    const bet = Math.floor(Number(ctx.args[0]) || 0);
    if (bet < 1 || bet > u.coins) return text(ctx, 'Uso: *.slots apuesta* (necesitas saldo)');
    const s = Array.from({ length: 3 }, () => pick(['🍒', '🍋', '🔔', '💎', '7️⃣']));
    const before = u.coins;
    const triple = s[0] === s[1] && s[1] === s[2];
    const pair = !triple && (s[0] === s[1] || s[1] === s[2]);
    const win = triple ? bet * 5 : pair ? bet : -bet;
    u.coins += win;
    u.stats ??= { slots: 0, won: 0, lost: 0 };
    u.stats.slots = (u.stats.slots || 0) + 1;
    if (win > 0) u.stats.won = (u.stats.won || 0) + win; else u.stats.lost = (u.stats.lost || 0) - win;
    await ctx.saveDB(ctx.db);
    const result = triple ? '🎉 ¡Premio gordo! (3 iguales, x5)' : pair ? '✨ Dos iguales (x1)' : '💀 Sin premio';
    const sign = win > 0 ? '+' : '';
    await text(ctx, `🎰 *TRAGAMONEDAS*\n╔═══════════╗\n║  ${s.join('  ')}  ║\n╚════════════╝\n\n${result}\n💵 Apuesta: *${bet}*\n${win > 0 ? '🏆' : '💀'} Resultado: *${sign}${win}*\n🏦 Saldo anterior: ${before}\n💰 Saldo actual: *${u.coins}*\n\n📊 Tiradas tuyas: ${u.stats.slots} · Ganado: ${u.stats.won || 0} · Perdido: ${u.stats.lost || 0}\n💡 Tres iguales paga x5, dos iguales devuelve la apuesta. Prueba otra vez con *.slots ${bet}*`);
  },
};
