// A soft click for every click on the page, made by the browser itself, so there is no audio file.
const LENGTH = 0.05; // seconds
const VOLUME = 0.12; // of 1
const SAME_CLICK_MS = 50;

let audio = null;
let last = -Infinity;

function play() {
  // Created on her first click, because Chrome allows no sound before one.
  audio ??= new AudioContext({ latencyHint: 'interactive' });
  if (audio.state === 'suspended') audio.resume();
  const start = audio.currentTime;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.setValueAtTime(900, start);
  tone.frequency.exponentialRampToValueAtTime(350, start + LENGTH);
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(VOLUME, start + 0.004);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + LENGTH);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(start + LENGTH);
}

/** `isOn` is asked on every click, so her choice works at once. */
export function playClicks(isOn) {
  // On window, so it also hears clicks that main.js ignores just after a save.
  window.addEventListener('click', (event) => {
    // Clicking a label also clicks its field: that is one click to her.
    if (!event.isTrusted || event.timeStamp - last < SAME_CLICK_MS) return;
    last = event.timeStamp;
    if (!isOn()) return;
    try {
      play();
    } catch {
      // No sound on this computer. Everything else still works.
    }
  }, true);
}
