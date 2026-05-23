/* =========================================
   RINCÓN TRANQUILO — script.js
   Con soporte multijugador vía Pusher
   ========================================= */

/* ─────────────────────────────────────────
   CONFIGURACIÓN PUSHER
   Reemplaza con tus credenciales reales
   ───────────────────────────────────────── */
const PUSHER_KEY     = '56b87bcd796b21188794';
const PUSHER_CLUSTER = 'us2';
/* ─────────────────────────────────────────
   ESTADO GLOBAL
   ───────────────────────────────────────── */
let pusher       = null;
let channel      = null;
let multiMode    = false;
let myName       = '';
let myId         = '';
let roomCode     = '';
let isHost       = false;
let players      = [];   // [{id, name, score}]
let currentTurn  = 0;    // índice en players
let multiGame    = '';   // 'memory' | 'soup'

/* ─────────────────────────────────────────
   NAVEGACIÓN
   ───────────────────────────────────────── */
function goTo(id) {
  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active');
    s.style.display = 'none';
  });
  const target = document.getElementById(id);
  target.style.display = 'flex';
  requestAnimationFrame(() => target.classList.add('active'));

  if (id === 'puzzle-screen')  initPuzzle();
  if (id === 'memory-screen')  initMemory();
  if (id === 'color-screen')   initColoring();
  if (id === 'soup-screen')    initSoup();
  if (id === 'draw-screen')    initDraw();
  if (id === 'breath-screen')  initBreath();
}

/* ─────────────────────────────────────────
   LOBBY — pasos
   ───────────────────────────────────────── */
