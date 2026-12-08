'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#f06292', // + (pentominó) - rosa
  '#a1887f', // U (pentominó) - marrón
  '#7986cb', // Y (pentominó) - índigo
  '#d4e157', // single 1×1 (recompensa) - lima
  '#78909c', // 3×3 hueca (reto) - gris azulado
  '#ef5350', // power-up Bomba
  '#fdd835', // power-up Rayo
  '#ab47bc', // power-up Tinte
  '#26a69a', // power-up Gravedad
  '#4fc3f7', // power-up Congelar
  '#ffffff', // comodín (se dibuja con degradado arcoíris)
];

// Power-ups: piezas 1×1 que, al aterrizar, aplican su efecto en lugar de quedarse en el tablero
const BOMB_TYPE = 13;
const RAY_TYPE = 14;
const DYE_TYPE = 15;
const GRAVITY_TYPE = 16;
const FREEZE_TYPE = 17;
const WILD_TYPE = 18; // celda comodín creada por el Tinte (solo existe en el tablero)
const POWERUP_TYPES = [BOMB_TYPE, RAY_TYPE, DYE_TYPE, GRAVITY_TYPE, FREEZE_TYPE];
const POWERUP_INFO = {
  [BOMB_TYPE]:    { name: 'Bomba',    icon: '💣' },
  [RAY_TYPE]:     { name: 'Rayo',     icon: '⚡' },
  [DYE_TYPE]:     { name: 'Tinte',    icon: '🎨' },
  [GRAVITY_TYPE]: { name: 'Gravedad', icon: '⬇' },
  [FREEZE_TYPE]:  { name: 'Congelar', icon: '❄' },
};
const POWERUP_EVERY = 5;      // aparece un power-up cada 5 líneas eliminadas
const FREEZE_MS = 5000;       // duración del Congelar
const POWERUP_BLOCK_SCORE = 10; // puntos (× nivel) por bloque destruido con Bomba o Rayo

// Tipos de pieza (índice en COLORS y PIECES)
const STANDARD_TYPES = 7;          // 1–7: I, O, T, S, Z, J, L
const PENTOMINO_TYPES = [8, 9, 10]; // +, U, Y
const SINGLE_TYPE = 11;
const HOLLOW_TYPE = 12;

// Probabilidades de que salga una pieza especial en lugar de una estándar
const PENTOMINO_CHANCE = 0.08;
const HOLLOW_CHANCE = 0.03;

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[0,8,0],[8,8,8],[0,8,0]],                  // + (pentominó)
  [[9,0,9],[9,9,9],[0,0,0]],                  // U (pentominó)
  [[0,10,0,0],[10,10,10,10],[0,0,0,0],[0,0,0,0]], // Y (pentominó)
  [[11]],                                     // single 1×1
  [[12,12,12],[12,0,12],[12,12,12]],          // 3×3 hueca
  [[13]], [[14]], [[15]], [[16]], [[17]],     // power-ups (1×1)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

// Combos y bonificaciones
const T_TYPE = 3;
const MAX_COMBO_MULT = 10;                      // tope del multiplicador de combo (x10)
const TSPIN_SCORES = [400, 800, 1200, 1600];    // T-spin con 0, 1, 2 o 3 líneas (sustituye a LINE_SCORES)
const B2B_FACTOR = 1.5;                         // Back-to-Back: Tetris o T-spin seguidos
const PERFECT_CLEAR_SCORES = [0, 800, 1200, 1800, 2000]; // bonus extra por dejar el tablero vacío
const CLEAR_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'];
const POPUP_MS = 1400;  // duración de los textos flotantes
const FLASH_MS = 300;   // duración del destello de las filas eliminadas

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const powerupEl = document.getElementById('powerup');
const comboEl = document.getElementById('combo');
const startScreen = document.getElementById('start-screen');
const playBtn = document.getElementById('play-btn');
const nameEntry = document.getElementById('name-entry');
const nameInput = document.getElementById('name-input');
const nameSaveBtn = document.getElementById('name-save');
const recordMsg = document.getElementById('record-msg');
const overlayRecords = document.getElementById('overlay-records');
const recordsEls = [document.getElementById('start-records'), overlayRecords];

