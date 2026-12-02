// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title (also the how-to-play screen), play, paused and game over.
//
// ?seed=N fixes the falling pattern. ?shot=start|play|combo|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GROUND, EVENT_LEVEL, EVENT_OVER, EVENT_WORD, EVENT_DUD } from './world.js';
import { ACTION_BACKSPACE, ACTION_CONFIRM, ACTION_HINT, ACTION_MUTE, ACTION_PAUSE, ACTION_SUBMIT, createInput } from './input.js';
import { BUTTONS, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

/** Size the canvas to the window (the renderer letterboxes the 1280x720 field inside it). */
function fitCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** A point in canvas pixels, converted to the field's logical 1280x720 coordinates. */
function toField(x, y) {
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const offsetX = (canvas.width - FIELD.width * scale) / 2;
  const offsetY = (canvas.height - FIELD.height * scale) / 2;
  return { x: (x - offsetX) / scale, y: (y - offsetY) / scale };
}

function inside(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.click();
    announce(`Playing. 5 lives. Type letters to catch tiles, Enter bursts your word.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  /** A letter key: catch the lowest falling tile with that letter. */
  function onLetter(letter) {
    if (screen !== SCREEN_PLAY) return;
    sound.unlock();
    if (world.catchLetter(letter)) {
      const slot = world.state.tray[world.state.tray.length - 1];
      sound.catch(slot !== undefined && slot.gold);
    }
  }

  /** A click: buttons first, then a falling tile, then a tray letter. */
  function onClick(rawX, rawY) {
    const point = toField(rawX, rawY);
    sound.unlock();
    if (inside(point, BUTTONS.sound)) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
      return;
    }
    if (screen === SCREEN_TITLE) {
      if (inside(point, BUTTONS.start)) startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (inside(point, BUTTONS.again)) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (inside(point, BUTTONS.pause)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    // A falling tile: catch that exact tile.
    for (const tile of world.state.tiles) {
      if (point.x >= tile.x && point.x <= tile.x + 62 && point.y >= tile.y && point.y <= tile.y + 62) {
        if (world.catchTile(tile.id)) sound.catch(world.state.tray[world.state.tray.length - 1]?.gold ?? false);
        return;
      }
    }
    // A tray letter: drop it back out of the word.
    const trayY = 624;
    if (point.y >= trayY && point.y <= trayY + 72) {
      const slotW = 54;
      const totalW = world.state.tray.length * slotW;
      const startX = FIELD.width / 2 - totalW / 2;
      const index = Math.floor((point.x - startX) / slotW);
      if (index >= 0 && index < world.state.tray.length) world.removeAt(index);
    }
  }

  const input = createInput(canvas, onLetter, onClick);

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_SUBMIT) {
      const events = world.submitWord();
      if (events & EVENT_WORD) sound.word();
      else if (events & EVENT_DUD) sound.dud();
    } else if (actions & ACTION_BACKSPACE) {
      world.removeLast();
    } else if (actions & ACTION_HINT) {
      world.hint();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: letters rain behind the how-to-play panel, never costing a life.
      world.step(STEP, true);
      return;
    }
    const events = world.step(STEP, false);
    if (events & EVENT_GROUND) sound.ground();
    if (events & EVENT_LEVEL) sound.level();
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_GROUND) announce(`${world.state.lives} ${world.state.lives === 1 ? 'life' : 'lives'} left.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, sound.muted);
  }

  // Leaving the tab pauses a running game rather than letting letters fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Word Cascade. Press Space or click Start to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
