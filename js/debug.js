/**
 * Debugging mode: single-key shortcuts for comparing languages, layouts and themes quickly.
 * Phones and tablets, without a keyboard, get a floating button that switches the language: the rest is in the bottom bar.
 * Hidden and off for readers. 7 clicks or taps on the app's name in About turn it on or off;
 * Shift + H, or dragging the floating button onto the X at the bottom, turns it off too.
 */
import { desktopQuery, getState, mouseQuery, setDebugMode } from './store.js';
import { t } from './i18n.js';

const CLICKS = 7;
const CLICK_GAP = 1000; // ms; a longer pause starts the count again

const all = (selector) => [...document.querySelectorAll(selector)];
const isShown = (el) => getComputedStyle(el).display !== 'none';

/** Presses the button after the active one, the way a tap would. */
function pressNext(name, buttons) {
  if (buttons.length < 2) return `${name}: only one choice here`;
  const button = buttons[(buttons.findIndex((b) => b.classList.contains('active')) + 1) % buttons.length];
  button.click();
  const label = [button, ...button.querySelectorAll('*')]
    .filter(isShown)
    .flatMap((el) => [...el.childNodes])
    .find((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
  return `${name}: ${label ? label.data.trim() : ''}`;
}

// By the key's place, so that they also work with an Arabic keyboard
const SHORTCUTS = {
  KeyL: ['L', 'Language', () => pressNext('Language', all('#settings-modal [data-lang-choice]'))],
  KeyM: ['M', 'Layout', () => pressNext('Layout', all('.mode-segmented [data-setting-mode]')
    .filter((b) => isShown(b) && isShown(b.closest('.layout-choice'))))],
  KeyT: ['T', 'Theme', () => {
    document.querySelector('[data-auto-dark="off"]').click(); // so that each theme shows at once
    return pressNext('Theme', all('[data-theme-choice]'));
  }],
  KeyF: ['F', 'Arabic font', () => pressNext('Font', all('[data-arabic-font]'))],
  KeyC: ['C', 'Tajweed colors', () => {
    const toggle = document.querySelector('[data-tajweed-toggle]');
    if (toggle.disabled) return 'Tajweed colors: not available with this font';
    toggle.click();
    return `Tajweed colors: ${toggle.checked ? 'on' : 'off'}`;
  }],
  KeyS: ['S', 'Settings', () => {
    const isOpen = document.querySelector('#settings-modal.open');
    document.querySelector(isOpen ? '[data-close-modal="settings-modal"]' : '#btn-settings').click();
    return '';
  }],
  KeyH: ['H', 'Hide or show', () => {
    panelState.hidden = !panelState.hidden;
    updatePanel();
    return '';
  }],
};

/* ---------- The cheat sheet: a panel in the side margin that can be dragged anywhere ---------- */

// Kept for this browser tab, so a refresh does not move it or bring it back
const PANEL_KEY = 'pure-quran-debug-panel';
let panelState = { hidden: false, left: null, top: null };
try {
  panelState = { ...panelState, ...JSON.parse(sessionStorage.getItem(PANEL_KEY)) };
} catch { /* starts in its usual place */ }

const isOn = () => getState().debugMode && desktopQuery.matches;
let panel = null;

function buildPanel() {
  panel = document.createElement('div');
  panel.className = 'debug-panel';
  panel.dir = 'ltr';
  panel.lang = 'en';
  for (const [key, what] of [...Object.values(SHORTCUTS), ['Shift + H', 'Exit']]) {
    const row = document.createElement('div');
    const cap = document.createElement('kbd');
    cap.textContent = key;
    row.append(cap, what);
    panel.append(row);
  }
  document.body.append(panel);

  let grip = null; // where in the panel the pointer holds it
  panel.addEventListener('pointerdown', (e) => {
    const { left, top } = panel.getBoundingClientRect();
    grip = { x: e.clientX - left, y: e.clientY - top };
    panel.setPointerCapture(e.pointerId);
    e.stopPropagation();
  });
  panel.addEventListener('pointermove', (e) => {
    if (!grip) return;
    panelState.left = e.clientX - grip.x;
    panelState.top = e.clientY - grip.y;
    placePanel();
  });
  for (const type of ['pointerup', 'pointercancel']) {
    panel.addEventListener(type, () => {
      grip = null;
      sessionStorage.setItem(PANEL_KEY, JSON.stringify(panelState));
    });
  }
  // Menus stay open while the panel is moved
  panel.addEventListener('click', (e) => e.stopPropagation());
}

/** Where it was dragged to, kept on the screen; at first, halfway down the left margin. */
function placePanel() {
  const { offsetWidth: width, offsetHeight: height } = panel;
  const within = (value, max) => Math.max(8, Math.min(value, max - 8));
  panel.style.left = `${within(panelState.left ?? 12, window.innerWidth - width)}px`;
  panel.style.top = `${within(panelState.top ?? (window.innerHeight - height) / 2, window.innerHeight - height)}px`;
}

function updatePanel() {
  if (!panel) {
    if (!isOn()) return;
    buildPanel();
  }
  panel.classList.toggle('hidden', !isOn() || panelState.hidden);
  placePanel();
  sessionStorage.setItem(PANEL_KEY, JSON.stringify(panelState));
}

/* ---------- Without a keyboard: a button that switches the language and can be dragged anywhere ---------- */

const BUTTON_KEY = 'pure-quran-debug-button';
const DRAG_START = 8; // px; less is a tap
const EXIT_REACH = 64; // px between the finger and the middle of the X
let langButton = null;
let exitTarget = null; // the X, shown while the button is dragged
let buttonPlace = null; // { left, top } once it was dragged
try {
  buttonPlace = JSON.parse(sessionStorage.getItem(BUTTON_KEY));
} catch { /* starts in its usual place */ }

function isOverExit(e) {
  const { left, top, width, height } = exitTarget.getBoundingClientRect();
  return Math.hypot(e.clientX - (left + width / 2), e.clientY - (top + height / 2)) < EXIT_REACH;
}

function buildLangButton(onPress, onExit) {
  exitTarget = document.createElement('div');
  exitTarget.className = 'debug-exit-target';
  exitTarget.setAttribute('aria-hidden', 'true');
  exitTarget.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  document.body.append(exitTarget);


  langButton = document.createElement('button');
  langButton.type = 'button';
  langButton.className = 'debug-lang-button';
  langButton.setAttribute('aria-label', 'Switch language');
  // Names the language it switches to
  langButton.innerHTML = '<span class="to-ar" lang="ar">ع</span><span class="to-en" lang="en">EN</span>';
  document.body.append(langButton);

  let grip = null;
  let isDragged = false;
  const markExit = (isNear) => {
    exitTarget.classList.toggle('is-near', isNear);
    langButton.classList.toggle('is-leaving', isNear);
  };
  langButton.addEventListener('pointerdown', (e) => {
    const { left, top } = langButton.getBoundingClientRect();
    grip = { x: e.clientX - left, y: e.clientY - top, startX: e.clientX, startY: e.clientY };
    isDragged = false;
    langButton.setPointerCapture(e.pointerId);
    e.stopPropagation(); // what is open stays open
  });
  langButton.addEventListener('pointermove', (e) => {
    if (!grip) return;
    isDragged ||= Math.hypot(e.clientX - grip.startX, e.clientY - grip.startY) > DRAG_START;
    if (!isDragged) return;
    buttonPlace = { left: e.clientX - grip.x, top: e.clientY - grip.y };
    placeLangButton();
    exitTarget.classList.add('is-shown');
    markExit(isOverExit(e));
  });
  for (const type of ['pointerup', 'pointercancel']) {
    langButton.addEventListener(type, (e) => {
      if (!grip) return;
      grip = null;
      const isLeaving = isDragged && type === 'pointerup' && isOverExit(e);
      exitTarget.classList.remove('is-shown');
      markExit(false);
      if (isLeaving) {
        buttonPlace = null; // back in its usual place next time
        sessionStorage.removeItem(BUTTON_KEY);
        onExit();
      } else if (isDragged) sessionStorage.setItem(BUTTON_KEY, JSON.stringify(buttonPlace));
    });
  }
  langButton.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!isDragged) onPress();
    isDragged = false;
  });
}

