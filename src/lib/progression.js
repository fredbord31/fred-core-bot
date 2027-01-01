const XP_CURVE_VERSION = 2;

export function xpToNextLevel(level) {
  return 100 + (Math.max(1, Math.floor(level)) - 1) * 50;
}

export function totalXpForLevel(level) {
  const n = Math.max(1, Math.floor(level)) - 1;
  return (n * (200 + 50 * (n - 1))) / 2;
}

export function progressForUser(u) {
  u.activity ??= {};
  let xp = Math.max(0, Math.floor(Number(u.activity.xp) || 0));
  if (u.activity.xpCurveVersion !== XP_CURVE_VERSION) {
    const oldLevel = Math.floor(xp / 100) + 1;
    const oldProgress = xp % 100;
    xp = totalXpForLevel(oldLevel) + Math.round((oldProgress / 100) * xpToNextLevel(oldLevel));
    u.activity.xp = xp;
    u.activity.xpCurveVersion = XP_CURVE_VERSION;
  }
  let level = 1;
  while (xp >= totalXpForLevel(level + 1)) level++;
  const currentXp = xp - totalXpForLevel(level);
  return { xp, level, currentXp, neededXp: xpToNextLevel(level) };
}

export function addExperience(u, amount) {
  const before = progressForUser(u);
  u.activity.xp = before.xp + Math.max(0, Math.floor(Number(amount) || 0));
  return progressForUser(u);
}

export function setLevel(u, level) {
  u.activity ??= {};
  u.activity.xp = totalXpForLevel(level);
  u.activity.xpCurveVersion = XP_CURVE_VERSION;
  return progressForUser(u);
}
