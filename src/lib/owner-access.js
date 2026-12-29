import { createHash, randomBytes } from 'node:crypto';

const token = () => randomBytes(32).toString('base64url');
const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const readCookie = (req, name) => (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
const SESSION_SECONDS = 3600;

async function redeem(code, verifier) {
  const response = await fetch(process.env.VIBEKIT_SIGN_IN_URL, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${process.env.VIBEKIT_AI_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: verifier, bound_only: true }),
  });
  return response.ok ? (await response.json()).user : null;
}

export function createOwnerAccess({ origin, redeemOwner = redeem }) {
  const sessions = new Map();
  const sameOrigin = (req) => req.headers.origin === origin;
  const signedIn = (req) => (sessions.get(readCookie(req, '__Host-fred-owner')) || 0) > Date.now();

  function begin(res) {
    const verifier = token();
    const url = new URL('https://app.vibekit.bot/auth/app/owner');
    url.searchParams.set('return_to', `${origin}/vk-owner`);
    url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
    res.writeHead(302, { Location: url.toString(), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'Set-Cookie': cookie('__Host-fred-verifier', verifier, 300) });
    res.end();
  }

  async function finish(req, res, json) {
    if (!sameOrigin(req)) return json(res, 403, { error: 'Abre la página de Fred Core Bot en su propia pestaña.' });
    const verifier = readCookie(req, '__Host-fred-verifier');
    if (!/^[\w-]{43}$/.test(verifier || '')) return json(res, 401, { error: 'Vuelve a entrar como propietario.' });
    res.setHeader('Set-Cookie', cookie('__Host-fred-verifier', '', 0));
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) return json(res, 413, { error: 'Solicitud demasiado larga.' });
    }
    let code;
    try { ({ code } = JSON.parse(body)); } catch { return json(res, 400, { error: 'Falta la confirmación de acceso.' }); }
    if (typeof code !== 'string' || !code || code.length > 2048) return json(res, 400, { error: 'Falta la confirmación de acceso.' });
    let user;
    try { user = await redeemOwner(code, verifier); } catch { return json(res, 503, { error: 'No se pudo confirmar el acceso. Vuelve a intentarlo.' }); }
    if (user?.owner !== true) return json(res, 403, { error: 'Solo el propietario puede acceder. Vuelve a entrar con tu cuenta propietaria.' });
    const now = Date.now();
    for (const [id, expires] of sessions) if (expires <= now) sessions.delete(id);
    if (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
    const id = token();
    sessions.set(id, now + SESSION_SECONDS * 1000);
    res.setHeader('Set-Cookie', [cookie('__Host-fred-verifier', '', 0), cookie('__Host-fred-owner', id, SESSION_SECONDS)]);
    return json(res, 200, { ok: true });
  }
  return { begin, finish, sameOrigin, signedIn };
}
