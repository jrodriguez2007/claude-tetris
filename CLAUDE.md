# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vanilla JS Tetris clone on HTML5 Canvas: `index.html` + `style.css` + `game.js`. No dependencies, no `package.json`, no bundler, no linter, no test suite. The README and in-game UI text are in Spanish; keep user-facing strings in Spanish.

## Running

Open `index.html` directly, or serve the directory statically (preferred):

```bash
python -m http.server 8000   # then http://localhost:8000
npx serve .
```

There is nothing to build or test; verify changes by playing in the browser.

## Architecture (`game.js`)

- Classic script (not a module) with `'use strict'`. All game state lives in module-level `let` globals (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `lastTime`, `dropAccum`, `dropInterval`, `animId`). `init()` resets all of them and is also the restart handler.
- **Board**: `ROWS × COLS` matrix; `0` = empty, `1–12` = piece type (1–7 standard, 8–10 pentominoes +/U/Y, 11 single 1×1, 12 hollow 3×3, 18 wildcard). Types 13–17 are power-ups and never stay on the board, which doubles as the index into `COLORS` and `PIECES` (index 0 of both is `null`). Piece shapes store their type number in filled cells, so merged cells carry their color.
- **Piece generation**: `randomType()` picks hollow (`HOLLOW_CHANCE`), a pentomino (`PENTOMINO_CHANCE`) or a standard piece. A Tetris in `clearLines()` sets `singleReward`; `spawn()` then makes the *new* `next` a single (the already-previewed piece is kept). Every shape must fit the 4×4 preview.
- **Power-ups**: every `POWERUP_EVERY` lines `clearLines()` sets `powerupPending`; `spawn()` queues a random 1×1 power-up into `next` (after a pending single). `lockPiece()` calls `applyPowerup()` instead of `merge()`. Bomb/Ray area comes from `powerupArea()` (also drawn as a preview); Ray has `piece.dir` (`'row'`/`'col'`), toggled by `tryRotate`. Dye turns a color into `WILD_TYPE`; `rowComplete()` lets each wildcard cover one empty cell in its row. Freeze sets `freezeMs`, during which `loop` doesn't accumulate `dropAccum`.
- **Pieces**: `{ type, shape, x, y }` with square-ish matrices; rotation is `rotateCW` (transpose + reverse) and `tryRotate` tries horizontal kicks `[0, -1, 1, -2, 2]`. Only clockwise rotation exists.
- **Collision**: `collide(shape, ox, oy)` is the single source of truth for movement, rotation, ghost projection (`ghostY`), gravity, and game-over detection (spawn collision in `spawn()`). Cells with `y < 0` are allowed.
- **Lock pipeline**: `lockPiece()` → `merge()` → `clearLines()` (updates score/lines/level/`dropInterval`) → `spawn()` (promotes `next`, may call `endGame()`).
- **Loop**: `requestAnimationFrame`-based `loop(ts)` accumulates `dt` into `dropAccum` and applies gravity when it exceeds `dropInterval`, then redraws everything. Pause/game-over stop it via `cancelAnimationFrame(animId)`.
- **Pause menu**: `P`/`Escape` call `togglePause()` → `openPauseMenu()` / `resumeGame()`, which show/hide `#pause-menu` (separate from `#overlay`, which is only for game over). Options: Reanudar, Reiniciar (`init()` + `lockInput()`), Ver controles (`setControlsVisible`), Nivel inicial `<select>` (1–`MAX_START_LEVEL`, `setStartLevel` persists `startLevel` in `localStorage`; applied only on the next `init()`, which copies it to `baseLevel`). While paused, keydown ignores game keys (↑/↓ move focus via `focusMenuItem`). On resume `hidePauseMenu()` blurs the focused button (so Space doesn't re-trigger it) and `lockInput()` sets `inputLockUntil` (`RESUME_LOCK_MS`) and `ignoreRepeat` (drops `e.repeat` events until a fresh keypress).
- **Speed/scoring**: level = `max(baseLevel, floor(lines / 10) + 1)`; `dropInterval = levelInterval(level)` = `max(100, 1000 - (level - 1) * 90)`; soft drop +1/row, hard drop +2/cell. `clearLines()` only removes rows and returns the count; all line-clear scoring lives in `scoreClear(cleared, tspin, powerup)`, called from `lockPiece()`: base is `LINE_SCORES` or `TSPIN_SCORES` (T-spin = `detectTSpin()` before `merge()`: T piece, `lastMoveRotate`, 3-corner rule), ×`B2B_FACTOR` if `b2bReady`, × level × combo multiplier (`combo`, capped at `MAX_COMBO_MULT`), plus `PERFECT_CLEAR_SCORES` if the board ends empty. Any successful move/fall resets `lastMoveRotate`. A non-clearing lock resets `combo` unless it was a power-up.
- **Effects**: `popups`/`flashes` are drawn by `drawEffects()` at the end of `draw()` and aged in `loop` via `updateEffects(dt)`; `shakeBoard()` toggles the CSS `.shake` class. Sound is Web Audio synthesized in `playSound()`; the `AudioContext` is created lazily on the first keydown (`ensureAudio`), `M` toggles `muted` (persisted in `localStorage`).

## Gotchas

- Canvas sizes in `index.html` are coupled to constants in `game.js`: `#board` must be `COLS × BLOCK` by `ROWS × BLOCK` (300×600), and `#next-canvas` (120×120) assumes a 4×4 preview grid at 30px (`drawNext`).
- `endGame()` can be reached from inside `loop()` (gravity → `lockPiece` → `spawn`). At that point the `cancelAnimationFrame` in `endGame` is a no-op (the current frame already fired), so `loop` itself checks `gameOver` before re-requesting a frame, and bails out at the top if `gameOver`/`paused`. Keep both guards when changing loop/game-over flow.
- Pause uses `#pause-menu`, not `#overlay`; `init()` hides both (Reiniciar from the menu goes through `init()`). Any new path that sets `paused = false` must also call `hidePauseMenu()`.

## CI

- `.github/workflows/claude-issue-triage.yml`: on issue opened, or edited (title/body only), Claude reads the issue + code and writes `.triage/triage.json`; a `github-script` step then applies labels (one type, `area: *`, one `priority: *`, only labels that exist in the repo) and upserts a single Spanish diagnosis comment marked `<!-- claude-issue-triage -->`.
- `claude.yml` responds to `@claude` mentions; `claude-code-review.yml` reviews PRs. All use the `CLAUDE_CODE_OAUTH_TOKEN` secret.