function showStep(id) {
  document.querySelectorAll('.lobby-step').forEach(s => s.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}

function lobbyNext() {
  const name = document.getElementById('player-name-input').value.trim();
  if (!name) { alert('Escribe tu nombre para continuar 😊'); return; }
  myName = name;
  myId   = 'p_' + Math.random().toString(36).slice(2, 8);
  showStep('lobby-step-choice');
}

function showJoinRoom() { showStep('lobby-step-join'); }

/* ─────────────────────────────────────────
   CREAR SALA
   ───────────────────────────────────────── */
function createRoom() {
  roomCode = Math.random().toString(36).slice(2, 8).toUpperCase();
  isHost   = true;
  document.getElementById('room-code-show').textContent = roomCode;
  showStep('lobby-step-waiting');
  connectPusher();
  // El host se agrega a sí mismo
  players = [{ id: myId, name: myName, score: 0 }];
  renderPlayersList();
  updateWaitingStatus();
}

/* ─────────────────────────────────────────
   UNIRSE A SALA
   ───────────────────────────────────────── */
function joinRoom() {
  const code = document.getElementById('room-code-input').value.trim().toUpperCase();
  if (code.length < 4) { showLobbyError('Ingresa el código completo'); return; }
  roomCode = code;
  isHost   = false;
  document.getElementById('room-code-show').textContent = roomCode;
  showStep('lobby-step-waiting');
  connectPusher();
  // Anunciar llegada
  pushEvent('player-joined', { id: myId, name: myName, score: 0 });
}

/* ─────────────────────────────────────────
   PUSHER — conexión y eventos
   ───────────────────────────────────────── */
function connectPusher() {
  if (PUSHER_KEY === 'TU_PUSHER_KEY') {
    showLobbyError('⚠️ Configura tu PUSHER_KEY en script.js');
    return;
  }
  pusher  = new Pusher(PUSHER_KEY, { cluster: PUSHER_CLUSTER });
  channel = pusher.subscribe('presence-' + roomCode);

  channel.bind('pusher:subscription_succeeded', () => {
    if (isHost) {
      // Host anuncia su presencia
      pushEvent('player-joined', { id: myId, name: myName, score: 0 });
    }
  });

  // Alguien se unió
  channel.bind('client-player-joined', data => {
    if (!players.find(p => p.id === data.id)) {
      if (players.length >= 4) { return; }
      players.push({ id: data.id, name: data.name, score: 0 });
      renderPlayersList();
      updateWaitingStatus();
      // El host reenvía la lista completa a todos
      if (isHost) pushEvent('players-sync', { players });
    }
  });

  // Sincronización de lista
  channel.bind('client-players-sync', data => {
    players = data.players;
    renderPlayersList();
    updateWaitingStatus();
  });

  // Host elige el juego → todos arrancan
  channel.bind('client-start-game', data => {
    multiGame   = data.game;
    players     = data.players;
    currentTurn = 0;
    startMultiGame();
  });

  // Movimiento en Memoria
  channel.bind('client-mem-flip', data => {
    if (data.playerId !== myId) remoteMemFlip(data.cardIndex);
  });

  // Palabra encontrada en Sopa
  channel.bind('client-word-found', data => {
    if (data.playerId !== myId) remoteWordFound(data.word, data.cells);
  });

  // Cambio de turno
  channel.bind('client-turn-change', data => {
    currentTurn = data.turn;
    players     = data.players;
    updateHUD();
    updateTurnBlock();
  });

  // Fin de partida
  channel.bind('client-game-over', data => {
    players = data.players;
    showEndScreen();
  });

  channel.bind('pusher:subscription_error', () => {
    showLobbyError('Error al conectar. Verifica tus credenciales de Pusher.');
  });
}

function pushEvent(event, data) {
  if (channel) channel.trigger('client-' + event, data);
}

/* ─────────────────────────────────────────
   LOBBY UI
   ───────────────────────────────────────── */
function renderPlayersList() {
  const list = document.getElementById('players-list');
  list.innerHTML = '';
  players.forEach(p => {
    const chip = document.createElement('div');
    chip.className = 'player-chip' + (p.id === myId ? ' me' : '');
    chip.innerHTML = `<span class="player-dot"></span>${p.name}${p.id === myId ? ' (tú)' : ''}`;
    list.appendChild(chip);
  });
}

function updateWaitingStatus() {
  const n = players.length;
  document.getElementById('waiting-status').textContent =
    n < 2 ? `Esperando jugadores… (${n}/4)` :
    n < 4 ? `${n} jugadores listos. Puedes empezar o esperar más.` :
    `Sala llena (4/4)`;
  if (isHost && n >= 2) {
    document.getElementById('game-select-wrap').classList.remove('hidden');
    document.getElementById('waiting-status').textContent =
      `${n} jugador${n>1?'es':''} listo${n>1?'s':''}. Elige el juego:`;
  }
}

function selectMultiGame(game) {
  document.querySelectorAll('.btn-game-sel').forEach(b => b.classList.remove('selected'));
  event.target.classList.add('selected');
  multiGame = game;
  // Espera 800ms y arranca
  setTimeout(() => {
    pushEvent('start-game', { game, players });
    startMultiGame();
  }, 800);
}

function copyCode() {
  navigator.clipboard.writeText(roomCode).then(() => {
    const btn = document.querySelector('.btn-copy');
    btn.textContent = '✅ Copiado'; setTimeout(() => btn.textContent = '📋 Copiar', 2000);
  });
}

function showLobbyError(msg) {
  const el = document.getElementById('lobby-error');
  el.textContent = msg; el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

/* ─────────────────────────────────────────
   ARRANCAR JUEGO MULTI
   ───────────────────────────────────────── */
function startMultiGame() {
  multiMode = true;
  document.getElementById('multi-hud').classList.remove('hidden');
  document.body.classList.add('hud-visible');
  updateHUD();
  if (multiGame === 'memory') goTo('memory-screen');
  if (multiGame === 'soup')   goTo('soup-screen');
}

/* ─────────────────────────────────────────
   HUD MULTIJUGADOR
   ───────────────────────────────────────── */
function updateHUD() {
  const hudPlayers = document.getElementById('hud-players');
  hudPlayers.innerHTML = '';
  players.forEach((p, i) => {
    const el = document.createElement('div');
    el.className = 'hud-player' +
      (i === currentTurn ? ' active-turn' : '') +
      (p.id === myId ? ' is-me' : '');
    el.innerHTML = `${p.name} <span class="hud-score">${p.score}pts</span>`;
    hudPlayers.appendChild(el);
  });
  updateTurnBlock();
}

function updateTurnBlock() {
  const hudTurn = document.getElementById('hud-turn');
  if (!multiMode) { hudTurn.textContent = ''; return; }
  const active = players[currentTurn];
  hudTurn.textContent = active
    ? (active.id === myId ? '🎯 ¡Tu turno!' : `⏳ Turno de ${active.name}`)
    : '';
}

function isMyTurn() { return players[currentTurn]?.id === myId; }

function advanceTurn(pointsForCurrent = 0) {
  if (pointsForCurrent > 0) players[currentTurn].score += pointsForCurrent;
  currentTurn = (currentTurn + 1) % players.length;
  pushEvent('turn-change', { turn: currentTurn, players });
  updateHUD();
}

/* ─────────────────────────────────────────
   FIN DE PARTIDA
   ───────────────────────────────────────── */
function checkMultiGameOver() {
  // Llama al juego actual para ver si terminó
  if (multiGame === 'memory' && memMatches === MEM_EMOJIS.length) {
    if (isHost) { pushEvent('game-over', { players }); }
    showEndScreen();
  }
  if (multiGame === 'soup' && foundWords.length === WORDS_LIST.length) {
    if (isHost) { pushEvent('game-over', { players }); }
    showEndScreen();
  }
}

function showEndScreen() {
  const sorted = [...players].sort((a,b) => b.score - a.score);
  const ranks = ['🥇','🥈','🥉','🏅'];
  document.getElementById('end-title').textContent = '¡Terminó el juego!';
  const scoresEl = document.getElementById('end-scores');
  scoresEl.innerHTML = '';
  sorted.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = 'end-score-row' + (i === 0 ? ' winner' : '');
    row.innerHTML = `<span class="rank">${ranks[i]}</span><span>${p.name}${p.id===myId?' (tú)':''}</span><span>${p.score} pts</span>`;
    scoresEl.appendChild(row);
  });
  document.getElementById('end-screen').classList.remove('hidden');
}

