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
    .concat(NEEDS_REPAINT ? slots.map(([slot, value]) => `#print-slot-${slot} feFlood { flood-color: ${value}; }`) : [])
    .join('\n');
  if (styleEl.textContent !== css) styleEl.textContent = css;
}

// Firefox and browsers built on it (Zen) ignore font-palette for shapes that have a single
// color, so most words stay black in every theme. There, filters recolor those shapes.
const NEEDS_REPAINT = CSS.supports('-moz-appearance', 'none');
// The colors that the fonts give the slots above
const FONT_COLORS = {
  0: [0, 0, 0],
  1: [165, 165, 165],
  2: [163, 165, 165],
  3: [181, 0, 0],
  4: [255, 123, 0],
  5: [206, 158, 0],
  6: [9, 176, 0],
  7: [63, 72, 230],
  8: [47, 173, 255],
  9: [244, 0, 0],
  14: [4, 0, 0],
  15: [159, 165, 165],
};
const SAMPLE_SIZE = 48;
const singleSlots = new Map(); // page -> Map<glyph, its color slot, or null if it has several>
let sampler = null;

function setUpRepaint() {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE * 4; // wide enough to show all of a shape's colors
  canvas.height = SAMPLE_SIZE * 2;
  sampler = canvas.getContext('2d', { willReadFrequently: true });
  const filters = Object.keys(FONT_COLORS).map((slot) => `
    <filter id="print-slot-${slot}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">
      <feFlood/><feComposite in2="SourceAlpha" operator="in"/>
    </filter>`);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${filters.join('')}</svg>`
  );
}

/** Draws a glyph with the font's own colors to find its slot, or null if it has several. */
function findSingleSlot(page, glyph) {
  const { width, height } = sampler.canvas;
  sampler.clearRect(0, 0, width, height);
  sampler.font = `${SAMPLE_SIZE}px ${familyOf(page)}`;
  sampler.textAlign = 'center';
  sampler.fillStyle = '#fff'; // no slot has this color
  sampler.fillText(glyph, width / 2, height * 0.65);
  const { data } = sampler.getImageData(0, 0, width, height);
  // Browsers that guard against tracking change a canvas' colors by 1
  const isNear = (color, at) => color.every((value, c) => Math.abs(value - data[at + c]) <= 1);
  let slot = null;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 254) continue;
    slot ??= Object.keys(FONT_COLORS).find((key) => isNear(FONT_COLORS[key], i));
    if (!slot || !isNear(FONT_COLORS[slot], i)) return null;
  }
  return slot;
}

/** A word's glyphs as HTML. The page's font has to be loaded. */
export function printGlyphsHtml(page, glyphs) {
  if (!NEEDS_REPAINT) return glyphs;
  if (!sampler) setUpRepaint();
  if (!singleSlots.has(page)) singleSlots.set(page, new Map());
  const known = singleSlots.get(page);
  return [...glyphs]
    .map((glyph) => {
      if (!known.has(glyph)) known.set(glyph, findSingleSlot(page, glyph));
      const slot = known.get(glyph);
      return slot === null ? glyph : `<span style="filter: url(#print-slot-${slot})">${glyph}</span>`;
    })
    .join('');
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