// Tabla de records (localStorage)
const RECORDS_KEY = 'records';
const MAX_RECORDS = 5;
const NAME_MAX = 12;
const DEFAULT_NAME = 'Jugador';

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let singleReward; // true tras un Tetris: la siguiente pieza generada será un single 1×1
let powerupPending;  // true cuando se alcanzó el umbral de líneas y falta generar el power-up
let nextPowerupAt;   // total de líneas con el que se gana el siguiente power-up
let freezeMs;        // tiempo restante de Congelar (la gravedad no actúa mientras sea > 0)
let powerupMsg, powerupMsgMs; // aviso temporal en el panel tras activar un power-up
let combo;          // piezas consecutivas que han eliminado líneas (0 = sin combo)
let b2bReady;       // la última limpieza "difícil" (Tetris o T-spin) deja activo el Back-to-Back
let lastMoveRotate; // el último movimiento con éxito de la pieza fue una rotación (para T-spin)
let maxCombo;       // combo más largo de la partida actual
let records;        // { top: [{ name, score, lines, level, maxCombo, date }], bestCombo, maxLines }
let pendingRecord = null; // entrada del top esperando el nombre del jugador
let highlightIndex = -1;  // fila del top recién guardada (se resalta)
let popups = [];    // textos flotantes { text, color, ms }
let flashes = [];   // filas eliminadas que destellan { rows, ms }
let muted = false;
let audioCtx = null;

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

let gridColor, shineColor, accentColor, textColor;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  gridColor = cssVar('--grid');
  shineColor = cssVar('--block-shine');
  accentColor = cssVar('--accent');
  textColor = cssVar('--text');
  const isLight = theme === 'light';
  themeToggle.textContent = isLight ? 'Modo oscuro' : 'Modo claro';
  themeToggle.setAttribute('aria-pressed', String(isLight));
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomType() {
  const roll = Math.random();
  if (roll < HOLLOW_CHANCE) return HOLLOW_TYPE;
  if (roll < HOLLOW_CHANCE + PENTOMINO_CHANCE)
    return PENTOMINO_TYPES[Math.floor(Math.random() * PENTOMINO_TYPES.length)];
  return Math.floor(Math.random() * STANDARD_TYPES) + 1;
}

function randomPiece() {
  return makePiece(randomType());
}

function makePiece(type) {
  const shape = PIECES[type].map(row => [...row]);
  const piece = { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
  if (type === RAY_TYPE) piece.dir = 'row'; // el Rayo limpia su fila ('row') o su columna ('col')
  return piece;
}

function randomPowerup() {
  return makePiece(POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)]);
}

function isPowerup(type) {
  return POWERUP_TYPES.includes(type);
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  if (current.type === RAY_TYPE) {
    // Rotar el Rayo alterna entre limpiar fila o columna
    current.dir = current.dir === 'row' ? 'col' : 'row';
    return;
  }
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      lastMoveRotate = true;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Una fila se completa si sus huecos se pueden cubrir con sus comodines:
// cada comodín cuenta como un bloque que rellena un hueco de su misma fila.
function rowComplete(row) {
  let empty = 0, wild = 0;
  for (const v of row) {
    if (!v) empty++;
    else if (v === WILD_TYPE) wild++;
  }
  return empty <= wild;
}

// Elimina las filas completas y actualiza líneas/nivel. Devuelve cuántas se eliminaron;
// la puntuación la calcula scoreClear().
function clearLines() {
  let cleared = 0;
  const flashRows = [];
  for (let r = ROWS - 1; r >= 0; r--) {
    if (rowComplete(board[r])) {
      flashRows.push(r - cleared); // posición original (las de abajo ya bajaron esta fila)
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    flashes.push({ rows: flashRows, ms: FLASH_MS });
    lines += cleared;
    if (cleared >= 4) singleReward = true;
    while (lines >= nextPowerupAt) {
      powerupPending = true;
      nextPowerupAt += POWERUP_EVERY;
    }
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
  return cleared;
}

// T-spin (regla de las 3 esquinas): la T se fijó justo después de rotar y al menos
// 3 de las 4 esquinas alrededor de su centro están ocupadas (paredes y suelo cuentan).
function detectTSpin() {
  if (current.type !== T_TYPE || !lastMoveRotate) return false;
  const cx = current.x + 1, cy = current.y + 1; // centro de la matriz 3×3 de la T
  let filled = 0;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = cx + dx, y = cy + dy;
    if (x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x])) filled++;
  }
  return filled >= 3;
}