function endMultiGame() {
  document.getElementById('end-screen').classList.add('hidden');
  backToLobby();
}

function backToLobby() {
  multiMode = false;
  document.getElementById('multi-hud').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
  document.body.classList.remove('hud-visible');
  players.forEach(p => p.score = 0);
  currentTurn = 0;
  goTo('multi-lobby');
  showStep('lobby-step-waiting');
  renderPlayersList();
  updateWaitingStatus();
  if (isHost) document.getElementById('game-select-wrap').classList.remove('hidden');
}

/* ==========================================
   🧩 ROMPECABEZAS (individual)
   ========================================== */
const PIECES = ['🌸','🦋','🌻','🐢','🐇','🦜','🐬','🌈','⭐'];

function initPuzzle() {
  document.getElementById('puzzle-msg').classList.add('hidden');
  const board = document.getElementById('puzzle-board');
  board.innerHTML = '';
  PIECES.forEach((_, i) => {
    const slot = document.createElement('div');
    slot.className = 'puzzle-slot';
    slot.dataset.index = i;
    slot.addEventListener('dragover', e => e.preventDefault());
    slot.addEventListener('drop', onPuzzleDrop);
    board.appendChild(slot);
  });
  const pieces = document.getElementById('puzzle-pieces');
  pieces.innerHTML = '';
  [...PIECES].sort(() => Math.random() - .5).forEach(emoji => {
    const piece = document.createElement('div');
    piece.className = 'puzzle-piece';
    piece.textContent = emoji;
    piece.draggable = true;
    piece.addEventListener('dragstart', e => { e.dataTransfer.setData('emoji', emoji); piece.classList.add('dragging'); });
    piece.addEventListener('dragend', () => piece.classList.remove('dragging'));
    pieces.appendChild(piece);
  });
}

function onPuzzleDrop(e) {
  e.preventDefault();
  const emoji = e.dataTransfer.getData('emoji');
  const slot = e.currentTarget;
  const idx = parseInt(slot.dataset.index);
  if (slot.textContent !== '') return;
  if (emoji === PIECES[idx]) {
    slot.textContent = emoji;
    slot.classList.add('correct');
    const dragging = document.querySelector('.puzzle-piece.dragging');
    if (dragging) dragging.remove();
    if (document.querySelectorAll('.puzzle-slot.correct').length === PIECES.length)
      document.getElementById('puzzle-msg').classList.remove('hidden');
  }
}

