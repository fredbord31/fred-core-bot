// 🔑 Bucle del código de vinculación de WhatsApp.
// Pide un código en cuanto el socket está listo y uno NUEVO cada `intervalMs`
// (60 s) hasta que el número quede vinculado o la conexión se cierre.
// Cada código nuevo ANULA el anterior: vale siempre el ÚLTIMO que aparezca.

let blockedUntil = 0; // compartido entre reconexiones: WhatsApp nos frenó (rate-overlimit)

export function resetPairingBlock() { blockedUntil = 0; }

export function startPairingLoop({
  requestCode,            // (phone) => Promise<string>
  isLinked,               // () => boolean
  phone,
  intervalMs = 60000,
  limitedWaitMs = 10 * 60000,
  log = console.log,
  warn = console.error,
  now = Date.now,
}) {
  let stopped = false;
  let busy = false;
  let timer = null;
  let count = 0;

  const stop = () => {
    stopped = true;
    if (timer) clearInterval(timer);
    timer = null;
  };

  const tick = async () => {
    if (stopped || busy) return;
    if (isLinked()) { stop(); return; }
    if (now() < blockedUntil) return; // esperar sin insistir: insistir alarga el bloqueo
    busy = true;
    try {
      const code = await requestCode(phone);
      if (stopped) return;
      count += 1;
      const pretty = String(code).match(/.{1,4}/g).join('-');
      const secs = Math.round(intervalMs / 1000);
      log(`\n🔑 CODIGO DE VINCULACION #${count}: ${pretty}   (${new Date(now()).toISOString()})`);
      log(`🔑 Numero: +${phone} | Escribelo YA en WhatsApp > Dispositivos vinculados > Vincular con el numero de telefono`);
      log(`🔑 Vale ${secs} segundos. Despues sale otro nuevo: usa siempre el ULTIMO.\n`);
    } catch (e) {
      if (stopped) return;
      const msg = String(e?.message || e);
      if (/rate-overlimit|429/i.test(msg)) {
        blockedUntil = now() + limitedWaitMs;
        warn(`⚠️ WhatsApp limito los codigos (${msg}). No pido mas hasta las ${new Date(blockedUntil).toISOString()}`);
      } else {
        warn(`⚠️ WhatsApp no dio codigo (${msg}). Reintento en ${Math.round(intervalMs / 1000)}s`);
      }
    } finally {
      busy = false;
    }
  };

  tick(); // al instante
  timer = setInterval(tick, intervalMs);
  return { stop, get stopped() { return stopped; } };
}
