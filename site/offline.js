// Lets the app open without internet: sw.js keeps a copy of its files in the browser.
// Not on localhost, where a kept copy would hide changes made while developing.
export function workOffline() {
  if (!('serviceWorker' in navigator) || window.location.hostname === 'localhost') return;
  const wasOffline = Boolean(navigator.serviceWorker.controller);
  let touched = false;
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, () => { touched = true; }, { capture: true, once: true });
  }
  // A new version has arrived. Show it now if she has not started yet, otherwise next time.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (wasOffline && !touched) window.location.reload();
  });
  navigator.serviceWorker.register('sw.js').catch(() => {
    // Blocked: the app still works with a connection.
  });
}