/** Where it was dragged to, kept on the screen and clear of the status bar; at first, halfway down the right edge. */
function placeLangButton() {
  const { offsetWidth: width, offsetHeight: height } = langButton;
  const within = (value, min, max) => Math.max(min, Math.min(value, max));
  const left = buttonPlace?.left ?? window.innerWidth;
  const top = buttonPlace?.top ?? (window.innerHeight - height) / 2;
  langButton.style.left = `${within(left, 8, window.innerWidth - width - 8)}px`;
  langButton.style.top = `${within(top, 48, window.innerHeight - height - 24)}px`;
}

function updateLangButton(onPress, onExit) {
  const isShownHere = getState().debugMode && !mouseQuery.matches;
  if (!langButton) {
    if (!isShownHere) return;
    buildLangButton(onPress, onExit);
  }
  langButton.classList.toggle('hidden', !isShownHere);
  if (isShownHere) placeLangButton();
}

/* ---------- What a shortcut did, for a moment at the top ---------- */

let note = null;
let noteTimer = null;

function showNote(text) {
  if (!text) return;
  if (!note) {
    note = document.createElement('div');
    note.className = 'debug-note';
    note.dir = 'ltr';
    document.body.append(note);
  }
  note.textContent = text;
  note.classList.remove('hidden');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => note.classList.add('hidden'), 1500);
}