function boardEmpty() {
  return board.every(row => row.every(v => !v));
}

// Puntuación de una pieza fijada: combo, T-spin, Back-to-Back y Perfect Clear.
function scoreClear(cleared, tspin, powerup) {
  if (!cleared) {
    // Una pieza que no limpia rompe el combo (los power-ups no lo rompen)
    if (!powerup) combo = 0;
    if (tspin) {
      const pts = TSPIN_SCORES[0] * level;
      score += pts;
      addPopup('T-SPIN', COLORS[T_TYPE]);
      addPopup(`+${pts.toLocaleString()}`, accentColor);
      playSound({ cleared: 0, tspin: true });
    }
    updateHUD();
    return;
  }

  combo++;
  if (combo >= 2) maxCombo = Math.max(maxCombo, combo); // como el HUD: hay combo desde 2 piezas seguidas
  const mult = Math.min(combo, MAX_COMBO_MULT);
  const n = Math.min(cleared, 4);
  const difficult = tspin || cleared >= 4;
  const b2b = difficult && b2bReady;
  b2bReady = difficult; // una limpieza normal rompe la cadena Back-to-Back

  let base = tspin ? TSPIN_SCORES[Math.min(cleared, 3)] : LINE_SCORES[n];
  if (b2b) base = Math.floor(base * B2B_FACTOR);
  let pts = base * level * mult;

  const perfect = boardEmpty();
  if (perfect) pts += PERFECT_CLEAR_SCORES[n] * level;
  score += pts;

  // Efectos visuales
  const name = (tspin ? 'T-SPIN ' : '') + CLEAR_NAMES[n];
  addPopup((b2b ? 'B2B ' : '') + name, tspin ? COLORS[T_TYPE] : n >= 4 ? COLORS[1] : textColor);
  if (mult >= 2) addPopup(`COMBO x${mult}`, COLORS[7]);
  if (perfect) addPopup('PERFECT CLEAR!', COLORS[2]);
  addPopup(`+${pts.toLocaleString()}`, accentColor);
  if (perfect || b2b || n >= 4 || mult >= 4) shakeBoard();

  playSound({ cleared: n, mult, tspin, b2b, perfect });
  updateHUD();
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  if (gy > current.y) lastMoveRotate = false;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    lastMoveRotate = false;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  const powerup = isPowerup(current.type);
  const tspin = !powerup && detectTSpin(); // antes de merge(): mira el tablero sin la T
  if (powerup) applyPowerup();
  else merge();
  scoreClear(clearLines(), tspin, powerup);
  spawn();
}

// Celdas que afecta un power-up si aterriza en (x, y); sirve para aplicarlo y para la vista previa.
function powerupArea(piece, x, y) {
  const cells = [];
  if (piece.type === BOMB_TYPE) {
    for (let r = y - 1; r <= y + 1; r++)
      for (let c = x - 1; c <= x + 1; c++)
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS) cells.push([r, c]);
  } else if (piece.type === RAY_TYPE) {
    if (piece.dir === 'row') for (let c = 0; c < COLS; c++) cells.push([y, c]);
    else for (let r = 0; r < ROWS; r++) cells.push([r, x]);
  }
  return cells;
}

