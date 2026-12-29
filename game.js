import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm';

const files = ['a','b','c','d','e','f','g','h'];
const symbols = { wK:'♔',wQ:'♕',wR:'♖',wB:'♗',wN:'♘',wP:'♙',bK:'♚',bQ:'♛',bR:'♜',bB:'♝',bN:'♞',bP:'♟' };
const values = { p:100,n:320,b:330,r:500,q:900,k:20000 };
let game = new Chess();
let selected = null;
let legalMoves = [];
let mode = 'ai';
let muted = false;
let busy = false;
let lastMove = null;
let audioCtx = null;

const boardEl = document.getElementById('board');
const statusText = document.getElementById('statusText');
const statusBanner = document.getElementById('statusBanner');
const battleLog = document.getElementById('battleLog');
const moveCount = document.getElementById('moveCount');

function ensureAudio(){
  if(!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if(audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(freq=220,duration=.12,type='triangle',volume=.05){
  if(muted) return;
  ensureAudio();
  const o=audioCtx.createOscillator(), g=audioCtx.createGain();
  o.type=type;o.frequency.setValueAtTime(freq,audioCtx.currentTime);o.frequency.exponentialRampToValueAtTime(freq*.72,audioCtx.currentTime+duration);
  g.gain.setValueAtTime(volume,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);
  o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+duration);
}
function moveSound(capture=false){ tone(capture?110:330,capture?.28:.1,capture?'square':'triangle',capture?.09:.045); if(capture) setTimeout(()=>tone(70,.18,'sawtooth',.035),60); }

function makeDust(){
  const dust=document.getElementById('dust');
  for(let i=0;i<30;i++){ const d=document.createElement('i'); d.style.left=Math.random()*100+'%'; d.style.top=40+Math.random()*60+'%'; d.style.animationDelay=-Math.random()*12+'s'; d.style.animationDuration=8+Math.random()*10+'s'; dust.appendChild(d); }
}

function render(){
  boardEl.innerHTML='';
  for(let rank=8;rank>=1;rank--){
    for(const file of files){
      const square=file+rank;
      const sq=document.createElement('button');
      sq.className='square '+(((files.indexOf(file)+rank)%2===0)?'light':'dark');
      sq.dataset.square=square;sq.setAttribute('role','gridcell');sq.setAttribute('aria-label',square);
      if(lastMove?.from===square)sq.classList.add('last-from');
      if(lastMove?.to===square)sq.classList.add('last-to');
      if(selected===square)sq.classList.add('selected');
      if(game.isCheck()){ const king=game.get(sq.querySelector('.piece')?.dataset?.square); }
      const piece=game.get(square);
      if(piece){
        const el=document.createElement('span');el.className='piece '+(piece.color==='w'?'w':'b');el.dataset.square=square;el.textContent=symbols[piece.color+piece.type.toUpper()] || symbols[piece.color+piece.type.toUpperCase()];
        sq.appendChild(el);
      }
      if(selected){
        const lm=legalMoves.find(m=>m.to===square);
        if(lm){sq.classList.add(game.get(square)?'capture':'legal');}
      }
      sq.addEventListener('click',()=>handleSquare(square));
      boardEl.appendChild(sq);
    }
  }
  markCheckedKing(); updateHUD(); updateLog(); updateCaptured();
}

function markCheckedKing(){
  if(!game.isCheck()) return;
  const kingColor=game.turn();
  for(const rank of [1,2,3,4,5,6,7,8]) for(const file of files){ const s=file+rank,p=game.get(s); if(p?.type==='k'&&p.color===kingColor){ boardEl.querySelector(`[data-square="${s}"]`)?.classList.add('check'); } }
}

function handleSquare(square){
  if(busy || game.isGameOver()) return;
  if(mode==='ai' && game.turn()==='b') return;
  const piece=game.get(square);
  if(selected){
    const move=legalMoves.find(m=>m.to===square && (!m.promotion || m.promotion==='q'));
    if(move){ executeMove(move); selected=null;legalMoves=[];render(); if(mode==='ai'&&!game.isGameOver()) scheduleAI(); return; }
  }
  if(piece && piece.color===game.turn()){ selected=square;legalMoves=game.moves({square,verbose:true}); tone(390,.07,'sine',.025); }
  else { selected=null;legalMoves=[]; }
  render();
}

function executeMove(move,skipRender=false){
  const captured=game.get(move.to);
  const result=game.move(move);
  if(!result) return false;
  lastMove={from:result.from,to:result.to};
  moveSound(!!captured);
  if(captured) captureEffect(result.to,captured.color);
  return true;
}

function captureEffect(square,color){
  const sq=boardEl.querySelector(`[data-square="${square}"]`);
  boardEl.classList.remove('shake');void boardEl.offsetWidth;boardEl.classList.add('shake');
  if(sq){for(let i=0;i<12;i++){const p=document.createElement('i');p.className='particle';p.style.left=(38+Math.random()*24)+'%';p.style.top=(38+Math.random()*24)+'%';p.style.setProperty('--tx',(Math.random()*80-40)+'px');p.style.setProperty('--ty',(Math.random()*80-35)+'px');p.style.background=color==='w'?'#ddd4b8':'#3a3d38';sq.appendChild(p);setTimeout(()=>p.remove(),700);}}
}

function scheduleAI(){ busy=true; boardEl.classList.add('ai-thinking'); statusText.textContent='The dark wizard calculates…';statusBanner.classList.add('active');
  setTimeout(()=>{ const move=findBestMove(2); if(move) executeMove(move); busy=false;boardEl.classList.remove('ai-thinking');render(); },450);
}

function findBestMove(depth){
  let best=null,bestVal=-Infinity;
  const moves=game.moves({verbose:true}).sort(()=>Math.random()-.5);
  for(const m of moves){game.move(m);const val=minimax(depth-1,-Infinity,Infinity,false);game.undo();if(val>bestVal){bestVal=val;best=m;}}
  return best;
}
function minimax(depth,alpha,beta,maximizing){
  if(depth===0||game.isGameOver()) return evaluate();
  const moves=game.moves({verbose:true});
  if(maximizing){let val=-Infinity;for(const m of moves){game.move(m);val=Math.max(val,minimax(depth-1,alpha,beta,false));game.undo();alpha=Math.max(alpha,val);if(alpha>=beta)break;}return val;}
  let val=Infinity;for(const m of moves){game.move(m);val=Math.min(val,minimax(depth-1,alpha,beta,true));game.undo();beta=Math.min(beta,val);if(alpha>=beta)break;}return val;
}
function evaluate(){
  if(game.isCheckmate()) return game.turn()==='w'?-100000:100000;
  let total=0;
  for(const rank of [1,2,3,4,5,6,7,8])for(const file of files){const p=game.get(file+rank);if(p) total+=(p.color==='w'?1:-1)*values[p.type];}
  return total;
}

function updateHUD(){
  const turn=game.turn();
  document.getElementById('turnName').textContent=turn==='w'?'Ivory':'Obsidian';
  document.getElementById('turnSub').textContent=turn==='w'?'to move':'to move';
  const gem=document.getElementById('turnGem');gem.className='side-gem '+(turn==='w'?'white':'black');
  let text='The duel awaits';
  if(game.isCheckmate()) text=(game.turn()==='w'?'Obsidian triumphs':'Ivory triumphs')+' — Checkmate';
  else if(game.isCheck()) text=(turn==='w'?'Ivory':'Obsidian')+' is in check';
  else if(game.isDraw()) text='The duel is drawn';
  else if(busy) text='The dark wizard calculates…';
  else text=(turn==='w'?'Ivory':'Obsidian')+' to move';
  statusText.textContent=text;statusBanner.classList.toggle('active',game.isCheck()||game.isCheckmate());
}

function updateLog(){
  const history=game.history();moveCount.textContent=history.length+' '+(history.length===1?'MOVE':'MOVES');
  if(!history.length){battleLog.innerHTML='<div class="log-empty">No spells cast yet</div>';return;}
  battleLog.innerHTML='';
  for(let i=0;i<history.length;i+=2){const row=document.createElement('div');row.className='log-row';row.innerHTML=`<span class="num">${i/2+1}</span><span>${history[i]}</span><span>${history[i+1]||'—'}</span>`;battleLog.appendChild(row);}
  battleLog.scrollTop=battleLog.scrollHeight;
}

function updateCaptured(){
  const captures=[]; const original={w:{p:8,n:2,b:2,r:2,q:1,k:1},b:{p:8,n:2,b:2,r:2,q:1,k:1}};
  const present={w:{p:0,n:0,b:0,r:0,q:0,k:0},b:{p:0,n:0,b:0,r:0,q:0,k:0}};
  for(const rank of [1,2,3,4,5,6,7,8])for(const file of files){const p=game.get(file+rank);if(p)present[p.color][p.type]++;}
  const w=document.getElementById('whiteCaptured'),b=document.getElementById('blackCaptured');w.innerHTML='';b.innerHTML='';
  for(const color of ['w','b']) for(const type of ['q','r','b','n','p']){const missing=original[color][type]-present[color][type];for(let i=0;i<missing;i++)(color==='w'?b:w).insertAdjacentHTML('beforeend',`<span class="mini">${symbols[color+type.toUpper()]}</span>`);}
  if(!w.innerHTML)w.innerHTML='<span class="empty">—</span>';if(!b.innerHTML)b.innerHTML='<span class="empty">—</span>';}

for(const el of document.querySelectorAll('.mode-btn')) el.addEventListener('click',()=>{document.querySelectorAll('.mode-btn').forEach(b=>b.classList.remove('active'));el.classList.add('active');mode=el.dataset.mode;newGame();});
document.getElementById('newGameBtn').addEventListener('click',newGame);
document.getElementById('muteBtn').addEventListener('click',e=>{muted=!muted;e.currentTarget.textContent=muted?'♩':'♬';e.currentTarget.setAttribute('aria-label',muted?'Unmute sound':'Mute sound');if(!muted)tone(440,.12,'sine',.04);});
function newGame(){game=new Chess();selected=null;legalMoves=[];busy=false;lastMove=null;boardEl.classList.remove('ai-thinking','shake');render();tone(160,.3,'triangle',.045);}

makeDust();render();
