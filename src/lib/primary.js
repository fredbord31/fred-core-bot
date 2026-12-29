// El puesto de bot principal no mueve sesiones ni concede permisos.
export function createPrimaryRole({ initial, savedPhone, findBot, persist }) {
  let current = findBot(savedPhone) || initial;
  let queue = Promise.resolve();
  return {
    current: () => current,
    promote(phone) {
      const run = queue.then(async () => {
        const next = findBot(phone);
        if (!next || next.removing || !next.linked || next.status !== 'online') return 'offline';
        if (next === current) return 'unchanged';
        next.promoting = true;
        try {
          await persist(phone);
          current = next;
          return 'changed';
        } finally {
          next.promoting = false;
        }
      });
      queue = run.catch(() => {});
      return run;
    },
  };
}

export function canChangePrimary(verifiedSender, superOwner) {
  return !!verifiedSender && verifiedSender === superOwner;
}
