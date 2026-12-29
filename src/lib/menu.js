// Cada diseño tiene su propio encabezado. El banner animado es opcional.
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// 🌲 Árbol de Navidad decorado (entra en el encabezado de todos los diseños)
const ARBOL = [
  '        ⭐',
  '       🎄',
  '      🔴🎄🔴',
  '     🎄🟢🎄🟡',
  '    🔴🎄🔵🎄🔴',
  '   🎄🟢🎄🔴🎄🟢',
  '      🟫',
];

export const MENU_FRAMES = {
  navidad: {
    top: '🎅🏻━━━━━━━━━━━━━━━━🎅🏻', mid: '🎄', bot: '🎄━━━━━━━━━━━━━━━━🎄',
    catL: '🎄 *_', catR: '_* 🎄', item: '   ✨', foot: '🎄━━━━━━━━━━━━━━━━🎄',
    title: '🎄 *FELIZ NAVIDAD* 🎄', art: ARBOL,
  },
  santa: {
    top: '🦌🛷━━━━━━━━━━━━━━🛷🦌', mid: '🎅🏻', bot: '🎅🏻━━━━━━━━━━━━━━━━🎅🏻',
    catL: '🦌', catR: '🛷', item: '  🎁', foot: '🦌━━━━━━━━━━━━━━━━🦌',
    title: '🎅🏻 *EL TALLER DE SANTA* 🎅🏻', art: ['      🎅🏻', '   🎁 🎁 🎁'],
  },
  nieve: {
    top: '❄️━━━━━━━━━━━━━━━━❄️', mid: '☃️', bot: '❄️━━━━━━━━━━━━━━━━❄️',
    catL: '❄️ *_', catR: '_* ❄️', item: '   ❄️', foot: '❄️❄️❄️❄️❄️❄️❄️❄️❄️',
    title: '❄️ *MODO NIEVE* ❄️', art: ['   ❄️      ❄️', '       ☃️', '❄️              ❄️'],
  },
  renos: {
    top: '🦌━━━━━━━━━━━━━━━━🦌', mid: '🔔', bot: '🦌━━━━━━━━━━━━━━━━🦌',
    catL: '🔔', catR: '🔔', item: '  🦌', foot: '🔔━━━━━━━━━━━━━━━━🔔',
    title: '🦌 *RUTA DE LOS RENOS* 🦌', art: ['🛷 ── 🦌 ── 🦌'],
  },
  luces: {
    top: '✨━━━━━━━━━━━━━━━━✨', mid: '💡', bot: '✨━━━━━━━━━━━━━━━━✨',
    catL: '🌟', catR: '🌟', item: '  ✨', foot: '✨━━━━━━━━━━━━━━━━✨',
    title: '🌟 *FESTIVAL DE LUCES* 🌟', art: ['🔴 ─ 🟡 ─ 🟢 ─ 🔵', '   ✦      ✦      ✦'],
  },
  muerdago: {
    top: '♥━━━━━━━━━━━━━━━♥', mid: '🎄', bot: '♥━━━━━━━━━━━━━━━♥',
    catL: '♡', catR: '♡', item: '  →', foot: '♥━━━━━━━━━━━━━━━♥',
    title: '💖 *BAJO EL MUÉRDAGO* 💖', art: ['      🌿🎀🌿', '        ♥'],
  },
};

export function nextMenuStyle(previous) {
  const styles = Object.keys(MENU_FRAMES);
  return styles[(styles.indexOf(previous) + 1) % styles.length];
}

