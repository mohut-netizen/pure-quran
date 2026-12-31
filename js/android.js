/** What only Android needs. Other devices never load this file. */

/**
 * Android's Back closes what is open, one thing at a time, before it leaves the app.
 * `isOpen` says whether there is something to close, and `closeTop` closes the topmost.
 */
function initBack({ isOpen, closeTop }) {
  if (!('CloseWatcher' in window)) return;
  let watcher = null;
  const sync = () => {
    if (isOpen() && !watcher) {
      watcher = new CloseWatcher();
      watcher.onclose = () => {
        watcher = null;
        closeTop();
        setTimeout(sync); // there may be more below it
      };
    } else if (!isOpen() && watcher) {
      watcher.destroy();
      watcher = null;
    }
  };
  // On a keyboard, Escape is handled in app.js
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') e.preventDefault();
  });
  // Windows open and close by their classes; clicks cover pages within a window
  const observer = new MutationObserver(sync);
  document
    .querySelectorAll('body, .modal-overlay, #onboarding-overlay, #verse-sheet, #sheet-more-menu, #layout-menu, #audio-repeat-menu, .word-peek')
    .forEach((el) => observer.observe(el, { attributes: true, attributeFilter: ['class'] }));
  document.addEventListener('click', () => setTimeout(sync));
  sync();
}

/** The installed app fills the whole screen in Focus Mode, which hides Android's own bars. */
function initFullScreenFocus({ isWindowOpen, closeTop }) {
  const body = document.body;
  const installed = window.matchMedia('(display-mode: standalone)');
  let isFocused = body.classList.contains('chrome-hidden');
  let isLeaving = false; // leaving full screen was asked for here, not by Back

  const leave = () => {
    if (!document.fullscreenElement) return;
    isLeaving = true;
    document.exitFullscreen().catch(() => {});
  };

  new MutationObserver(() => {
    const isHidden = body.classList.contains('chrome-hidden');
    if (isHidden === isFocused) return;
    isFocused = isHidden;
    // Refused when it doesn't follow a tap, as when the phone is turned; the bars then stay
    if (!isHidden) leave();
    else if (installed.matches) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }).observe(body, { attributes: true, attributeFilter: ['class'] });

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      isLeaving = false;
      if (!isFocused) leave(); // the bars were shown again before it was ready
      return;
    }
    const wasBack = !isLeaving && !document.hidden;
    isLeaving = false;
    if (!wasBack) return;
    if (isWindowOpen()) closeTop();
    else body.classList.remove('chrome-hidden');
  });

  // The keyboard covers what is being typed in full screen
  document.addEventListener('focusin', (e) => {
    if (e.target.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="range"])')) leave();
  });
}

export function initAndroid(controls) {
  initBack(controls);
  initFullScreenFocus(controls);
}
