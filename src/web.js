// Página para vincular el bot desde el móvil y ver si está conectado.
// La clave viaja en una cabecera (en el enlace va tras "#", que el navegador no envía al servidor).
import http from 'node:http';
import crypto from 'node:crypto';
import { PairingError } from './lib/pairing.js';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

const PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Vincular Fred Core Bot</title><style>
:root{color-scheme:light dark;--bg:#f4f6f5;--card:#fff;--ink:#14201b;--dim:#56645d;--acc:#0b7a4b;--line:#d8dfdb;--bad:#b3261e}
@media(prefers-color-scheme:dark){:root{--bg:#0f1512;--card:#18211c;--ink:#eaf2ed;--dim:#9db0a5;--acc:#35c483;--line:#2b3831;--bad:#ff8a80}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 system-ui,sans-serif}
main{max-width:460px;margin:0 auto;padding:32px 20px}h1{font-size:24px;margin:0 0 4px}p{margin:0 0 16px;color:var(--dim)}
section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;margin:20px 0}
#code{font:700 38px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.04em;text-align:center;margin:4px 0;color:var(--ink);user-select:all}
#left{text-align:center;margin:0}button{width:100%;min-height:52px;border:0;border-radius:12px;background:var(--acc);color:#fff;font:600 17px system-ui;cursor:pointer}
@media(prefers-color-scheme:dark){button{color:#06150d}}button:disabled{opacity:.5;cursor:default}button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
#msg{margin:14px 0 0}#msg.bad{color:var(--bad)}ol{padding-left:22px;margin:0}li{margin:0 0 8px}[hidden]{display:none}
</style></head><body><main><h1>Fred Core Bot</h1><p id="state" role="status">Comprobando…</p>
<section id="pair" hidden><div id="box" hidden><p id="code"></p><p id="left"></p><br></div>
<button id="go">Pedir código</button><p id="msg" role="alert"></p></section>
<section id="how" hidden><ol><li>Pide el código aquí.</li><li>En WhatsApp abre <b>Dispositivos vinculados</b> y toca <b>Vincular un dispositivo</b>.</li>
<li>Elige <b>Vincular con el número de teléfono</b> y escribe el código.</li></ol></section></main><script>
const $=(i)=>document.getElementById(i),key=location.hash.slice(1);let exp=0,busy=false,blocked=0;
const api=async(p,m='GET')=>{const r=await fetch(p,{method:m,headers:{'x-link-key':key}});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||'Error '+r.status),d);return d};
const say=(t,bad)=>{$('msg').textContent=t||'';$('msg').className=bad?'bad':''};
const hour=(t)=>new Date(t).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'});
function show(d){const on=d.status==='online';$('state').textContent=on?'Conectado a WhatsApp como +'+d.number+'.':d.linked?'Vinculado. Conectando con WhatsApp…':'Sin vincular. Número: +'+d.phone;
$('pair').hidden=$('how').hidden=on||d.linked;blocked=d.blockedUntil||0;if(d.code){$('code').textContent=d.code.code;exp=d.code.expiresAt}else exp=0;tick()}
function tick(){const s=Math.ceil((exp-Date.now())/1000);$('box').hidden=s<=0;if(s>0)$('left').textContent='Válido '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
$('go').disabled=busy||s>0||blocked>Date.now();$('go').textContent=busy?'Pidiendo código…':'Pedir código'}
async function poll(){try{show(await api('/api/estado'))}catch(e){$('state').textContent=e.message}}
$('go').onclick=async()=>{busy=true;say('');tick();try{show(await api('/api/codigo','POST'))}catch(e){blocked=e.retryAt||0;say(e.message+(e.retryAt?' Podrás pedirlo a las '+hour(e.retryAt)+'.':''),true)}busy=false;tick()};
setInterval(tick,1000);setInterval(poll,4000);poll();
</script></body></html>`;

export function startWeb({ port, keyHash, getState, requestCode }) {
  const expected = Buffer.from(keyHash, 'hex');
  const authorized = (req) => expected.length === 32 && crypto.timingSafeEqual(sha(req.headers['x-link-key'] || ''), expected);
  const json = (res, code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://bot');
    try {
      if (req.method === 'GET' && pathname === '/health') return json(res, 200, { ok: true, whatsapp: getState().status });
      if (req.method === 'GET' && pathname === '/') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'",
        });
        return res.end(PAGE);
      }
      if (pathname.startsWith('/api/')) {
        if (!authorized(req)) return json(res, 401, { error: 'Abre el enlace completo de vinculación, con su clave.' });
        if (req.method === 'GET' && pathname === '/api/estado') return json(res, 200, getState());
        if (req.method === 'POST' && pathname === '/api/codigo') { await requestCode(); return json(res, 200, getState()); }
      }
      return json(res, 404, { error: 'No existe.' });
    } catch (e) {
      if (!(e instanceof PairingError)) console.error('Error web:', e);
      return json(res, e instanceof PairingError ? 409 : 500, { error: e instanceof PairingError ? e.message : 'Error interno.', retryAt: e.retryAt || null });
    }
  });
  server.listen(port, '0.0.0.0', () => console.log(`🌐 Página de vinculación en el puerto ${port}`));
  return server;
}