/* ==========================================
   🐾 MEMORIA (individual + multi)
   ========================================== */
const MEM_EMOJIS = ['🐶','🐱','🐭','🐹','🦊','🐻','🐼','🐨'];
let memFirst = null, memSecond = null, memLock = false, memMatches = 0;
let memCards = []; // DOM nodes array

function initMemory() {
  memFirst = null; memSecond = null; memLock = false; memMatches = 0;
  document.getElementById('memory-msg').classList.add('hidden');
  const cards = [...MEM_EMOJIS, ...MEM_EMOJIS].sort(() => Math.random() - .5);
  const grid = document.getElementById('memory-grid');
  grid.innerHTML = '';
  memCards = [];
  cards.forEach((emoji, idx) => {
    const card = document.createElement('div');
    card.className = 'mem-card';
    card.innerHTML = `<span class="face">${emoji}</span>`;
    card.dataset.emoji = emoji;
    card.dataset.idx = idx;
    card.addEventListener('click', () => onMemClick(card));
    grid.appendChild(card);
    memCards.push(card);
  });
  if (multiMode) updateTurnBlock();
}

function onMemClick(card) {
  if (multiMode && !isMyTurn()) return; // bloquear si no es tu turno
  if (memLock || card.classList.contains('flipped') || card.classList.contains('matched')) return;

  // En multi: avisar a otros
  if (multiMode) pushEvent('mem-flip', { playerId: myId, cardIndex: parseInt(card.dataset.idx) });

  flipCard(card);
}

function flipCard(card) {
  card.classList.add('flipped');
  if (!memFirst) { memFirst = card; return; }
  memSecond = card;
  memLock = true;

  if (memFirst.dataset.emoji === memSecond.dataset.emoji) {
    memFirst.classList.add('matched');
    memSecond.classList.add('matched');
    const matched1 = memFirst, matched2 = memSecond;
    memFirst = null; memSecond = null; memLock = false;
    memMatches++;
    if (multiMode) {
      advanceTurn(10); // 10 puntos por pareja
      checkMultiGameOver();
    } else if (memMatches === MEM_EMOJIS.length) {
      document.getElementById('memory-msg').classList.remove('hidden');
    }
  } else {
    setTimeout(() => {
      memFirst.classList.remove('flipped');
      memSecond.classList.remove('flipped');
      memFirst = null; memSecond = null; memLock = false;
      if (multiMode) advanceTurn(0);
    }, 900);
  }
}

function remoteMemFlip(idx) {
  const card = memCards[idx];
  if (!card) return;
  flipCard(card);
}

/* ==========================================
   🎨 COLOREAR (individual)
   ========================================== */
const PALETTE = ['#f4a0a0','#f4c47a','#a8d8a8','#7ec8e3','#c4a8d8','#f0e0a0','#b0d4b0','#e8b4b8','#a0c8d8','#d4c4a8','#ffffff'];
let activeColor = '#f4a0a0';

