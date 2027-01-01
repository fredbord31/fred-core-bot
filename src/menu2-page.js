// Menú web épico (ruta /menu2). Lista los comandos de WhatsApp por categoría, con buscador.
const CATS = [
  { id: 'gen', name: '01 · General', desc: 'Menú, estado y utilidades', cmds: [
    ['#menu', 'Muestra el menú de comandos'], ['#menu2', 'Abre este menú en la web'], ['#juegos', 'Lista de juegos']] },
  { id: 'jue', name: '02 · Juegos', desc: 'Ajedrez, memoria y más', cmds: [
    ['#ajedrez', 'Elige nivel y juega al ajedrez'], ['#jugar e2e4', 'Haz una jugada en la partida'], ['#rendirse', 'Abandona la partida actual']] },
  { id: 'eco', name: '03 · Economía', desc: 'Apuestas y dinero', cmds: [
    ['#cf 300 cara', 'Apuesta cara o cruz (máximo 300)']] },
  { id: 'mus', name: '04 · Música', desc: 'Busca y descarga audio', cmds: [
    ['#play nombre de la canción', 'Envía la canción con su portada']] },
  { id: 'gru', name: '05 · Grupo', desc: 'Control del grupo', cmds: [
    ['#close', 'Cierra el grupo (solo admins escriben)'], ['#open', 'Abre el grupo a todos'],
    ['#mute @persona', 'Silencia a una persona y borra sus mensajes'], ['#unmute @persona', 'Quita el silencio a una persona']] },
];
const ALL = CATS.flatMap((c) => c.cmds.map(([cmd, d]) => ({ cmd, d, cat: c.name })));

// Texto del menú completo para WhatsApp (un solo mensaje)
export function menu2Text() {
  const out = ['🎮 *MENÚ COMPLETO*', ''];
  for (const c of CATS) {
    out.push(`*${c.name.slice(5).toUpperCase()}*`);
    for (const [cmd, d] of c.cmds) out.push(`• *${cmd}* — ${d}`);
    out.push('');
  }
  out.push('Escribe el comando tal cual para usarlo.');
  return out.join('\n');
}
const data = JSON.stringify({ CATS, ALL }).replace(/</g, '\\u003c');

export const MENU2_PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta name="description" content="Menú de comandos de Fred Core Bot, con categorías y buscador.">
<title>Menú · Fred Core Bot</title><style>
:root{--bg:#07090f;--card:#11162a;--ink:#f3f6ff;--dim:#8f9bc0;--acc:#7c5cff;--acc2:#24d3ee;--line:#26305a}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#1a2150,var(--bg) 55%);color:var(--ink);font:16px/1.4 system-ui,sans-serif;min-height:100vh}
main{max-width:480px;margin:0 auto;padding:20px 14px 40px}
header{display:flex;align-items:center;gap:12px;margin-bottom:16px}
.logo{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,var(--acc),var(--acc2));display:grid;place-items:center;font-weight:800;color:#06101f}
h1{font-size:22px;margin:0}.sub{color:var(--dim);font-size:14px}
.hero{border:1px solid var(--line);border-radius:20px;padding:20px;margin-bottom:14px;background:linear-gradient(135deg,#1b2456,#0e1330)}
.hero h2{margin:0 0 6px;font-size:26px;letter-spacing:.5px;background:linear-gradient(90deg,var(--acc2),var(--acc));-webkit-background-clip:text;background-clip:text;color:transparent}
input{width:100%;min-height:48px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 14px;font:16px system-ui;margin-bottom:12px}
.tabs{display:flex;gap:8px;overflow-x:auto;padding-bottom:10px;margin-bottom:8px}
.tabs button{flex:0 0 auto;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:600 14px system-ui;cursor:pointer}
.tabs button[aria-pressed="true"]{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#06101f;border-color:transparent}
.cat{display:flex;align-items:center;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px;margin-bottom:10px}
.ico{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:#1a2450;color:var(--acc2);font-weight:800;flex:0 0 auto}
.cat b{display:block}.cat small{color:var(--dim)}
.cmd{display:flex;justify-content:space-between;gap:10px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:8px;cursor:pointer;min-height:56px;width:100%;color:var(--ink);text-align:left;font:inherit}
.cmd code{color:var(--acc2);font-weight:700;word-break:break-all}.cmd span{color:var(--dim);font-size:13px}
.cmd:active{transform:scale(.99)}
h3{font-size:13px;letter-spacing:1.5px;color:var(--dim);margin:18px 4px 8px;text-transform:uppercase}
.toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--acc2);color:#06101f;padding:10px 16px;border-radius:12px;font-weight:700;opacity:0;transition:opacity .2s}
.toast.on{opacity:1}
.games{display:block;text-align:center;margin-top:16px;min-height:48px;line-height:48px;border-radius:14px;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#06101f;font-weight:800;text-decoration:none}
</style></head><body><main>
<header><div class="logo">AB</div><div><h1>Fred Core Bot</h1><div class="sub">Menú de comandos</div></div></header>
<div class="hero"><h2>FRED CORE</h2><div class="sub">Toca un comando para copiarlo y pégalo en WhatsApp.</div></div>
<input id="q" type="search" placeholder="Buscar comando o descripción…" aria-label="Buscar comando">
<div class="tabs" id="tabs"></div>
<div id="list"></div>
<a class="games" href="/juegos">Jugar en la web</a>
</main><div class="toast" id="toast" role="status"></div>
<script>
const D=${data};
let cur='Todos';
const $=(i)=>document.getElementById(i);
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');setTimeout(()=>e.classList.remove('on'),1400)}
function copy(t){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Copiado: '+t)).catch(()=>toast(t))}
function tabs(){const names=['Todos',...D.CATS.map(c=>c.name)];
$('tabs').innerHTML=names.map(n=>'<button aria-pressed="'+(n===cur)+'" data-n="'+n+'">'+n.replace(/^\\d+ · /,'')+'</button>').join('')}
function render(){const q=$('q').value.trim().toLowerCase();
let html='';
if(!q&&cur==='Todos'){html+='<h3>Categorías</h3>'+D.CATS.map(c=>'<div class="cat"><div class="ico">'+c.name.slice(0,2)+'</div><div><b>'+c.name.slice(5)+'</b><small>'+c.desc+' · '+c.cmds.length+' comandos</small></div></div>').join('')}
const items=D.ALL.filter(x=>(cur==='Todos'||x.cat===cur)&&(!q||(x.cmd+' '+x.d).toLowerCase().includes(q)));
if(!items.length)html+='<p class="sub">No hay comandos con eso. Prueba otra palabra.</p>';
const groups={};items.forEach(x=>(groups[x.cat]=groups[x.cat]||[]).push(x));
for(const k in groups){html+='<h3>'+k.slice(5)+'</h3>'+groups[k].map(x=>'<button class="cmd" data-c="'+x.cmd+'"><code>'+x.cmd+'</code><span>'+x.d+'</span></button>').join('')}
$('list').innerHTML=html;tabs()}
$('tabs').onclick=(e)=>{const b=e.target.closest('button');if(!b)return;cur=b.dataset.n;render()};
$('list').onclick=(e)=>{const b=e.target.closest('.cmd');if(b)copy(b.dataset.c)};
$('q').oninput=render;
render();
</script></body></html>`;
