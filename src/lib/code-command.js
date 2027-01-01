// #code: cualquiera puede convertir SU número en subbot. Solo el dueño puede pedirlo para otro,
// para que nadie le pida a otra persona que escriba un código y le tome la cuenta.
export const MAX_SUBBOTS = 20;

export async function handleCode({ sender, typed, isOwner, inGroup, say, sayPrivate, prefix, findBot, getSubbot, activeSubbots, requestCode }) {
  if (!sender) return say('❌ No pude leer tu número. Escríbeme por privado y vuelve a probar.');
  if (typed === '') return say(`Uso: *${prefix}code* (para tu número)`);
  const phone = typed || sender;
  if (phone !== sender && !isOwner) return say(`⛔ Solo puedes pedir el código para tu propio número: escribe *${prefix}code* desde el teléfono que quieres vincular.`);
  const existing = findBot(phone);
  if (existing?.removing) return say('Espera a que termine de borrarse la sesión antes de vincularla de nuevo.');
  if (existing?.linked) return say(`✅ +${phone} ya está vinculado.`);
  if (!isOwner && !existing?.sock && activeSubbots() >= MAX_SUBBOTS) return say('❌ No quedan plazas de subbot ahora mismo. Avisa al dueño.');
  try {
    const { code } = await requestCode(existing || getSubbot(phone));
    await sayPrivate(`🔑 Código para +${phone}: *${code}*\n\nEn ese teléfono: WhatsApp > Dispositivos vinculados > Vincular un dispositivo > Vincular con el número de teléfono.\nVale unos 2 minutos y medio. No lo compartas con nadie.`);
    if (inGroup) await say('📩 Te envié el código por privado.');
  } catch (e) { await say(`❌ ${e.message}`); }
}
