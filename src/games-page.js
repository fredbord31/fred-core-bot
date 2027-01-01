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
nav{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:18px}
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
.levels{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px auto;max-width:520px}
.levels button{min-height:58px;border:1px solid var(--line);border-radius:14px;background:#0e1430;color:var(--ink);font:700 13px system-ui;cursor:pointer}
.levels button[aria-pressed="true"]{border-color:var(--acc2);box-shadow:0 0 0 2px #24d3ee33}
.chess-board{display:grid;grid-template-columns:repeat(8,1fr);width:min(100%,520px);aspect-ratio:1;margin:14px auto;border:5px solid #222b40;border-radius:12px;overflow:hidden}
.square{position:relative;display:grid;place-items:center;min-width:0;min-height:0;border:0;padding:0;font:clamp(24px,7vw,52px)/1 system-ui;cursor:pointer}
.square.light{background:#e2d2b2;color:#f8f8f8;text-shadow:0 2px 3px #111}
.square.dark{background:#8d6948;color:#161922;text-shadow:0 2px 3px #c4b38f}
.square.selected{box-shadow:inset 0 0 0 4px #49b3ff}
.square.target:after{content:"";position:absolute;width:24%;height:24%;border-radius:50%;background:#20b8a588}
.square.capture:after{content:"";position:absolute;inset:4px;border:4px solid #e6585888;border-radius:50%}
.square .coord{position:absolute;left:3px;top:2px;font:10px system-ui;opacity:.65}
.piece-dark{color:#141820}.piece-light{color:#fff;text-shadow:0 2px 3px #111}
.btn{margin-top:16px;min-height:48px;padding:0 22px;border:0;border-radius:12px;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#06101f;font:700 16px system-ui;cursor:pointer}
.row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
input{min-height:48px;width:120px;border-radius:12px;border:1px solid var(--line);background:#0e1430;color:var(--ink);font:600 18px system-ui;text-align:center}
</style></head><body><main>
<h1>Juegos</h1><p class="sub">Toca un juego y juega aquí mismo.</p>
<nav><button data-g="chess" aria-pressed="false">Ajedrez</button><button data-g="ttt" aria-pressed="true">Tres en raya</button><button data-g="mem" aria-pressed="false">Memoria</button><button data-g="num" aria-pressed="false">Adivina</button></nav>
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
const chessStart=()=>{
 const params=new URLSearchParams(location.search),requested=(params.get('level')||'facil').toLowerCase();
 const levels={facil:1,medio:2,dificil:3,extremo:4},labels={facil:'🌱 Fácil',medio:'⚔️ Medio',dificil:'🧠 Difícil',extremo:'👑 Extremo'};
 let level=Object.hasOwn(levels,requested)?requested:'facil',board,selected,busy,done;
 const fresh=()=>{board=['rnbqkbnr','pppppppp','........','........','........','........','PPPPPPPP','RNBQKBNR'].map(r=>[...r]);selected=null;busy=false;done=false;draw()};
 $('game').innerHTML='<div class="levels">'+Object.entries(labels).map(([k,v])=>'<button data-level="'+k+'">'+v+'</button>').join('')+'</div><div class="chess-board" id="chess-board"></div><button class="btn" id="again">Nueva partida</button>';
 const inside=(f,r)=>f>=0&&f<8&&r>=0&&r<8;
 const isWhite=(p)=>p!=='.'&&p===p.toUpperCase();
 const apply=(b,m)=>{const n=b.map(r=>[...r]);const[f,r,nf,nr]=m;let p=n[r][f];if(p==='P'&&nr===0)p='Q';if(p==='p'&&nr===7)p='q';n[nr][nf]=p;n[r][f]='.';return n};
 const attacked=(b,f,r,byWhite)=>{
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){const p=b[y][x];if(p==='.'||isWhite(p)!==byWhite)continue;const t=p.toLowerCase(),df=f-x,dr=r-y;
   if(t==='p'&&Math.abs(df)===1&&dr===(byWhite?-1:1))return true;
   if(t==='n'&&((Math.abs(df)===1&&Math.abs(dr)===2)||(Math.abs(df)===2&&Math.abs(dr)===1)))return true;
   if(t==='k'&&Math.max(Math.abs(df),Math.abs(dr))===1)return true;
   const diagonal=Math.abs(df)===Math.abs(dr)&&df!==0,straight=(df===0)!==(dr===0);
   if((t==='b'&&!diagonal)||(t==='r'&&!straight)||(t==='q'&&!diagonal&&!straight))continue;
   if(!['b','r','q'].includes(t))continue;
   const sf=Math.sign(df),sr=Math.sign(dr);let cx=x+sf,cy=y+sr,clear=true;
   while(cx!==f||cy!==r){if(b[cy][cx]!=='.'){clear=false;break}cx+=sf;cy+=sr}
   if(clear)return true;
  }return false;
 };
 const inCheck=(b,side)=>{const king=side?'K':'k';for(let r=0;r<8;r++)for(let f=0;f<8;f++)if(b[r][f]===king)return attacked(b,f,r,!side);return true};
 const pseudo=(b,side)=>{
  const out=[],add=(f,r,nf,nr)=>{if(inside(nf,nr)&&(b[nr][nf]==='.'||isWhite(b[nr][nf])!==side))out.push([f,r,nf,nr])};
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const p=b[r][f];if(p==='.'||isWhite(p)!==side)continue;const t=p.toLowerCase();
   if(t==='p'){const d=side?-1:1,start=side?6:1;if(inside(f,r+d)&&b[r+d][f]==='.'){add(f,r,f,r+d);if(r===start&&b[r+2*d][f]==='.')add(f,r,f,r+2*d)}for(const dx of [-1,1])if(inside(f+dx,r+d)&&b[r+d][f+dx]!=='.'&&isWhite(b[r+d][f+dx])!==side)add(f,r,f+dx,r+d)}
   else if(t==='n')for(const[df,dr]of[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]])add(f,r,f+df,r+dr);
   else if(t==='k'){for(let df=-1;df<=1;df++)for(let dr=-1;dr<=1;dr++)if(df||dr)add(f,r,f+df,r+dr)}
   else {const dirs=t==='b'?[[1,1],[1,-1],[-1,1],[-1,-1]]:t==='r'?[[1,0],[-1,0],[0,1],[0,-1]]:[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];for(const[df,dr]of dirs){let nf=f+df,nr=r+dr;while(inside(nf,nr)){if(b[nr][nf]==='.')out.push([f,r,nf,nr]);else{if(isWhite(b[nr][nf])!==side)out.push([f,r,nf,nr]);break}nf+=df;nr+=dr}}}
  }return out;
 };
 const legal=(b,side)=>pseudo(b,side).filter(m=>!inCheck(apply(b,m),side));
 const values={p:100,n:310,b:325,r:500,q:900,k:20000};
 const evaluate=(b)=>b.reduce((sum,row)=>sum+row.reduce((s,p)=>s+(p==='.'?0:(isWhite(p)?1:-1)*values[p.toLowerCase()]),0),0);
 let nodes=0;
 const search=(b,depth,whiteTurn,alpha,beta)=>{
  if(++nodes>35000||depth===0)return evaluate(b);
  const ms=legal(b,whiteTurn).sort((a,z)=>Number(b[z[3]][z[2]]!=='.')-Number(b[a[3]][a[2]]!=='.'));
  if(!ms.length)return inCheck(b,whiteTurn)?(whiteTurn?-20000-depth:20000+depth):0;
  if(whiteTurn){let best=-Infinity;for(const m of ms){best=Math.max(best,search(apply(b,m),depth-1,false,alpha,beta));alpha=Math.max(alpha,best);if(beta<=alpha)break}return best}
  let best=Infinity;for(const m of ms){best=Math.min(best,search(apply(b,m),depth-1,true,alpha,beta));beta=Math.min(beta,best);if(beta<=alpha)break}return best;
 };
 const bestMove=(b)=>{nodes=0;const ms=legal(b,false).sort((a,z)=>Number(b[z[3]][z[2]]!=='.')-Number(b[a[3]][a[2]]!=='.'));let best=Infinity,choices=[];for(const m of ms){const s=search(apply(b,m),levels[level]-1,true,-Infinity,best);if(s<best){best=s;choices=[m]}else if(s===best)choices.push(m)}return choices[Math.floor(Math.random()*choices.length)]};
 const end=(side)=>{const ms=legal(board,side);if(ms.length)return false;done=true;say(inCheck(board,side)?(side?'Jaque mate. Gana la IA.':'¡Jaque mate! Ganaste.'):'Empate por ahogado.');return true};
 function draw(){document.querySelectorAll('.levels button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.level===level)));const moves=selected===null?[]:legal(board,true).filter(m=>m[0]===selected%8&&m[1]===Math.floor(selected/8));const targets=new Map(moves.map(m=>[m[3]*8+m[2],m]));
  const glyph={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟',K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙'};
  $('chess-board').innerHTML=board.flatMap((row,r)=>row.map((p,f)=>{const i=r*8+f,m=targets.get(i),light=(r+f)%2===0;return '<button class="square '+(light?'light':'dark')+(selected===i?' selected':'')+(m?(p==='.'?' target':' capture'):'')+'" data-square="'+i+'" aria-label="'+String.fromCharCode(97+f)+(8-r)+'">'+((f===0||r===7)?'<span class="coord">'+(f===0?8-r:String.fromCharCode(97+f))+'</span>':'')+(p==='.'?'':'<span class="piece-'+(isWhite(p)?'light':'dark')+'">'+glyph[p]+'</span>')+'</button>'})).join('');
 }
 $('game').onclick=(e)=>{const lv=e.target.closest('[data-level]');if(lv){level=lv.dataset.level;fresh();say('Dificultad '+labels[level]+'. Tu turno: juegas blancas.');return}if(e.target.closest('#again')){fresh();say('Nueva partida. Tu turno: juegas blancas.');return}
  const cell=e.target.closest('[data-square]');if(!cell||busy||done)return;const i=Number(cell.dataset.square),f=i%8,r=Math.floor(i/8);
  if(selected!==null){const m=legal(board,true).find(x=>x[0]===selected%8&&x[1]===Math.floor(selected/8)&&x[2]===f&&x[3]===r);if(m){board=apply(board,m);selected=null;draw();if(end(false))return;busy=true;say('La IA está pensando…');setTimeout(()=>{const ai=bestMove(board);if(ai)board=apply(board,ai);busy=false;draw();if(!end(true))say('Tu turno: juegas blancas.')},120);return}}
  selected=isWhite(board[r][f])?i:null;draw();
 };
 fresh();say('Dificultad '+labels[level]+'. Tu turno: juegas blancas.');
};
const START={ttt:tttStart,mem:memStart,num:numStart,chess:chessStart};
function go(g){cur=g;document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.g===g)));START[g]()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.g));
go(new URLSearchParams(location.search).get('game')==='chess'?'chess':'ttt');
</script></body></html>`;
