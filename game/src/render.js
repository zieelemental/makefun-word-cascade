// The painter: everything the player sees is drawn on one canvas, from the world's state.
// The title screen is also the how-to-play screen, so its rules, controls and twist are the
// first thing a screenshot shows.

import { COLUMNS, FIELD, LIVES, MIN_WORD, TILE, PALETTE, FONT } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Button rectangles, in logical pixels, so input can test clicks against them. */
export const BUTTONS = {
  start: { x: 490, y: 592, w: 300, h: 64 },
  again: { x: 490, y: 560, w: 300, h: 64 },
  sound: { x: 1212, y: 12, w: 56, h: 40 },
  pause: { x: 1148, y: 12, w: 56, h: 40 },
};

const FIELD_LEFT = 40;
const COLUMN_WIDTH = (FIELD.width - FIELD_LEFT * 2) / COLUMNS;

/** Round-rectangle path helper (older canvas APIs have no roundRect). */
function roundRect(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, colour, align = 'center', weight = '700') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

function button(ctx, rect, label, sublabel) {
  ctx.fillStyle = PALETTE.button;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  text(ctx, label, rect.x + rect.w / 2, rect.y + (sublabel ? rect.h / 2 - 10 : rect.h / 2), 26, PALETTE.buttonInk);
  if (sublabel) text(ctx, sublabel, rect.x + rect.w / 2, rect.y + rect.h / 2 + 18, 13, PALETTE.buttonInk, 'center', '600');
}

function hearts(ctx, lives, x, y) {
  for (let index = 0; index < LIVES; index += 1) {
    const heart = index < lives ? '♥' : '♡';
    text(ctx, heart, x + index * 30, y, 26, index < lives ? PALETTE.heart : PALETTE.muted);
  }
}

/** One falling letter tile. */
function drawTile(ctx, tile, now) {
  const bob = Math.sin(now / 300 + tile.id) * 1.5;
  const y = tile.y + bob;
  const gold = tile.y + TILE.size / 2 < FIELD.goldLineY;
  ctx.save();
  if (tile.hinted) {
    ctx.shadowColor = PALETTE.accent;
    ctx.shadowBlur = 18;
  }
  ctx.fillStyle = tile.hinted ? PALETTE.tileGold : PALETTE.tile;
  roundRect(ctx, tile.x, y, TILE.size, TILE.size, 12);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = gold ? PALETTE.accent : '#c9b8f0';
  ctx.lineWidth = gold ? 3 : 2;
  roundRect(ctx, tile.x, y, TILE.size, TILE.size, 12);
  ctx.stroke();
  text(ctx, tile.letter, tile.x + TILE.size / 2, y + TILE.size / 2 - 4, 34, PALETTE.tileInk);
  text(ctx, String(tile.value), tile.x + TILE.size - 12, y + TILE.size - 12, 12, gold ? '#8a6d00' : '#6b5b9e', 'center', '700');
  if (gold) text(ctx, '★', tile.x + 13, y + 13, 13, '#b8860b');
}

/** The playfield: sky, columns, gold line, ground, tiles, particles, floaters. */
function drawField(ctx, state, now) {
  const sky = ctx.createLinearGradient(0, FIELD.hudHeight, 0, FIELD.groundY);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, FIELD.hudHeight, FIELD.width, FIELD.groundY - FIELD.hudHeight);

  // Column guides.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let column = 0; column <= COLUMNS; column += 1) {
    const x = FIELD_LEFT + column * COLUMN_WIDTH;
    ctx.beginPath();
    ctx.moveTo(x, FIELD.hudHeight);
    ctx.lineTo(x, FIELD.groundY);
    ctx.stroke();
  }

  // The gold line: catch a letter above it for double points.
  ctx.save();
  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = PALETTE.goldLine;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, FIELD.goldLineY);
  ctx.lineTo(FIELD.width, FIELD.goldLineY);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(242,201,76,0.06)';
  ctx.fillRect(0, FIELD.hudHeight, FIELD.width, FIELD.goldLineY - FIELD.hudHeight);
  text(ctx, '★ GOLD LINE — catch above it for DOUBLE points ★', FIELD.width / 2, FIELD.goldLineY - 18, 15, PALETTE.accent, 'center', '700');

  // Ground.
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, FIELD.groundY, FIELD.width, 4);
  ctx.fillStyle = '#241a3d';
  ctx.fillRect(0, FIELD.groundY + 4, FIELD.width, FIELD.height - FIELD.groundY - 4);

  // Tiles and particles stay inside the field: a tile spawning at the top never paints
  // over the HUD.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, FIELD.hudHeight, FIELD.width, FIELD.groundY - FIELD.hudHeight);
  ctx.clip();
  for (const tile of state.tiles) drawTile(ctx, tile, now);

  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - particle.age / particle.life);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  for (const floater of state.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - floater.age / floater.life);
    text(ctx, floater.text, floater.x, floater.y, 34, floater.colour);
  }
  ctx.globalAlpha = 1;
}