function initColoring() {
  const pal = document.getElementById('color-palette');
  pal.innerHTML = '';
  PALETTE.forEach(c => {
    const sw = document.createElement('div');
    sw.className = 'color-swatch' + (c === activeColor ? ' selected' : '');
    sw.style.background = c;
    sw.style.boxShadow = `0 2px 6px ${c}88`;
    sw.addEventListener('click', () => {
      document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      sw.classList.add('selected'); activeColor = c;
    });
    pal.appendChild(sw);
  });
  const svg = document.getElementById('coloring-svg');
  svg.innerHTML = `
    <ellipse data-part="body" cx="170" cy="200" rx="80" ry="70" fill="#fdfaf6"/>
    <ellipse data-part="head" cx="170" cy="110" rx="58" ry="52" fill="#fdfaf6"/>
    <path data-part="ear-l" d="M120 75 L100 38 L148 65 Z" fill="#fdfaf6"/>
    <path data-part="ear-r" d="M220 75 L240 38 L192 65 Z" fill="#fdfaf6"/>
    <ellipse data-part="eye-l" cx="150" cy="103" rx="10" ry="11" fill="#7aaa8f"/>
    <ellipse data-part="eye-r" cx="190" cy="103" rx="10" ry="11" fill="#7aaa8f"/>
    <ellipse data-part="pupil-l" cx="150" cy="104" rx="5" ry="7" fill="#3d3a35"/>
    <ellipse data-part="pupil-r" cx="190" cy="104" rx="5" ry="7" fill="#3d3a35"/>
    <path data-part="nose" d="M166 122 L174 122 L170 128 Z" fill="#e8a0a0"/>
    <path data-part="mouth" d="M155 130 Q170 140 185 130" fill="none" stroke="#b0a898" stroke-width="2" stroke-linecap="round"/>
    <line data-part="w1" x1="100" y1="120" x2="155" y2="124" stroke="#b0a898" stroke-width="1.5"/>
    <line data-part="w2" x1="100" y1="128" x2="155" y2="127" stroke="#b0a898" stroke-width="1.5"/>
    <line data-part="w3" x1="185" y1="124" x2="240" y2="120" stroke="#b0a898" stroke-width="1.5"/>
    <line data-part="w4" x1="185" y1="127" x2="240" y2="128" stroke="#b0a898" stroke-width="1.5"/>
    <ellipse data-part="paw-l" cx="126" cy="252" rx="22" ry="16" fill="#fdfaf6"/>
    <ellipse data-part="paw-r" cx="214" cy="252" rx="22" ry="16" fill="#fdfaf6"/>
    <path data-part="tail" d="M248 210 Q300 180 280 240 Q260 260 248 230" fill="#fdfaf6"/>
    <ellipse data-part="belly" cx="170" cy="210" rx="48" ry="42" fill="#f5efe8"/>
    <ellipse data-part="head-spot" cx="170" cy="86" rx="22" ry="14" fill="#f5efe8"/>
  `;
  svg.querySelectorAll('[data-part]').forEach(el => {
    el.style.cursor = 'pointer';
    el.addEventListener('click', () => { if (!el.tagName.toLowerCase().startsWith('line')) el.setAttribute('fill', activeColor); });
  });
}

function clearColoring() { initColoring(); }

/* ==========================================
   🔠 SOPA DE LETRAS (individual + multi)
   ========================================== */
const WORDS_LIST = ['GATO','LUNA','AMOR','SOL','PAZ','NUBE','FLOR','ARCO'];
const GRID_SIZE  = 9;
let soupGrid = [], soupCells = [], selecting = false, selStart = null, selCurrent = [];
let foundWords = [];

function initSoup() {
  foundWords = [];
  document.getElementById('soup-msg').classList.add('hidden');
  soupGrid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(''));
  placeWords(); fillRandom(); renderSoup(); renderWordList();
  if (multiMode) updateTurnBlock();
}

function placeWords() {
  WORDS_LIST.forEach(word => {
    let placed = false, attempts = 0;
    while (!placed && attempts < 200) {
      attempts++;
      const dr = Math.random() < .5 ? 0 : 1;
      const dc = dr === 0 ? 1 : 0;
      const r = Math.floor(Math.random() * GRID_SIZE);
      const c = Math.floor(Math.random() * GRID_SIZE);
      if (canPlace(word, r, c, dr, dc)) {
        for (let i = 0; i < word.length; i++) soupGrid[r+dr*i][c+dc*i] = word[i];
        placed = true;
      }
    }
  });
}

function canPlace(word, r, c, dr, dc) {
  for (let i = 0; i < word.length; i++) {
    const nr = r+dr*i, nc = c+dc*i;
    if (nr<0||nr>=GRID_SIZE||nc<0||nc>=GRID_SIZE) return false;
    if (soupGrid[nr][nc]!==''&&soupGrid[nr][nc]!==word[i]) return false;
  }
  return true;
}

function fillRandom() {
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let r=0;r<GRID_SIZE;r++) for (let c=0;c<GRID_SIZE;c++)
    if (!soupGrid[r][c]) soupGrid[r][c] = L[Math.floor(Math.random()*L.length)];
}

