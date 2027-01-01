// Página para vincular el bot desde el móvil y ver si está conectado.
// La clave viaja en una cabecera (en el enlace va tras "#", que el navegador no envía al servidor).
import http from 'node:http';
import { PairingError } from './lib/pairing.js';
import { createOwnerAccess } from './lib/owner-access.js';
import { GAMES_PAGE } from './games-page.js';
import { MENU2_PAGE } from './menu2-page.js';

const PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta name="description" content="Vincula Fred Core Bot con WhatsApp desde el acceso de propietario.">
<title>Vincular Fred Core Bot</title><style>
:root{color-scheme:light dark;--bg:#f4f6f5;--card:#fff;--ink:#14201b;--dim:#56645d;--acc:#0b7a4b;--line:#d8dfdb;--bad:#b3261e}
@media(prefers-color-scheme:dark){:root{--bg:#0f1512;--card:#18211c;--ink:#eaf2ed;--dim:#9db0a5;--acc:#35c483;--line:#2b3831;--bad:#ff8a80}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 system-ui,sans-serif}
main{max-width:460px;margin:0 auto;padding:32px 20px}h1{font-size:24px;margin:0 0 4px}p{margin:0 0 16px;color:var(--dim)}
section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;margin:20px 0}
#code{font:700 38px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.04em;text-align:center;margin:4px 0;color:var(--ink);user-select:all}
#left{text-align:center;margin:0}button,#owner-link{width:100%;min-height:52px;border:0;border-radius:12px;background:var(--acc);color:#fff;font:600 17px system-ui;cursor:pointer}
input{width:100%;min-height:50px;margin:0 0 12px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);font:17px system-ui}
#owner-link{display:flex;align-items:center;justify-content:center;text-decoration:none;text-align:center;padding:8px}
@media(prefers-color-scheme:dark){button,#owner-link{color:#06150d}}button:disabled{opacity:.5;cursor:default}button:focus-visible,#owner-link:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
#msg{margin:14px 0 0}#msg.bad{color:var(--bad)}ol{padding-left:22px;margin:0}li{margin:0 0 8px}[hidden]{display:none}
</style></head><body><main><h1>Fred Core Bot</h1><p id="state" role="status">Comprobando acceso…</p>
<section id="access"><p>Entra con tu cuenta de propietario para pedir el código temporal de vinculación.</p><a id="owner-link" href="/owner/acceso" target="_top">Entrar como propietario</a></section>
<section id="pair" hidden><p>El número que vincules aquí pasará a ser el bot principal al conectarse. El principal actual quedará como subbot.</p>
<label for="phone">Número de WhatsApp con código de país</label><input id="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+393927483420">
<button id="go">Pedir código y hacer principal</button><p id="msg" role="alert"></p><div id="box" hidden><p id="code"></p><p id="left"></p><br></div></section>
<section id="how" hidden><ol><li>Pide el código temporal solo cuando la persona titular esté lista.</li><li>En ese teléfono, abre <b>Dispositivos vinculados</b> y toca <b>Vincular un dispositivo</b>.</li>
<li>Elige <b>Vincular con el número de teléfono</b> y escribe el código antes de que caduque.</li></ol></section></main><script>
const $=(i)=>document.getElementById(i);let exp=0,busy=false,blocked=0,codePhone='',blockedPhone='';
const api=async(p,m='GET',body)=>{const r=await fetch(p,{method:m,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||'Error '+r.status),d,{status:r.status});return d};
function showError(e){$('state').textContent=e.message;if(e.status===401||e.status===403){$('access').hidden=false;$('pair').hidden=$('how').hidden=true;exp=0;$('code').textContent='';tick()}}
const say=(t,bad)=>{$('msg').textContent=t||'';$('msg').className=bad?'bad':''};
const hour=(t)=>new Date(t).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'});
function show(d){$('access').hidden=true;$('pair').hidden=$('how').hidden=false;
if(d.pendingPrimary)$('state').textContent='Esperando que +'+d.phone+' se conecte. Después será el bot principal; el actual (+'+d.primaryPhone+') quedará como subbot.';
else if(d.status==='online')$('state').textContent='Bot principal conectado como +'+d.phone+'.';
else $('state').textContent='Bot principal: +'+d.primaryPhone+'. Número seleccionado: +'+d.phone+' ('+(d.linked?'conectando':'sin vincular')+').';
blocked=d.blockedUntil||0;blockedPhone=blocked?d.phone:'';if(d.code){$('code').textContent=d.code.code;exp=d.code.expiresAt;codePhone=d.phone}else{exp=0;codePhone=''}tick()}
function tick(){const phone=$('phone').value.replace(/\D/g,'');const s=phone===codePhone?Math.ceil((exp-Date.now())/1000):0;const cooling=phone===blockedPhone&&blocked>Date.now();
$('box').hidden=s<=0;if(s>0)$('left').textContent='Válido '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
$('go').disabled=busy||s>0||cooling;$('go').textContent=busy?'Pidiendo código…':'Pedir código y hacer principal'}
async function poll(){try{show(await api('/api/estado'))}catch(e){showError(e)}}
$('go').onclick=async()=>{busy=true;say('');tick();try{show(await api('/api/codigo','POST',{phone:$('phone').value}))}catch(e){if(e.status===401||e.status===403)showError(e);blocked=e.retryAt||0;blockedPhone=blocked?$('phone').value.replace(/\D/g,''):'';say(e.message+(e.retryAt?' Podrás pedirlo a las '+hour(e.retryAt)+'.':''),true)}busy=false;tick()};
setInterval(tick,1000);setInterval(poll,4000);poll();
</script></body></html>`;

const OWNER_RETURN = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirmar acceso a Fred Core Bot</title>
<main><p id="result" role="status">Confirmando acceso…</p><a id="back" href="/" hidden>Volver a Fred Core Bot</a></main><script>
(async()=>{const code=new URLSearchParams(location.hash.slice(1)).get('vk_sign_in');history.replaceState(null,'','/vk-owner');
try{if(!code)throw new Error('No se confirmó el acceso de propietario.');const r=await fetch('/api/owner/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});
if(!r.ok){const d=await r.json();throw new Error(d.error||'No se pudo confirmar el acceso.')}location.replace('/')}
catch(e){document.getElementById('result').textContent=e.message;document.getElementById('back').hidden=false}})();
</script></html>`;

export function startWeb({ port, getState, requestCode, ownerOrigin = new URL(process.env.VIBEKIT_APP_URL || 'https://fred-core-bot.vibekit.page').origin, redeemOwner }) {
  const owner = createOwnerAccess({ origin: ownerOrigin, redeemOwner });
  const json = (res, code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://bot');
    try {
      if (req.method === 'GET' && pathname === '/health') return json(res, 200, { ok: true, whatsapp: getState().status });
      if (req.method === 'GET' && pathname === '/owner/acceso') return owner.begin(res);
      if (req.method === 'GET' && pathname === '/menu2') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'" });
        return res.end(MENU2_PAGE);
      }
      if (req.method === 'GET' && pathname === '/juegos') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'" });
        return res.end(GAMES_PAGE);
      }
      if (req.method === 'POST' && pathname === '/api/owner/session') return await owner.finish(req, res, json);
      if (req.method === 'GET' && (pathname === '/' || pathname === '/vk-owner')) {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'",
        });
        return res.end(pathname === '/' ? PAGE : OWNER_RETURN);
      }
      if (pathname.startsWith('/api/')) {
        if (!owner.signedIn(req)) return json(res, 401, { error: 'Entra como propietario para ver y pedir el código.' });
        if (req.method === 'GET' && pathname === '/api/estado') return json(res, 200, getState());
        if (req.method === 'POST' && pathname === '/api/codigo') {
          if (!owner.sameOrigin(req)) return json(res, 403, { error: 'Abre Fred Core Bot en su propia pestaña para pedir el código.' });
          let body = '';
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 1024) return json(res, 413, { error: 'Solicitud demasiado larga.' });
          }
          let phone;
          try { ({ phone } = JSON.parse(body)); } catch { return json(res, 400, { error: 'Indica un número de teléfono válido.' }); }
          if (typeof phone !== 'string' || !/^\+?[\d\s()-]+$/.test(phone) || !/^[1-9]\d{7,14}$/.test(phone.replace(/\D/g, ''))) {
            return json(res, 400, { error: 'Indica un número válido con código de país.' });
          }
          await requestCode(phone.replace(/\D/g, '')); return json(res, 200, getState(phone.replace(/\D/g, '')));
        }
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
