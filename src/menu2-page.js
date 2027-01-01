// Menú de comandos para mostrar directamente en WhatsApp.
import { CATALOG } from './commands/meta.js';

const normalize = (value) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function menu2Text(category = '') {
  const query = normalize(category.trim());
  const selected = query ? CATALOG.filter(([name]) => normalize(name).includes(query)) : CATALOG;
  if (!selected.length) {
    return [
      `❌ No encontré la categoría *${category}*.`,
      '',
      'Categorías disponibles:',
      ...CATALOG.map(([name]) => `• ${name}`),
      '',
      'Escribe *#menu2 categoría* para ver sus comandos.',
    ].join('\n');
  }

  const out = ['📘 *CENTRO DE COMANDOS · FRED CORE BOT*', ''];
  if (!query) out.push('Consulta una categoría con *#menu2 nombre*.', '');
  for (const [name, emoji, commands] of selected) {
    out.push(`${emoji} *${name}*`);
    for (const [command, description] of commands) {
      out.push(`• *#${command}* — ${description.replace(/https?:\/\/\S+/gi, '<enlace>')}`);
    }
    out.push('');
  }
  out.push('Escribe el comando tal cual en este chat para usarlo.');
  return out.join('\n');
}

const CATS = CATALOG.map(([name, emoji, cmds], i) => ({
  id: `cat-${i}`, name, emoji,
  desc: cmds.slice(0, 3).map(([, desc]) => desc.split(':')[0]).join(' · '),
  cmds: cmds.map(([cmd, d]) => [`#${cmd}`, d]),
}));
const ALL = CATS.flatMap((c) => c.cmds.map(([cmd, d]) => ({ cmd, d, cat: c.name })));
const data = JSON.stringify({ CATS, ALL }).replace(/</g, '\\u003c');

export const MENU2_PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta name="description" content="Menú de comandos de Fred Core Bot, con categorías y buscador.">
<title>Menú · Fred Core Bot</title><style>
:root{--bg:#090a0d;--card:#121317;--ink:#f4f5f7;--dim:#999ba4;--acc:#875cff;--acc2:#42c7e8;--line:#292b33}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#191b24,var(--bg) 55%);color:var(--ink);font:16px/1.4 system-ui,sans-serif;min-height:100vh}
main{max-width:760px;margin:0 auto;padding:22px 16px 48px}
header{display:flex;align-items:center;gap:12px;margin-bottom:16px}
.logo{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,var(--acc),var(--acc2));display:grid;place-items:center;font-weight:900;color:#080910}
h1{font-size:22px;margin:0}.sub{color:var(--dim);font-size:14px}
.hero{border:1px solid var(--line);border-radius:20px;padding:22px;margin-bottom:14px;background:linear-gradient(135deg,#20232d,#121318)}
.hero h2{margin:0 0 6px;font-size:28px;letter-spacing:.5px}
input{width:100%;min-height:52px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 18px;font:16px system-ui;margin-bottom:12px}
.tabs{display:flex;gap:8px;overflow-x:auto;padding:2px 0 12px;margin-bottom:8px}
.tabs button{flex:0 0 auto;min-height:42px;padding:0 15px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:600 14px system-ui;cursor:pointer}
.tabs button[aria-pressed="true"]{background:#f4f5f7;color:#15161a;border-color:transparent}
.cat{display:flex;align-items:center;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin-bottom:10px}
.ico{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:#20212a;color:var(--acc2);font-size:21px;flex:0 0 auto}
.cat b{display:block}.cat small{color:var(--dim)}
.cmd{display:flex;justify-content:space-between;gap:10px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:8px;cursor:pointer;min-height:58px;width:100%;color:var(--ink);text-align:left;font:inherit}
.cmd code{color:var(--acc2);font-weight:700;word-break:break-all}.cmd span{color:var(--dim);font-size:13px}
.cmd:active{transform:scale(.99)}
h3{font-size:13px;letter-spacing:1.5px;color:var(--dim);margin:18px 4px 8px;text-transform:uppercase}
.toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--acc2);color:#06101f;padding:10px 16px;border-radius:12px;font-weight:700;opacity:0;transition:opacity .2s}
.toast.on{opacity:1}
.games{display:block;text-align:center;margin:14px 0 20px;min-height:58px;line-height:58px;border-radius:16px;background:linear-gradient(135deg,#20232d,#15171e);border:1px solid var(--line);color:var(--ink);font-weight:800;text-decoration:none}
</style></head><body><main>
<header><div class="logo">FC</div><div><h1>Fred Core Bot <small>v3.0</small></h1><div class="sub">Menú de comandos</div></div></header>
<div class="hero"><h2>FRED CORE BOT</h2><div class="sub">Explora las categorías, busca comandos y toca para copiarlos.</div></div>
<input id="q" type="search" placeholder="Buscar comando o descripción…" aria-label="Buscar comando">
<div class="tabs" id="tabs"></div>
<div id="list"></div>
<a class="games" href="/juegos">🎮 &nbsp; Abrir centro de juegos</a>
</main><div class="toast" id="toast" role="status"></div>
<script>
const D=${data};
let cur='Todos';
const $=(i)=>document.getElementById(i);
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');setTimeout(()=>e.classList.remove('on'),1400)}
function copy(t){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Copiado: '+t)).catch(()=>toast(t))}
function tabs(){const names=['Inicio',...D.CATS.map(c=>c.name)];const active=cur==='Todos'?'Inicio':cur;
$('tabs').innerHTML=names.map(n=>'<button aria-pressed="'+(n===active)+'" data-n="'+(n==='Inicio'?'Todos':n)+'">'+n.replace(/^\\d+ · /,'')+(n==='Inicio'?'':' &nbsp; '+D.CATS.find(c=>c.name===n).cmds.length)+'</button>').join('')}
function render(){const q=$('q').value.trim().toLowerCase();
let html='';
if(!q&&cur==='Todos'){html+='<h3>Categorías</h3>'+D.CATS.map(c=>'<div class="cat"><div class="ico">'+c.emoji+'</div><div><b>'+c.name+'</b><small>'+c.desc+' · '+c.cmds.length+' comandos</small></div></div>').join('')}
const items=D.ALL.filter(x=>(cur==='Todos'||x.cat===cur)&&(!q||(x.cmd+' '+x.d).toLowerCase().includes(q)));
if(!items.length)html+='<p class="sub">No hay comandos con eso. Prueba otra palabra.</p>';
const groups={};items.forEach(x=>(groups[x.cat]=groups[x.cat]||[]).push(x));
for(const k in groups){html+='<h3>'+k+'</h3>'+groups[k].map(x=>'<button class="cmd" data-c="'+x.cmd+'"><code>'+x.cmd+'</code><span>'+x.d+'</span></button>').join('')}
$('list').innerHTML=html;tabs()}
$('tabs').onclick=(e)=>{const b=e.target.closest('button');if(!b)return;cur=b.dataset.n;render()};
$('list').onclick=(e)=>{const b=e.target.closest('.cmd');if(b)copy(b.dataset.c)};
$('q').oninput=render;
render();
</script></body></html>`;