function renderSoup() {
  const grid = document.getElementById('soup-grid');
  grid.style.gridTemplateColumns = `repeat(${GRID_SIZE}, 34px)`;
  grid.innerHTML = ''; soupCells = [];
  for (let r=0;r<GRID_SIZE;r++) {
    soupCells[r] = [];
    for (let c=0;c<GRID_SIZE;c++) {
      const cell = document.createElement('div');
      cell.className = 'soup-cell';
      cell.textContent = soupGrid[r][c];
      cell.dataset.r = r; cell.dataset.c = c;
      cell.addEventListener('mousedown', startSel);
      cell.addEventListener('mouseover', moveSel);
      cell.addEventListener('mouseup', endSel);
      cell.addEventListener('touchstart', e=>{e.preventDefault();startSel(e.touches[0]);},{passive:false});
      cell.addEventListener('touchmove', e=>{e.preventDefault();const t=document.elementFromPoint(e.touches[0].clientX,e.touches[0].clientY);if(t&&t.classList.contains('soup-cell'))moveSel({currentTarget:t});},{passive:false});
      cell.addEventListener('touchend', endSel);
      grid.appendChild(cell); soupCells[r][c] = cell;
    }
  }
}

function startSel(e) {
  if (multiMode && !isMyTurn()) return;
  selecting = true;
  selStart = { r: parseInt(e.currentTarget?.dataset?.r??e.target?.dataset?.r), c: parseInt(e.currentTarget?.dataset?.c??e.target?.dataset?.c) };
  selCurrent = [selStart]; clearSelection(); markCell(selStart.r, selStart.c, 'selected');
}
function moveSel(e) {
  if (!selecting) return;
  const r=parseInt(e.currentTarget.dataset.r), c=parseInt(e.currentTarget.dataset.c);
  const dr=r-selStart.r, dc=c-selStart.c;
  if (dr!==0&&dc!==0&&Math.abs(dr)!==Math.abs(dc)) return;
  clearSelection();
  const lr=dr===0?0:(dr>0?1:-1), lc=dc===0?0:(dc>0?1:-1);
  const steps=Math.max(Math.abs(dr),Math.abs(dc));
  selCurrent=[];
  for(let i=0;i<=steps;i++){const cr=selStart.r+lr*i,cc=selStart.c+lc*i;selCurrent.push({r:cr,c:cc});markCell(cr,cc,'selected');}
}
function endSel() {
  if (!selecting) return; selecting = false;
  const word = selCurrent.map(p=>soupGrid[p.r][p.c]).join('');
  const rev  = [...word].reverse().join('');
  const match = WORDS_LIST.find(w=>w===word||w===rev);
  if (match && !foundWords.includes(match)) {
    foundWords.push(match);
    const cells = selCurrent.map(p=>({r:p.r,c:p.c}));
    applyFoundWord(match, cells);
    if (multiMode) {
      pushEvent('word-found', { playerId: myId, word: match, cells });
      advanceTurn(15); // 15 puntos por palabra
      checkMultiGameOver();
    } else if (foundWords.length === WORDS_LIST.length) {
      document.getElementById('soup-msg').classList.remove('hidden');
    }
  } else { clearSelection(); }
  selCurrent=[];
}

function applyFoundWord(word, cells) {
  cells.forEach(p => { soupCells[p.r][p.c].classList.remove('selected'); soupCells[p.r][p.c].classList.add('found-word'); });
  document.querySelectorAll('.word-tag').forEach(t=>{ if(t.textContent===word) t.classList.add('found'); });
}

function remoteWordFound(word, cells) {
  if (!foundWords.includes(word)) {
    foundWords.push(word);
    applyFoundWord(word, cells);
  }
}

function clearSelection() { document.querySelectorAll('.soup-cell.selected').forEach(c=>c.classList.remove('selected')); }
function markCell(r,c,cls) { if(soupCells[r]&&soupCells[r][c]) soupCells[r][c].classList.add(cls); }

function renderWordList() {
  const list = document.getElementById('word-list'); list.innerHTML='';
  WORDS_LIST.forEach(w=>{ const tag=document.createElement('div'); tag.className='word-tag'; tag.textContent=w; list.appendChild(tag); });
}

/* ==========================================
   🌬️ RESPIRACIÓN (individual)
   ========================================== */
let breathRunning=false, breathTimer=null;

