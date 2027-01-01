import { cooldown, fmtMs, rand, text, user } from '../lib/h.js';
import { addExperience, progressForUser } from '../lib/progression.js';

const WAIT = 30 * 60_000;
const ENEMIES = [
  ['🐺 Lobo sombrío', 70, 10, 25],
  ['🧟 Guardián caído', 90, 12, 30],
  ['🐉 Cría de dragón', 110, 14, 35],
  ['👹 Gólem antiguo', 130, 16, 40],
];
const BOSSES = [
  ['🐲 Dragón de ceniza', 180, 18, 45],
  ['👑 Rey espectral', 210, 20, 50],
  ['🦂 Reina del abismo', 240, 22, 55],
];
const eligible = async (ctx, u) => {
  const { level } = progressForUser(u);
  if (level >= 7) return true;
  await text(ctx, `🔒 Necesitas nivel 7 para entrar. Te falta subir ${7 - level} nivel(es).`);
  return false;
};
const encounter = (list, level) => {
  const [name, hp, attack, reward] = list[rand(0, list.length - 1)];
  return { name, hp: hp + level * 8, attack: attack + Math.floor(level / 2), reward };
};
const save = (ctx) => ctx.saveDB(ctx.db);

async function start(ctx, type) {
  const u = user(ctx);
  if (!await eligible(ctx, u)) return;
  if (u.rpgFight?.jid === ctx.jid) return text(ctx, 'Ya tienes un combate activo. Usa *#atacar*, *#curar* o *#huir*.');
  const left = cooldown(u, `rpg-${type}`, WAIT);
  if (left) return text(ctx, `⏳ Espera *${fmtMs(left)}* para volver a entrar.`);
  const { level } = progressForUser(u);
  const fight = type === 'boss'
    ? { type, room: 1, totalRooms: 1, playerHp: 120 + level * 5, enemy: encounter(BOSSES, level), jid: ctx.jid }
    : { type, room: 1, totalRooms: 3, playerHp: 120 + level * 5, enemy: encounter(ENEMIES, level), jid: ctx.jid };
  u.rpgFight = fight;
  await save(ctx);
  return text(ctx, `${type === 'boss' ? '⚔️ *JEFE FINAL*' : '🕳️ *MAZMORRA · SALA 1/3*'}\n${fight.enemy.name} · ❤️ ${fight.enemy.hp} PV\nTú: ❤️ ${fight.playerHp} PV\nUsa *#atacar* para combatir o *#curar* para recuperar vida.`);
}

async function attack(ctx) {
  const u = user(ctx);
  const fight = u.rpgFight;
  if (!fight || fight.jid !== ctx.jid) return text(ctx, 'No tienes un combate activo. Usa *#boss* o *#mazmorra* desde nivel 7.');
  const { level } = progressForUser(u);
  const damage = rand(15, 28) + level * 2;
  fight.enemy.hp = Math.max(0, fight.enemy.hp - damage);
  if (!fight.enemy.hp) {
    if (fight.room < fight.totalRooms) {
      fight.room++;
      fight.playerHp = Math.min(120 + level * 5, fight.playerHp + 20);
      fight.enemy = encounter(ENEMIES, level);
      await save(ctx);
      return text(ctx, `⚔️ Infligiste ${damage} de daño y venciste al enemigo.\n🕳️ Sala ${fight.room}/${fight.totalRooms}: ${fight.enemy.name} · ❤️ ${fight.enemy.hp} PV\nTú recuperas 20 PV: ❤️ ${fight.playerHp}. Usa *#atacar*.`);
    }
    delete u.rpgFight;
    const coins = fight.enemy.reward * level;
    const xpGain = fight.type === 'boss' ? 350 : 250;
    u.coins += coins;
    const progress = addExperience(u, xpGain);
    await save(ctx);
    return text(ctx, `🏆 ¡Victoria! Derrotaste a ${fight.enemy.name}.\n💰 +${coins} monedas · ⭐ +${xpGain} XP · Nivel ${progress.level}`);
  }
  const received = rand(5, fight.enemy.attack);
  fight.playerHp = Math.max(0, fight.playerHp - received);
  if (!fight.playerHp) {
    delete u.rpgFight;
    await save(ctx);
    return text(ctx, `💀 ${fight.enemy.name} te derrotó. El combate terminó; vuelve a intentarlo después.`);
  }
  await save(ctx);
  return text(ctx, `⚔️ Infligiste ${damage} de daño.\n${fight.enemy.name}: ❤️ ${fight.enemy.hp} PV · te golpeó por ${received}.\nTú: ❤️ ${fight.playerHp} PV. Sigue con *#atacar*.`);
}

async function heal(ctx) {
  const u = user(ctx);
  const fight = u.rpgFight;
  if (!fight || fight.jid !== ctx.jid) return text(ctx, 'No tienes un combate activo.');
  if (fight.healed) return text(ctx, 'Ya usaste tu curación en este combate.');
  if (u.coins < 100) return text(ctx, 'Necesitas 100 monedas para comprar una poción.');
  u.coins -= 100;
  fight.playerHp = Math.min(120 + progressForUser(u).level * 5, fight.playerHp + 40);
  fight.healed = true;
  await save(ctx);
  return text(ctx, `🧪 Recuperaste vida: ❤️ ${fight.playerHp} PV. Saldo: ${u.coins}.`);
}

async function flee(ctx) {
  const u = user(ctx);
  if (!u.rpgFight || u.rpgFight.jid !== ctx.jid) return text(ctx, 'No tienes un combate activo.');
  delete u.rpgFight;
  await save(ctx);
  return text(ctx, '🏳️ Escapaste del combate sin recompensa.');
}

export const rpgCommands = {
  boss: (ctx) => start(ctx, 'boss'),
  mazmorra: (ctx) => start(ctx, 'mazmorra'),
  atacar: attack,
  curar: heal,
  huir: flee,
};
