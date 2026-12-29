// WhatsApp oculta muchos números tras un ID "@lid". Aquí se recuerda a qué número real
// corresponde cada uno, para que saldos, baneos y permisos se guarden siempre por número.
const bare = (j = '') => String(j || '').replace(/@.+$/, '').replace(/:\d+$/, '').replace(/\D/g, '');
const isLid = (j) => /@(hosted\.)?lid$/.test(String(j || ''));
const isPhone = (j) => /@(s\.whatsapp\.net|c\.us)$/.test(String(j || ''));
const known = new Map();

export function learnLid(a, b) {
  if (isLid(a) && isPhone(b)) known.set(bare(a), bare(b));
  else if (isLid(b) && isPhone(a)) known.set(bare(b), bare(a));
}
export function learnParticipants(participants = []) {
  for (const p of participants) { learnLid(p.id, p.phoneNumber); learnLid(p.lid, p.id); }
}
export const normNum = (j = '') => (isLid(j) ? known.get(bare(j)) || bare(j) : bare(j));
// Para permisos no se puede confundir un ID oculto sin resolver con un teléfono.
export const verifiedPhone = (j) => isLid(j) ? known.get(bare(j)) || '' : isPhone(j) ? bare(j) : '';
export const verifiedSenderPhone = (key, user) => {
  if (key.fromMe) return verifiedPhone(user?.id) || verifiedPhone(user?.lid);
  if (key.remoteJid?.endsWith('@g.us')) return verifiedPhone(key.participantAlt) || verifiedPhone(key.participant);
  return verifiedPhone(key.remoteJidAlt) || verifiedPhone(key.remoteJid);
};

/** Averigua los números reales de los IDs ocultos que aún no conocemos. */
export async function resolveLids(sock, jids) {
  for (const j of jids) {
    if (!isLid(j) || known.has(bare(j))) continue;
    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(j)?.catch?.(() => null);
    if (isPhone(pn)) learnLid(j, pn);
  }
}