function applyPowerup() {
  const { type, x, y } = current;
  const info = POWERUP_INFO[type];
  let detail = '';
  let destroyed = 0;

  switch (type) {
    case BOMB_TYPE:
      for (const [r, c] of powerupArea(current, x, y))
        if (board[r][c]) { board[r][c] = 0; destroyed++; }
      break;

    case RAY_TYPE:
      if (current.dir === 'row') {
        // La fila desaparece y lo de arriba baja, como al completar una línea
        destroyed = board[y].filter(v => v).length;
        board.splice(y, 1);
        board.unshift(new Array(COLS).fill(0));
      } else {
        for (let r = 0; r < ROWS; r++)
          if (board[r][x]) { board[r][x] = 0; destroyed++; }
      }
      break;

    case DYE_TYPE: {
      // Toma el color del bloque sobre el que cae; si cae al suelo, el color más abundante
      let target = y + 1 < ROWS ? board[y + 1][x] : 0;
      if (!target || target === WILD_TYPE) target = mostCommonColor();
      let converted = 0;
      if (target) {
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++)
            if (board[r][c] === target) { board[r][c] = WILD_TYPE; converted++; }
      }
      detail = ` (${converted})`;
      break;
    }

    case GRAVITY_TYPE:
      compactBoard();
      break;

    case FREEZE_TYPE:
      freezeMs = FREEZE_MS;
      dropAccum = 0;
      break;
  }

  if (destroyed) {
    score += destroyed * POWERUP_BLOCK_SCORE * level;
    detail = ` (${destroyed})`;
  }
  powerupMsg = `${info.icon} ${info.name}${detail}`;
  powerupMsgMs = 2000;
  updateHUD();
}

function mostCommonColor() {
  const counts = {};
  let best = 0, bestCount = 0;
  for (const row of board)
    for (const v of row) {
      if (!v || v === WILD_TYPE) continue;
      counts[v] = (counts[v] || 0) + 1;
      if (counts[v] > bestCount) { bestCount = counts[v]; best = v; }
    }
  return best;
}

// Hace caer cada bloque hasta abajo de su columna, eliminando los huecos
function compactBoard() {
  for (let c = 0; c < COLS; c++) {
    const blocks = [];
    for (let r = ROWS - 1; r >= 0; r--) if (board[r][c]) blocks.push(board[r][c]);
    for (let r = ROWS - 1, i = 0; r >= 0; r--, i++) board[r][c] = blocks[i] || 0;
  }
}

function spawn() {
  current = next;
  lastMoveRotate = false;
  if (singleReward) {
    // Recompensa por Tetris: aparece en la vista previa sin quitar la pieza ya anunciada.
    next = makePiece(SINGLE_TYPE);
    singleReward = false;
  } else if (powerupPending) {
    // Si coincide con la recompensa del single, el power-up sale justo después.
    next = randomPowerup();
    powerupPending = false;
  } else {
    next = randomPiece();
  }
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
  const mult = Math.min(combo, MAX_COMBO_MULT);
  comboEl.textContent = (mult >= 2 ? `x${mult}` : '—') + (b2bReady ? ' · B2B' : '');
  comboEl.classList.toggle('combo-active', mult >= 2);
}

// ---- Efectos visuales ----

function addPopup(text, color) {
  popups.push({ text, color, ms: POPUP_MS });
}

function shakeBoard() {
  canvas.classList.remove('shake');
  void canvas.offsetWidth; // reinicia la animación CSS
  canvas.classList.add('shake');
}

function updateEffects(dt) {
  for (const p of popups) p.ms -= dt;
  for (const f of flashes) f.ms -= dt;
  popups = popups.filter(p => p.ms > 0);
  flashes = flashes.filter(f => f.ms > 0);
}

function drawEffects() {
  // Destello de las filas eliminadas
  for (const f of flashes) {
    ctx.globalAlpha = 0.6 * (f.ms / FLASH_MS);
    ctx.fillStyle = accentColor;
    for (const r of f.rows) ctx.fillRect(0, r * BLOCK, COLS * BLOCK, BLOCK);
  }
  ctx.globalAlpha = 1;

  // Textos flotantes: suben y se desvanecen; los más recientes debajo
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  popups.forEach((p, i) => {
    const t = 1 - p.ms / POPUP_MS;
    const y = ROWS * BLOCK * 0.35 + i * 30 - t * 40;
    const size = i === 0 ? 24 : 20;
    ctx.font = `800 ${size}px sans-serif`;
    ctx.globalAlpha = Math.min(1, p.ms / 400);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.strokeText(p.text, COLS * BLOCK / 2, y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, COLS * BLOCK / 2, y);
  });
  ctx.globalAlpha = 1;
}

// ---- Sonido (Web Audio, sin archivos) ----

function ensureAudio() {
  if (audioCtx || muted) return;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  try { audioCtx = new AC(); } catch (e) { audioCtx = null; }
}

