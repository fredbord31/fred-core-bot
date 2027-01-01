// #primary: en un grupo con varios bots, solo responde uno.

/** Elige quién responde entre los bots conectados que están en el grupo.
 * El elegido; si no está, el principal del bot; si tampoco, siempre el mismo de los que queden. */
export function groupResponder(chosen, present, mainPhone) {
  if (present.includes(chosen)) return chosen;
  if (present.includes(mainPhone)) return mainPhone;
  return [...present].sort()[0] || null;
}

/** Atiende "#primary @bot" y "#primary off". Todos los bots reciben el mensaje; solo contesta uno. */
export async function handlePrimary({ me, arg, mention, present, mainPhone, group, isAdmin, say, save, prefix }) {
  const off = arg.toLowerCase() === 'off';
  const wanted = off ? '' : mention || arg.replace(/\D/g, '');
  // no depende de lo guardado, para que todos los bots elijan al mismo
  if (groupResponder(wanted, present, mainPhone) !== me) return;
  if (!(await isAdmin())) return say('⛔ Solo admins del grupo o el dueño.');
  if (off) {
    delete group.primaryBot;
    await save();
    return say('✅ Quitado. Todos los bots vuelven a responder en este grupo.');
  }
  if (!wanted) {
    const now = group.primaryBot ? `Ahora responde solo +${group.primaryBot}.` : 'Ahora responden todos.';
    return say(`Uso: *${prefix}primary @bot* (o *${prefix}primary off*).\n${now}`);
  }
  if (!present.includes(wanted)) return say('❌ Ese número no es un bot conectado en este grupo.');
  group.primaryBot = wanted;
  await save();
  return say(`✅ Desde ahora solo +${wanted} responde en este grupo.`);
}