/** The top bar: score, lives, level, combo and the sound / pause buttons. */
function drawHud(ctx, state, best, muted, screen) {
  ctx.fillStyle = '#100b1c';
  ctx.fillRect(0, 0, FIELD.width, FIELD.hudHeight);
  text(ctx, 'WORD CASCADE', 24, 33, 26, PALETTE.text, 'left');
  text(ctx, `SCORE  ${state.score}`, 330, 33, 24, PALETTE.accent, 'left');
  text(ctx, `BEST  ${Math.max(best, state.score)}`, 560, 33, 18, PALETTE.muted, 'left');
  text(ctx, `LEVEL ${state.level}`, 700, 33, 20, PALETTE.text, 'left');
  hearts(ctx, state.lives, 830, 33);
  if (state.combo >= 2) {
    const mult = (1 + 0.25 * (state.combo - 1)).toFixed(2).replace(/\.?0+$/, '');
    text(ctx, `🔥 COMBO ×${mult}`, 1136, 33, 18, PALETTE.combo, 'right');
  }
  text(ctx, muted ? '🔇' : '🔊', BUTTONS.sound.x + 28, 33, 22, PALETTE.text);
  if (screen === SCREEN_PLAY) text(ctx, 'II', BUTTONS.pause.x + 28, 33, 20, PALETTE.text);
}

/** The word tray at the bottom, with the letters caught so far and the Enter hint. */
function drawTray(ctx, state) {
  const trayY = FIELD.groundY + 4;
  const trayH = FIELD.height - trayY;
  ctx.fillStyle = PALETTE.tray;
  ctx.fillRect(0, trayY, FIELD.width, trayH);
  const word = state.tray.map((slot) => slot.letter).join('');
  const shakeX = state.shake > 0 ? Math.sin(state.shake * 60) * 6 : 0;
  if (state.tray.length === 0) {
    text(ctx, 'Type letters to catch tiles — then press ENTER to burst your word', FIELD.width / 2, trayY + trayH / 2, 20, PALETTE.muted, 'center', '600');
  } else {
    const slotW = 54;
    const totalW = state.tray.length * slotW;
    let x = FIELD.width / 2 - totalW / 2 + shakeX;
    for (const slot of state.tray) {
      ctx.fillStyle = slot.gold ? PALETTE.tileGold : PALETTE.tile;
      roundRect(ctx, x + 3, trayY + 16, slotW - 6, 56, 10);
      ctx.fill();
      text(ctx, slot.letter, x + slotW / 2, trayY + 42, 32, PALETTE.tileInk);
      text(ctx, String(slot.value * (slot.gold ? 2 : 1)), x + slotW - 12, trayY + 60, 12, '#6b5b9e', 'center', '700');
      x += slotW;
    }
    const hint = word.length >= MIN_WORD ? '— press ENTER to burst it!' : `— ${MIN_WORD - word.length} more letter${MIN_WORD - word.length === 1 ? '' : 's'} to burst`;
    text(ctx, hint, FIELD.width / 2, trayY + trayH - 12, 15, word.length >= MIN_WORD ? PALETTE.good : PALETTE.muted, 'center', '600');
  }
  if (state.feedback.text) {
    const alpha = Math.max(0, 1 - state.feedback.age / state.feedback.life);
    ctx.globalAlpha = Math.min(1, alpha * 2);
    const colour = state.feedback.kind === 'good' ? PALETTE.good : state.feedback.kind === 'hint' ? PALETTE.accent : PALETTE.bad;
    text(ctx, state.feedback.text, FIELD.width / 2, FIELD.groundY - 34, 22, colour);
    ctx.globalAlpha = 1;
  }
}

