/**
 * Keeps the reader still while anything is open over it. New popups are covered as long as
 * they match one of these; css/styles.css has the same list for the page's own scrollbar.
 */
const OPEN_POPUPS = '.modal-overlay.open, .verse-sheet.open, .onboarding-overlay.open, .menu-backdrop:not(.hidden)';
const POPUPS = '.modal-overlay, .verse-sheet, .onboarding-overlay, .layout-menu, .audio-repeat-menu, .listen-list';

/** Whether something inside the popup, at or around `target`, has more to scroll to. */
function scrollsInPopup(target) {
  const popup = target.closest?.(POPUPS);
  if (!popup) return false;
  for (let el = target; el; el = el === popup ? null : el.parentElement) {
    const tall = el.scrollHeight > el.clientHeight + 1;
    const wide = el.scrollWidth > el.clientWidth + 1;
    if (!tall && !wide) continue;
    const { overflowX, overflowY } = getComputedStyle(el);
    if ((tall && /auto|scroll/.test(overflowY)) || (wide && /auto|scroll/.test(overflowX))) return true;
  }
  return false;
}

export function initScrollLock() {
  const hold = (e) => {
    if (!e.cancelable || !document.querySelector(OPEN_POPUPS)) return;
    if (e.target.closest?.('input[type="range"]') || scrollsInPopup(e.target)) return;
    e.preventDefault();
  };
  // Also stops a finger that opened a popup by holding, and then kept moving
  document.addEventListener('touchmove', hold, { passive: false });
  document.addEventListener('wheel', hold, { passive: false });
}