function initBreath() {
  breathRunning=false; clearTimeout(breathTimer);
  const circle=document.getElementById('breath-circle');
  document.getElementById('breath-text').textContent='Listo';
  document.getElementById('breath-btn').textContent='Comenzar';
  circle.className='';
}
function toggleBreath() {
  const btn=document.getElementById('breath-btn');
  if(breathRunning){breathRunning=false;clearTimeout(breathTimer);initBreath();}
  else{breathRunning=true;btn.textContent='Detener';runBreathCycle();}
}
function runBreathCycle() {
  if(!breathRunning) return;
  const circle=document.getElementById('breath-circle'), text=document.getElementById('breath-text');
  text.textContent='Inhala…'; circle.className='inhale';
  breathTimer=setTimeout(()=>{if(!breathRunning)return;text.textContent='Aguanta';
    breathTimer=setTimeout(()=>{if(!breathRunning)return;text.textContent='Exhala…';circle.className='exhale';
      breathTimer=setTimeout(()=>{if(!breathRunning)return;runBreathCycle();},4000);},2000);},4000);
}

/* ==========================================
   ✏️ DIBUJO LIBRE (individual)
   ========================================== */
const DRAW_COLORS=['#3d3a35','#e87a7a','#e8a86b','#e8d56b','#7aaa8f','#7ab4e8','#a07ae8','#e8a0c8','#ffffff'];
const DRAW_SIZES=[3,7,14,22];
let drawColor='#3d3a35', drawSize=7, drawing=false, drawCtx=null;

function initDraw() {
  const pal=document.getElementById('draw-palette'); pal.innerHTML='';
  DRAW_COLORS.forEach(c=>{
    const sw=document.createElement('div');
    sw.className='color-swatch'+(c===drawColor?' selected':'');
    sw.style.background=c; sw.style.border=c==='#ffffff'?'2px solid #ccc':'2px solid transparent';
    sw.addEventListener('click',()=>{document.querySelectorAll('#draw-palette .color-swatch').forEach(s=>s.classList.remove('selected'));sw.classList.add('selected');drawColor=c;});
    pal.appendChild(sw);
  });
  const sizeWrap=document.getElementById('draw-sizes'); sizeWrap.innerHTML='';
  DRAW_SIZES.forEach(s=>{
    const btn=document.createElement('div');
    btn.className='size-btn'+(s===drawSize?' selected':'');
    btn.style.width=btn.style.height=(s+14)+'px';
    btn.addEventListener('click',()=>{document.querySelectorAll('.size-btn').forEach(b=>b.classList.remove('selected'));btn.classList.add('selected');drawSize=s;});
    sizeWrap.appendChild(btn);
  });
  const canvas=document.getElementById('draw-canvas');
  canvas.width=Math.min(window.innerWidth-48,500); canvas.height=Math.min(window.innerHeight*.45,350);
  drawCtx=canvas.getContext('2d'); drawCtx.fillStyle='#fdfaf6'; drawCtx.fillRect(0,0,canvas.width,canvas.height);
  canvas.onmousedown=startDraw; canvas.onmousemove=doDraw; canvas.onmouseup=canvas.onmouseleave=()=>{drawing=false;};
  canvas.ontouchstart=e=>{e.preventDefault();startDraw(e.touches[0]);};
  canvas.ontouchmove=e=>{e.preventDefault();doDraw(e.touches[0]);};
  canvas.ontouchend=()=>{drawing=false;};
}

function getPos(e){const rect=document.getElementById('draw-canvas').getBoundingClientRect();return{x:e.clientX-rect.left,y:e.clientY-rect.top};}
function startDraw(e){drawing=true;const{x,y}=getPos(e);drawCtx.beginPath();drawCtx.moveTo(x,y);}
function doDraw(e){if(!drawing)return;const{x,y}=getPos(e);drawCtx.strokeStyle=drawColor;drawCtx.lineWidth=drawSize;drawCtx.lineCap='round';drawCtx.lineJoin='round';drawCtx.lineTo(x,y);drawCtx.stroke();drawCtx.beginPath();drawCtx.moveTo(x,y);}
function clearCanvas(){if(!drawCtx)return;const c=document.getElementById('draw-canvas');drawCtx.fillStyle='#fdfaf6';drawCtx.fillRect(0,0,c.width,c.height);}

/* ---- Arrancar ---- */
document.getElementById('welcome-screen').style.display = 'flex';
