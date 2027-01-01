// Página de juegos jugables en el navegador (ruta /juegos). Independiente de la página de vinculación.
export const GAMES_PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta name="description" content="Juegos de Fred Core Bot para jugar desde el móvil.">
<title>Juegos · Fred Core Bot</title><style>
:root{--bg:#0b1020;--card:#151c33;--ink:#f3f6ff;--dim:#9aa6c8;--acc:#7c5cff;--acc2:#24d3ee;--line:#2a3560}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at top,#1b2450,var(--bg) 60%);color:var(--ink);font:17px/1.4 system-ui,sans-serif;min-height:100vh}
main{max-width:460px;margin:0 auto;padding:24px 16px 40px}
h1{font-size:28px;margin:0 0 4px;background:linear-gradient(90deg,var(--acc2),var(--acc));-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{color:var(--dim);margin:0 0 20px}
nav{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:18px}
nav button{min-height:48px;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:12px;font:600 15px system-ui;cursor:pointer}
nav button[aria-pressed="true"]{background:linear-gradient(135deg,var(--acc),var(--acc2));border-color:transparent;color:#06101f}
section{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;text-align:center}
#status{font-weight:600;min-height:26px;margin:0 0 12px}
.board{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:300px;margin:0 auto}
.cell{aspect-ratio:1;min-height:80px;border-radius:12px;border:1px solid var(--line);background:#0e1430;color:var(--ink);font:700 40px system-ui;cursor:pointer}
.cell:disabled{cursor:default}
.mem{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.mem button{aspect-ratio:1;min-height:60px;border-radius:12px;border:1px solid var(--line);background:#0e1430;color:var(--ink);font-size:26px;cursor:pointer}
.mem button.open{background:var(--acc2);color:#06101f}
.btn{margin-top:16px;min-height:48px;padding:0 22px;border:0;border-radius:12px;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#06101f;font:700 16px system-ui;cursor:pointer}
.row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
input{min-height:48px;width:120px;border-radius:12px;border:1px solid var(--line);background:#0e1430;color:var(--ink);font:600 18px system-ui;text-align:center}
</style></head><body><main>
<h1>Juegos</h1><p class="sub">Toca un juego y juega aquí mismo.</p>
<nav><button data-g="ttt" aria-pressed="true">Tres en raya</button><button data-g="mem" aria-pressed="false">Memoria</button><button data-g="num" aria-pressed="false">Adivina</button></nav>
<section>
<p id="status" role="status"></p>
<div id="game"></div>
</section></main><script>
const $=(i)=>document.getElementById(i);
const say=(t)=>$('status').textContent=t;
let cur='ttt';
// Tres en raya contra la IA (minimax: nunca pierde)
const W=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function winner(b){for(const [a,c,d] of W)if(b[a]&&b[a]===b[c]&&b[a]===b[d])return b[a];return b.includes(null)?null:'empate'}
function best(b,p){const w=winner(b);if(w==='O')return{s:1};if(w==='X')return{s:-1};if(w==='empate')return{s:0};
let bs=p==='O'?-2:2,bm=-1;for(let i=0;i<9;i++)if(!b[i]){b[i]=p;const r=best(b,p==='O'?'X':'O');b[i]=null;if(p==='O'?r.s>bs:r.s<bs){bs=r.s;bm=i}}return{s:bs,m:bm}}
function tttStart(){const b=Array(9).fill(null);$('game').innerHTML='<div class="board">'+b.map((_,i)=>'<button class="cell" data-i="'+i+'"></button>').join('')+'</div><button class="btn" id="again">Nueva partida</button>';
say('Tu turno: eres X');
$('game').onclick=(e)=>{const c=e.target.closest('.cell');if(!c||b[c.dataset.i]||winner(b))return;
b[c.dataset.i]='X';draw(b);let w=winner(b);if(w){end(w);return}
say('Pienso…');setTimeout(()=>{const m=best(b,'O').m;b[m]='O';draw(b);w=winner(b);if(w)end(w);else say('Tu turno: eres X')},250)};
$('again').onclick=tttStart;}
function draw(b){document.querySelectorAll('.cell').forEach((c,i)=>c.textContent=b[i]||'')}
function end(w){say(w==='X'?'¡Ganaste!':w==='O'?'Gané yo. Otra vez.':'Empate');document.querySelectorAll('.cell').forEach(c=>c.disabled=true)}
// Memoria: encuentra las parejas
function memStart(){const E=['🐶','🐱','🦊','🐸','🐵','🦁','🐼','🐯'];const d=[...E,...E].sort(()=>Math.random()-.5);let first=null,lock=false,found=0,tries=0;
$('game').innerHTML='<div class="mem">'+d.map((v,i)=>'<button data-i="'+i+'" data-v="'+v+'">?</button>').join('')+'</div><button class="btn" id="again">Nueva partida</button>';
say('Encuentra las 8 parejas');
$('game').onclick=(e)=>{const b=e.target.closest('button[data-v]');if(!b||lock||b.classList.contains('open'))return;
b.classList.add('open');b.textContent=b.dataset.v;
if(!first){first=b;return}tries++;
if(first.dataset.v===b.dataset.v){found++;first=null;say(found===8?'¡Todas! En '+tries+' intentos':'Pareja. Van '+found+'/8');if(found===8)say('¡Todas! En '+tries+' intentos')}
else{lock=true;const a=first;first=null;setTimeout(()=>{a.classList.remove('open');a.textContent='?';b.classList.remove('open');b.textContent='?';lock=false},700)}};
$('again').onclick=memStart;}
// Adivina el número
function numStart(){const n=1+Math.floor(Math.random()*100);let t=0;
$('game').innerHTML='<p>Piensa un número del 1 al 100</p><div class="row"><input id="n" type="number" inputmode="numeric" min="1" max="100"><button class="btn" id="try">Probar</button></div><button class="btn" id="again" style="background:var(--card);color:var(--ink);border:1px solid var(--line)">Nueva partida</button>';
say('Escribe un número');
$('try').onclick=()=>{const v=Number($('n').value);if(!Number.isInteger(v)||v<1||v>100){say('Escribe un número entre 1 y 100');return}
t++;if(v===n){say('¡Acertaste en '+t+' intentos!');$('try').disabled=true}else say(v<n?'Más alto ↑':'Más bajo ↓')};
$('again').onclick=numStart;}
const START={ttt:tttStart,mem:memStart,num:numStart};
function go(g){cur=g;document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.g===g)));START[g]()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.g));
go('ttt');
</script></body></html>`;
