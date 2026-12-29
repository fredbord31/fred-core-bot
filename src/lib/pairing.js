// 🔑 Código de vinculación BAJO DEMANDA.
// Cada código nuevo anula el anterior y WhatsApp bloquea el número (rate-overlimit) si se piden
// muchos. Por eso solo se pide uno cuando el dueño lo solicita, y se reutiliza mientras siga vigente.

export const CODE_TTL_MS = 160_000;
const LIMITED_WAIT_MS = 10 * 60_000;

export class PairingError extends Error {
  constructor(message, retryAt = null) { super(message); this.name = 'PairingError'; this.retryAt = retryAt; }
}

export function createPairing({ now = Date.now, ttlMs = CODE_TTL_MS, limitedWaitMs = LIMITED_WAIT_MS } = {}) {
  let current = null; // { code, expiresAt }
  let blockedUntil = 0;
  let inFlight = null;

  const valid = () => (current && now() < current.expiresAt ? current : null);

  return {
    current: valid,
    get blockedUntil() { return now() < blockedUntil ? blockedUntil : null; },
    clear() { current = null; },
    /** @param {() => Promise<string>} fetchCode pide el código a WhatsApp */
    request(fetchCode) {
      if (valid()) return Promise.resolve(current);
      if (inFlight) return inFlight;
      if (now() < blockedUntil) {
        return Promise.reject(new PairingError('WhatsApp ha limitado los códigos para este número. Espera antes de pedir otro.', blockedUntil));
      }
      inFlight = (async () => {
        try {
          const raw = String(await fetchCode());
          current = { code: raw.match(/.{1,4}/g).join('-'), expiresAt: now() + ttlMs };
          return current;
        } catch (e) {
          const msg = String(e?.message || e);
          if (/rate-overlimit|429/i.test(msg)) {
            blockedUntil = now() + limitedWaitMs;
            throw new PairingError('WhatsApp ha limitado los códigos para este número. Espera antes de pedir otro.', blockedUntil);
          }
          throw e instanceof PairingError ? e : new PairingError(`WhatsApp no dio el código: ${msg}`);
        } finally {
          inFlight = null;
        }
      })();
      return inFlight;
    },
  };
}