// 🎄 Frases bonitas de Navidad (rotan en cada menú)
const FRASES = [
  '🎄 La Navidad es el calor del hogar, el amor que une a la familia y la sonrisa de los que más quieres.',
  '✨ Que esta Navidad te regale momentos bonitos, días de paz y recuerdos que se queden para siempre.',
  '🎅🏻 La magia de la Navidad está en compartir, en dar sin esperar nada y en abrazar con el corazón.',
  '❄️ Feliz Navidad: que tu casa se llene de luces, risas, villancicos y mucho amor.',
  '🎁 El mejor regalo de Navidad no viene en una caja: viene en estar juntos.',
  '🌟 Navidad es tiempo de perdonar, de soñar despierto y de creer otra vez en la magia.',
  '🦌 Que los renos te traigan salud, alegría y todo lo bueno que mereces. ¡Feliz Navidad!',
  '☃️ Blanco de nieve, verde de esperanza y rojo de amor: así de bonita es la Navidad.',
  '🔔 Que cada luz del árbol ilumine tu camino y cada deseo se haga realidad.',
  '🎄 Brinda por la familia, por los amigos y por una Navidad llena de bendiciones.',
  '⭐ En Navidad, el corazón se hace más grande: comparte tu luz con quien la necesita.',
  '🍪 Que no falte el chocolate caliente, las risas con los tuyos y un abrazo sincero. ¡Feliz Navidad!',
];

const fmtUptime = (ms) => {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
};

/**
 * @param {object} o
 * @param {string} o.p          prefijo usado
 * @param {Array}  o.catalog    [[nombre, emoji, [[cmd, uso], ...]], ...]
 * @param {(c:string)=>boolean} o.isListed  comando existe en el registro
 * @param {string} o.userName   nombre de quien pide el menú
 * @param {number} o.startTime
 * @param {boolean} o.isOwner
 */
export function buildMenu({ p, catalog, isListed, userName = '', startTime = Date.now(), isOwner = false, styleName = null }) {
  const names = Object.keys(MENU_FRAMES);
  const key = Object.hasOwn(MENU_FRAMES, styleName) ? styleName : pick(names);
  const f = MENU_FRAMES[key];
  const cats = catalog
    .map(([name, emoji, cmds]) => ({ name, emoji, cmds: cmds.filter(([c]) => isListed(c)) }))
    .filter((c) => c.cmds.length);
  const total = cats.reduce((n, c) => n + c.cmds.length, 0);

  const out = [];
  const heading = [f.top, f.title, '*FRED CORE BOT*', ...f.art, f.bot].join('\n');
  out.push(f.top, f.title, '*FRED CORE BOT*', ...f.art);
  out.push(`${f.mid} ${pick(FRASES)}`);
  out.push(`${f.mid} Hola${userName ? ` *${userName}*` : ''} 👋 · ${total} comandos · ⏱️ ${fmtUptime(Date.now() - startTime)}${isOwner ? ' · 👑 *OWNER*' : ''}`);
  out.push(`${f.mid} 🎄 ¡Feliz Navidad! Que tengas unas fiestas preciosas 🎅🏻`);
  out.push(f.bot);
  out.push('');

  for (const { name, emoji, cmds } of cats) {
    out.push(`${f.catL} ${emoji} *${name}* ${f.catR}`);
    for (const [cmd, uso] of cmds) {
      out.push(`${f.item} *${p}${cmd}* — ${uso}`);
    }
    out.push('');
  }

  out.push(`💡 *${p}help comando* → explicación detallada de ese comando`);
  out.push(`📂 *${p}menu <categoría>* → solo esa categoría (ej: ${p}menu música)`);
  out.push(`🎲 Cada vez que pides el menú sale un diseño navideño distinto`);
  out.push(`🎅🏻 *FELIZ NAVIDAD* 🎄 Que la pases bonito junto a los tuyos`);
  out.push(f.foot);
  out.push('⚡ *Atajos:* ' + [ ['claim','*claim*'], ['rw','*rw*'], ['p','*play*'], ['m','*menu*'] ].map(([s]) => `${p}${s}`).join(' · ') + ' (claim y rw también sin prefijo)');
  return { text: out.join('\n'), heading, style: key, styles: names };
}

export function buildCategory({ p, name, emoji, cmds, isListed }) {
  const list = cmds.filter(([c]) => isListed(c));
  return `🎄✨❄️ *FELIZ NAVIDAD* ✨❄️🎄\n${emoji} *${name}*\n\n${list.map(([c, uso]) => `▸ *${p}${c}* — ${uso}`).join('\n')}\n\n🎅🏻 ${pick(FRASES)}\n\n💡 *${p}help comando* para ver el ejemplo de uso.`;
}
