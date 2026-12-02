// Keyboard and mouse input: letter keys and clicks are queued as actions the main loop
// reads once a frame, so a key pressed between frames is never lost.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_HINT = 8;
export const ACTION_BACKSPACE = 16;
export const ACTION_SUBMIT = 32;

/** Create input handling on `canvas`; `onLetter` fires for each A–Z key, `onClick` for clicks. */
export function createInput(canvas, onLetter, onClick) {
  const queue = [];
  let actions = 0;

  function enqueue(action) {
    actions |= action;
    queue.push(action);
  }

  function keyDown(event) {
    if (event.repeat) return;
    const key = event.key;
    if (key.length === 1 && key >= 'a' && key <= 'z') {
      onLetter(key.toUpperCase());
      event.preventDefault();
      return;
    }
    if (key.length === 1 && key >= 'A' && key <= 'Z') {
      onLetter(key);
      event.preventDefault();
      return;
    }
    if (key === ' ' || key === 'Enter') {
      enqueue(key === ' ' ? ACTION_CONFIRM : ACTION_SUBMIT);
      event.preventDefault();
    } else if (key === 'Backspace') {
      enqueue(ACTION_BACKSPACE);
      event.preventDefault();
    } else if (key === 'p' || key === 'P' || key === 'Escape') {
      enqueue(ACTION_PAUSE);
    } else if (key === 'm' || key === 'M') {
      enqueue(ACTION_MUTE);
    } else if (key === 'h' || key === 'H') {
      enqueue(ACTION_HINT);
    }
  }

  function click(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    onClick((event.clientX - rect.left) * scaleX, (event.clientY - rect.top) * scaleY);
  }

  window.addEventListener('keydown', keyDown);
  canvas.addEventListener('pointerdown', click);

  return {
    /** The actions queued since the last read, then cleared. */
    takeActions() {
      const taken = actions;
      actions = 0;
      queue.length = 0;
      return taken;
    },
  };
}