/** The title / how-to-play screen: rules, controls and the twist, all on one screen. */
function drawTitle(ctx, state, best, now) {
  drawField(ctx, state, now);
  ctx.fillStyle = 'rgba(16,11,28,0.72)';
  ctx.fillRect(0, FIELD.hudHeight, FIELD.width, FIELD.groundY - FIELD.hudHeight);

  text(ctx, 'WORD CASCADE', FIELD.width / 2, 128, 64, PALETTE.text);
  text(ctx, 'Letters rain down. Catch them. Spell words. Don’t let them hit the floor.', FIELD.width / 2, 172, 21, PALETTE.accent, 'center', '600');

  panel(ctx, 150, 200, 480, 250);
  text(ctx, 'HOW TO PLAY', 390, 228, 22, PALETTE.accent, 'center');
  const rules = [
    '1 · TYPE a letter (or CLICK a tile) to catch',
    '      the lowest tile with that letter.',
    '2 · Spell a real word of 3+ letters, then',
    '      press ENTER — the word bursts for points.',
    '3 · BACKSPACE drops the last letter. H shows',
    '      a hint. A tile that hits the floor costs ♥.',
    '      You have 5 hearts. Rain gets faster!',
  ];
  rules.forEach((line, index) => text(ctx, line, 175, 262 + index * 26, 17, PALETTE.text, 'left', '600'));

  panel(ctx, 650, 200, 480, 250);
  text(ctx, 'THE TWIST', 890, 228, 22, PALETTE.accent, 'center');
  const twist = [
    '★ GOLD LINE: a letter caught above the',
    '   gold line scores DOUBLE points.',
    '× WORD LENGTH: 3 letters ×1, 4 letters ×2,',
    '   5 letters ×3 … 8 letters ×6!',
    '🔥 COMBO: chain words without dropping',
    '   a tile and your multiplier keeps growing.',
    '◆ RARE LETTERS (J · Q · X · Z) are worth 8–10.',
  ];
  twist.forEach((line, index) => text(ctx, line, 675, 262 + index * 26, 17, PALETTE.text, 'left', '600'));

  text(ctx, 'KEYS:  A–Z catch  ·  ENTER burst word  ·  BACKSPACE undo  ·  H hint  ·  P pause  ·  M sound', FIELD.width / 2, 486, 18, PALETTE.muted, 'center', '600');
  text(ctx, 'MOUSE: click a tile to catch it · click a tray letter to drop it', FIELD.width / 2, 514, 18, PALETTE.muted, 'center', '600');
  if (best > 0) text(ctx, `BEST SCORE: ${best}`, FIELD.width / 2, 552, 20, PALETTE.accent, 'center', '700');
  button(ctx, BUTTONS.start, '▶  START PLAYING', 'or press SPACE');
}

/** The game-over screen: final score, best, and the round's word stats. */
function drawOver(ctx, state, best) {
  // A solid backdrop: no HUD, tray or falling tile shows through behind the panel.
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  text(ctx, 'GAME OVER', FIELD.width / 2, 150, 64, PALETTE.bad);
  text(ctx, 'The rain got the better of you — but what a cascade!', FIELD.width / 2, 200, 21, PALETTE.muted, 'center', '600');

  panel(ctx, 280, 240, 720, 220);
  text(ctx, `FINAL SCORE`, 640, 272, 20, PALETTE.muted, 'center', '700');
  text(ctx, `${state.score}`, 640, 322, 56, PALETTE.accent);
  text(ctx, `BEST  ${Math.max(best, state.score)}`, 640, 368, 20, PALETTE.text, 'center', '700');
  const accuracy = state.submits === 0 ? 0 : Math.round((state.validSubmits / state.submits) * 100);
  text(ctx, `Words burst: ${state.wordsFormed}     Longest word: ${state.longestWord || '—'}     Best combo: ×${state.bestCombo}`, 640, 410, 18, PALETTE.text, 'center', '600');
  text(ctx, `Word accuracy: ${accuracy}%     Level reached: ${state.level}     Time in the rain: ${Math.round(state.elapsed)}s`, 640, 438, 18, PALETTE.muted, 'center', '600');

  button(ctx, BUTTONS.again, '↻  PLAY AGAIN', 'or press SPACE');
  text(ctx, 'Tip: catch letters above the gold line and spell long words — 8 letters pays ×6!', FIELD.width / 2, 664, 17, PALETTE.muted, 'center', '600');
}

/** The pause veil over a running game. */
function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(16,11,28,0.7)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  text(ctx, 'PAUSED', FIELD.width / 2, 330, 56, PALETTE.text);
  text(ctx, 'Press P or click to keep playing', FIELD.width / 2, 380, 20, PALETTE.muted, 'center', '600');
}

/** Create a renderer bound to `canvas`; it scales the 1280x720 field to the window. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    draw(state, screen, best, muted) {
      const now = performance.now();
      const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
      ctx.setTransform(scale, 0, 0, scale, (canvas.width - FIELD.width * scale) / 2, (canvas.height - FIELD.height * scale) / 2);
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(-100, -100, FIELD.width + 200, FIELD.height + 200);
      if (screen === SCREEN_TITLE) {
        drawTitle(ctx, state, best, now);
      } else {
        drawField(ctx, state, now);
        drawHud(ctx, state, best, muted, screen);
        drawTray(ctx, state);
        if (screen === SCREEN_OVER) drawOver(ctx, state, best);
        else if (screen === SCREEN_PAUSED) drawPaused(ctx);
      }
      if (state.flash > 0) {
        ctx.fillStyle = `rgba(255,60,60,${Math.min(0.22, state.flash)})`;
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}