function tone(freq, start, dur, type = 'square', vol = 0.06) {
  const t0 = audioCtx.currentTime + start;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur);
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // pentatónica: cada combo suena más agudo
const note = semis => 440 * Math.pow(2, semis / 12);

function playSound({ cleared, mult = 1, tspin = false, b2b = false, perfect = false }) {
  if (muted || !audioCtx) return;
  const root = SCALE[Math.min(mult, SCALE.length) - 1] - 12;
  if (tspin) {
    tone(note(root - 12), 0, 0.25, 'sawtooth', 0.05);
    tone(note(root - 5), 0.06, 0.25, 'sawtooth', 0.05);
  }
  for (let i = 0; i < cleared; i++) tone(note(root + SCALE[i * 2]), 0.07 * i, 0.18);
  if (b2b) tone(note(root + 12), 0.07 * cleared, 0.3, 'triangle', 0.08);
  if (perfect) {
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(note(root + s), 0.3 + i * 0.07, 0.35, 'triangle', 0.07));
  }
}

function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('muted', muted ? '1' : '0'); } catch (e) { /* ignorar */ }
  if (!muted) ensureAudio();
  addPopup(muted ? 'SONIDO: NO' : 'SONIDO: SÍ', textColor);
}

function powerupStatus() {
  if (freezeMs > 0) return `❄ ${(freezeMs / 1000).toFixed(1)}s`;
  if (powerupMsgMs > 0) return powerupMsg;
  if (powerupPending || isPowerup(next.type)) return '¡En camino!';
  const left = nextPowerupAt - lines;
  return `En ${left} línea${left === 1 ? '' : 's'}`;
}

function updatePowerupHUD() {
  const text = powerupStatus();
  if (powerupEl.textContent !== text) powerupEl.textContent = text;
}

