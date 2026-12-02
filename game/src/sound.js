// Tiny sound effects, synthesised with WebAudio — no audio files, no network. The audio
// context is created on the first user gesture (browsers block sound before one), and every
// effect is a short oscillator envelope.

/** Create the sound player; call `unlock()` from a user gesture, then the play methods. */
export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  /** A short tone: `frequency` in Hz, `seconds` long, `type` an oscillator shape. */
  function tone(frequency, seconds, type, volume, when = 0) {
    if (muted) return;
    const audio = ensure();
    if (audio === null) return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const start = audio.currentTime + when;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  return {
    get muted() {
      return muted;
    },
    /** Create (or resume) the audio context: call from a key press or click. */
    unlock() {
      ensure();
    },
    /** Flip the mute flag; returns the new state. */
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** A caught tile: a bright blip, higher when the catch was above the gold line. */
    catch(gold) {
      tone(gold ? 880 : 620, 0.09, 'sine', 0.16);
    },
    /** A burst word: a rising three-note chime. */
    word() {
      tone(523, 0.12, 'triangle', 0.2);
      tone(659, 0.12, 'triangle', 0.2, 0.07);
      tone(784, 0.2, 'triangle', 0.22, 0.14);
    },
    /** A dud word: a low buzz. */
    dud() {
      tone(160, 0.18, 'sawtooth', 0.1);
      tone(110, 0.22, 'sawtooth', 0.1, 0.08);
    },
    /** A tile hitting the floor: a dull thud. */
    ground() {
      tone(90, 0.25, 'sine', 0.25);
    },
    /** A level up: a quick fanfare. */
    level() {
      tone(440, 0.1, 'triangle', 0.18);
      tone(554, 0.1, 'triangle', 0.18, 0.08);
      tone(659, 0.1, 'triangle', 0.18, 0.16);
      tone(880, 0.22, 'triangle', 0.2, 0.24);
    },
    /** A button click. */
    click() {
      tone(700, 0.05, 'sine', 0.12);
    },
  };
}
