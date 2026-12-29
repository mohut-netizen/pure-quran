// The 1441H print's own lettering: one color font per page, in which every word is a single
// shape drawn for its line. Loaded from Quran.com, and kept offline by the service worker.
import { desktopQuery, getState } from './store.js';

const FONT_BASE = 'https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/woff2';
const MAX_LOADED = 8;
const MAX_LOADED_DESKTOP = 24; // several pages are on screen or near it while scrolling
const LOAD_TIMEOUT_MS = 6000;

const requests = new Map(); // page -> Promise<FontFace>, least recently used first

// Color slots inside the fonts, and the app color each one takes.
// The print has one color for ghunnah, ikhfa and iqlab. It also marks heavy letters (slot 7),
// which the app leaves in the text color to keep the page simple.
const TEXT_SLOTS = [0, 7];
// Boxes and circles the print draws around vowels dropped at a pause sign. Kept hidden.
const PAUSE_HATCH_SLOT = 14;
const TAJWEED_SLOTS = {
  1: '--tj-silent',
  2: '--tj-silent',
  15: '--tj-silent',
  3: '--tj-madd-necessary',
  4: '--tj-madd-normal',
  5: '--tj-madd-normal',
  6: '--tj-ghunnah',
  8: '--tj-qalqalah',
  9: '--tj-madd-obligatory',
};

const familyOf = (page) => `QuranPrint${page}`;

/** Recolors the loaded fonts for the current theme and Tajweed setting. */
export function refreshPrintColors() {
  let styleEl = document.getElementById('print-font-colors');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'print-font-colors';
    document.head.append(styleEl);
  }
  const root = getComputedStyle(document.documentElement);
  const color = (name) => root.getPropertyValue(name).trim();
  const tajweed = getState().tajweedEnabled;
  const slots = TEXT_SLOTS.map((slot) => [slot, color('--text-arabic')]);
  for (const [slot, name] of Object.entries(TAJWEED_SLOTS)) {
    slots.push([slot, color(tajweed ? name : '--text-arabic')]);
  }
  slots.push([PAUSE_HATCH_SLOT, '#0000']);
  const overrides = slots.map(([slot, value]) => `${slot} ${value}`).join(', ');
  const css = [...requests.keys()]
    .map((page) => `@font-palette-values --quran-print { font-family: ${familyOf(page)}; override-colors: ${overrides}; }`)
    .join('\n');
  if (styleEl.textContent !== css) styleEl.textContent = css;
}

/** False once a page's font was dropped to save memory: its words cannot be read until it loads again. */
export function hasPrintFont(page) {
  return requests.has(page);
}

/** Loads a page's font and returns its family name. Rejects when it cannot load. */
export async function loadPrintFont(page) {
  let request = requests.get(page);
  if (request) {
    requests.delete(page);
  } else {
    const face = new FontFace(familyOf(page), `url(${FONT_BASE}/p${page}.woff2) format("woff2")`);
    request = face.load();
    request.then(
      () => { if (requests.get(page) === request) document.fonts.add(face); },
      () => { if (requests.get(page) === request) requests.delete(page); }
    );
  }
  requests.set(page, request);
  while (requests.size > (desktopQuery.matches ? MAX_LOADED_DESKTOP : MAX_LOADED)) {
    const [oldest, old] = requests.entries().next().value;
    requests.delete(oldest);
    old.then((face) => document.fonts.delete(face)).catch(() => {});
  }
  refreshPrintColors();

  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Page ${page} font timed out`)), LOAD_TIMEOUT_MS);
  });
  try {
    await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
  return familyOf(page);
}