function drawBlock(context, x, y, colorIndex, size, alpha, dir) {
  if (!colorIndex) return;
  const px = x * size + 1, py = y * size + 1, s = size - 2;
  context.globalAlpha = alpha ?? 1;
  if (colorIndex === WILD_TYPE) {
    const g = context.createLinearGradient(px, py, px + s, py + s);
    ['#ef5350', '#fdd835', '#66bb6a', '#42a5f5', '#ab47bc'].forEach((col, i, arr) =>
      g.addColorStop(i / (arr.length - 1), col));
    context.fillStyle = g;
  } else {
    context.fillStyle = COLORS[colorIndex];
  }
  context.fillRect(px, py, s, s);
  // highlight
  context.fillStyle = shineColor;
  context.fillRect(px, py, s, 4);

  // Power-ups y comodines llevan un icono encima
  const info = POWERUP_INFO[colorIndex];
  if (info || colorIndex === WILD_TYPE) {
    const cx = px + s / 2, cy = py + s / 2;
    if (colorIndex === RAY_TYPE) {
      // Barra que indica si el Rayo limpiará fila (horizontal) o columna (vertical)
      context.fillStyle = 'rgba(0, 0, 0, 0.35)';
      if (dir === 'col') context.fillRect(cx - 2, py, 4, s);
      else context.fillRect(px, cy - 2, s, 4);
    }
    context.fillStyle = '#1a1a25';
    context.font = `${Math.floor(size * 0.6)}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(info ? info.icon : '★', cx, cy + 1);
  }
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();

  // Zona que destruirá la Bomba o el Rayo si cae donde indica la sombra
  const area = powerupArea(current, current.x, gy);
  if (area.length) {
    ctx.fillStyle = COLORS[current.type];
    ctx.globalAlpha = 0.15;
    for (const [r, c] of area) ctx.fillRect(c * BLOCK, r * BLOCK, BLOCK, BLOCK);
    ctx.globalAlpha = 1;
  }

  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2, current.dir);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK, 1, current.dir);

  drawEffects();
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB, 1, next.dir);
}

// ---- Tabla de records ----

function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

// Entero >= 0 a partir de cualquier valor (los datos de localStorage pueden estar corruptos)
function toCount(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function cleanName(v) {
  // Se corta por caracteres (no unidades UTF-16) para no partir emojis
  const name = Array.from(String(v ?? '').trim()).slice(0, NAME_MAX).join('').trim();
  return name || DEFAULT_NAME;
}

function loadRecords() {
  const data = emptyRecords();
  try {
    const parsed = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (parsed && typeof parsed === 'object') {
      data.bestCombo = toCount(parsed.bestCombo);
      data.maxLines = toCount(parsed.maxLines);
      if (Array.isArray(parsed.top)) {
        data.top = parsed.top
          .filter(r => r && typeof r === 'object')
          .map(r => ({
            name: cleanName(r.name),
            score: toCount(r.score),
            lines: toCount(r.lines),
            level: Math.max(1, toCount(r.level)),
            maxCombo: toCount(r.maxCombo),
            date: typeof r.date === 'string' ? r.date.slice(0, 10) : '',
          }))
          .filter(r => r.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, MAX_RECORDS);
      }
      // Los mejores valores nunca pueden ser menores que los de una partida del top
      for (const r of data.top) {
        data.bestCombo = Math.max(data.bestCombo, r.maxCombo);
        data.maxLines = Math.max(data.maxLines, r.lines);
      }
    }
  } catch (e) { /* ignorar: se usan records vacíos */ }
  return data;
}

function saveRecords() {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (e) { /* ignorar */ }
}

// Posición (0..4) que ocuparía una puntuación en el top, o -1 si no entra
function recordRank(points) {
  if (points <= 0) return -1;
  let i = records.top.findIndex(r => points > r.score);
  if (i === -1) i = records.top.length; // empates: la puntuación nueva va detrás
  return i < MAX_RECORDS ? i : -1;
}

function cell(row, text, cls) {
  const td = document.createElement('td');
  td.textContent = text; // nunca innerHTML: el nombre lo escribe el jugador
  if (cls) td.className = cls;
  row.appendChild(td);
  return td;
}

// Combo más largo (piezas seguidas limpiando líneas), con el mismo formato que el HUD
function comboText(n) {
  return n >= 2 ? `x${n}` : '—';
}

function renderRecordsInto(container) {
  container.replaceChildren();
  const table = document.createElement('table');
  table.className = 'records-table';
  const head = table.createTHead().insertRow();
  for (const h of ['#', 'NOMBRE', 'PUNTOS', 'LÍNEAS', 'COMBO']) {
    const th = document.createElement('th');
    th.textContent = h;
    head.appendChild(th);
  }
  const body = table.createTBody();
  if (!records.top.length) {
    const row = body.insertRow();
    cell(row, 'Sin records todavía', 'empty').colSpan = 5;
  }
  records.top.forEach((r, i) => {
    const row = body.insertRow();
    if (i === highlightIndex) row.className = 'record-new';
    cell(row, String(i + 1), 'num');
    cell(row, r.name, 'name').title = r.date ? `${r.name} · nivel ${r.level} · ${r.date}` : r.name;
    cell(row, r.score.toLocaleString(), 'num');
    cell(row, String(r.lines), 'num');
    cell(row, comboText(r.maxCombo), 'num');
  });

  const best = document.createElement('p');
  best.className = 'records-best';
  const bestCombo = document.createElement('strong');
  bestCombo.textContent = comboText(records.bestCombo);
  const maxLines = document.createElement('strong');
  maxLines.textContent = String(records.maxLines);
  best.append('Mejor combo: ', bestCombo, ' · Líneas máx.: ', maxLines);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'small-btn';
  reset.textContent = 'Borrar records';
  reset.addEventListener('click', () => {
    reset.blur(); // evita que Space vuelva a pulsar el botón
    resetRecords();
  });

  container.append(table, best, reset);
}

function renderRecords() {
  for (const el of recordsEls) renderRecordsInto(el);
}

function resetRecords() {
  if (!confirm('¿Borrar todos los records? Esta acción no se puede deshacer.')) return;
  records = emptyRecords();
  highlightIndex = -1;
  // La partida recién terminada también se borra: ya no hay nombre que pedir
  pendingRecord = null;
  nameInput.blur();
  nameEntry.classList.add('hidden');
  try { localStorage.removeItem(RECORDS_KEY); } catch (e) { /* ignorar */ }
  renderRecords();
}

function localDate() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Pone el nombre escrito a la entrada del top recién guardada
function saveName() {
  if (!pendingRecord) return;
  pendingRecord.name = cleanName(nameInput.value);
  pendingRecord = null;
  saveRecords();
  nameInput.blur();
  nameEntry.classList.add('hidden');
  renderRecords();
}

// Al terminar la partida: actualiza los mejores valores y, si entra en el top, la guarda
// ya (con el nombre por defecto, por si se cierra la página) y pide el nombre
function recordGame() {
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  const rank = recordRank(score);
  highlightIndex = rank;
  if (rank !== -1) {
    pendingRecord = { name: DEFAULT_NAME, score, lines, level, maxCombo, date: localDate() };
    records.top.splice(rank, 0, pendingRecord);
    records.top.length = Math.min(records.top.length, MAX_RECORDS);
    recordMsg.textContent = `¡Nuevo récord! Puesto #${rank + 1}`;
    nameEntry.classList.remove('hidden');
    nameInput.value = ''; // vacío = nombre por defecto (placeholder)
  } else {
    pendingRecord = null;
    nameEntry.classList.add('hidden');
  }
  saveRecords();
  overlayRecords.classList.remove('hidden');
  renderRecords();
  if (pendingRecord) nameInput.focus();
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  recordGame();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  if (gameOver || paused) return;
  const dt = ts - lastTime;
  lastTime = ts;
  updateEffects(dt);
  if (powerupMsgMs > 0) powerupMsgMs -= dt;
  if (freezeMs > 0) {
    // Congelar: la pieza no cae sola, pero el jugador puede moverla y soltarla
    freezeMs = Math.max(0, freezeMs - dt);
  } else {
    dropAccum += dt;
  }
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
      lastMoveRotate = false;
    } else {
      lockPiece();
    }
  }
  draw();
  updatePowerupHUD();
  // lockPiece() puede haber terminado la partida (spawn → endGame); no pedir otro frame.
  if (gameOver) return;
  animId = requestAnimationFrame(loop);
}