/** `syncSettings` marks the current choices in Settings, which the shortcuts step on from. */
export function initDebugMode({ onToast, syncSettings }) {
  /** Settings goes back to its top when it is synced; comparing needs the same place. */
  const run = ([, , action]) => {
    const settings = document.getElementById('settings-modal-body');
    const place = settings.scrollTop;
    syncSettings();
    const result = action();
    settings.scrollTop = place;
    return result;
  };
  const switchLanguage = () => run(SHORTCUTS.KeyL);
  const update = () => {
    updatePanel();
    updateLangButton(switchLanguage, exit);
  };
  const exit = () => {
    setDebugMode(false);
    update();
    onToast(t('toastDebugOff'));
  };

  let clicks = 0;
  let lastClick = 0;
  document.getElementById('about-app-name').addEventListener('click', (e) => {
    if (mouseQuery.matches && !desktopQuery.matches) return; // a small window, without room for the list
    clicks = e.timeStamp - lastClick > CLICK_GAP ? 1 : clicks + 1;
    lastClick = e.timeStamp;
    if (clicks < CLICKS) return;
    clicks = 0;
    setDebugMode(!getState().debugMode);
    panelState.hidden = false;
    update();
    const onText = desktopQuery.matches ? 'toastDebugOn' : 'toastDebugOnTouch';
    onToast(t(getState().debugMode ? onText : 'toastDebugOff'));
  });

  document.addEventListener('keydown', (e) => {
    if (!isOn() || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.target.closest('textarea, select, input:not([type="range"], [type="checkbox"])')) return;
    if (document.querySelector('.onboarding-overlay.open')) return;
    if (e.shiftKey && e.code === 'KeyH') {
      e.preventDefault();
      exit();
      return;
    }
    const shortcut = SHORTCUTS[e.code];
    if (!shortcut) return;
    e.preventDefault();
    showNote(run(shortcut));
  });

  update();
  desktopQuery.addEventListener('change', update);
  mouseQuery.addEventListener('change', update);
  window.addEventListener('resize', () => {
    if (panel) placePanel();
    updateLangButton(switchLanguage, exit);
  });
}