function init() {
  if (pendingRecord) saveName(); // reiniciar sin pulsar Guardar conserva el nombre escrito
  nameEntry.classList.add('hidden');
  overlayRecords.classList.add('hidden');
  maxCombo = 0;
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  singleReward = false;
  powerupPending = false;
  nextPowerupAt = POWERUP_EVERY;
  freezeMs = 0;
  powerupMsg = '';
  powerupMsgMs = 0;
  combo = 0;
  b2bReady = false;
  lastMoveRotate = false;
  popups = [];
  flashes = [];
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  ensureAudio(); // el navegador solo permite crear el audio tras una interacción
  if (e.target === nameInput) return; // escribiendo el nombre: no son teclas de juego
  if (!startScreen.classList.contains('hidden')) {
    // Pantalla de inicio: la partida aún no existe
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      e.preventDefault(); // evita que Enter/Space pulse además el botón enfocado
      startGame();
    } else if (e.code === 'KeyM') {
      toggleMute();
    }
    return;
  }
  if (e.code === 'KeyP') { togglePause(); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) { current.x--; lastMoveRotate = false; }
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) { current.x++; lastMoveRotate = false; }
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', () => {
  restartBtn.blur(); // evita que Space vuelva a pulsar el botón
  init();
});

function startGame() {
  startScreen.classList.add('hidden');
  playBtn.blur();
  init();
}

playBtn.addEventListener('click', startGame);

nameSaveBtn.addEventListener('click', () => {
  nameSaveBtn.blur();
  saveName();
});

nameInput.addEventListener('keydown', e => {
  if (e.code === 'Space' && e.repeat) e.preventDefault(); // Space mantenido tras la caída final
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    saveName();
  }
});

themeToggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(theme);
  try { localStorage.setItem('theme', theme); } catch (e) { /* ignorar */ }
  themeToggle.blur(); // evita que Space reactive el botón
  if (!board) return; // pantalla de inicio: aún no hay partida que redibujar
  draw();
  drawNext();
});

let savedTheme = 'dark';
try { if (localStorage.getItem('theme') === 'light') savedTheme = 'light'; } catch (e) { /* ignorar */ }
try { muted = localStorage.getItem('muted') === '1'; } catch (e) { /* ignorar */ }
applyTheme(savedTheme);

// La partida empieza desde la pantalla de inicio (botón Jugar, Enter o Space)
records = loadRecords();
renderRecords();
