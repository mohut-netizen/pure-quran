// The Quran's text in the font chosen in Settings. A font only shows the text it was made for
// correctly, so every piece of text carries its own font class.
import { escapeHtml } from './api.js';
import { renderAyahOrb } from './meta.js';
import { getState } from './store.js';
import { canColorLetters, checkJoining, lettersHtml } from './letter-colors.js';

const FAMILIES = {
  madinah: ['DigitalKhatt New Madina', 'Quran Colored Signs', 'Quran Plain Signs'],
  bold: ['DigitalKhatt Old Madina', 'Quran Bold Colored Signs', 'Quran Bold Plain Signs'],
  indopak: ['DigitalKhatt IndoPak'],
};
const ready = new Set();
const loading = new Map();
const FILES = { madinah: 'madinah-text', bold: 'madinah-bold-text', indopak: 'indopak-text' };
// Each font shows its own text, exactly as its makers published it: [surah][ayah], as 'word word|…'.
// After the '|' are the Tajweed colors, or in IndoPak the signs over the verse number. The app counts
// words as Quran.com does: '_' is a space inside one of them, and '~' parts two that are written as one.
const texts = {};

async function fetchText(font) {
  const res = await fetch(`./data/${FILES[font]}.json`);
  if (!res.ok) throw new Error(`${font} text fetch failed (${res.status})`);
  return res.json();
}

async function load(font) {
  const [text, ...faces] = await Promise.all([
    fetchText(font),
    ...FAMILIES[font].map((family) => document.fonts.load(`20px "${family}"`, 'ب')),
  ]);
  if (faces.some((face) => !face.length)) throw new Error(`Font ${font} is missing`);
  checkJoining(`quran-font-${font}`);
  texts[font] = text;
  ready.add(font);
}

/** False when the font or its text cannot load. */
export async function loadQuranFont(font = getState().arabicFont) {
  if (ready.has(font)) return true;
  if (!loading.has(font)) loading.set(font, load(font).finally(() => loading.delete(font)));
  return loading.get(font).then(() => true, () => false);
}

/** Has to be done before text is drawn. Madinah stands in for a font that cannot load; false when it cannot load either. */
export async function loadQuranText() {
  return (await loadQuranFont()) || loadQuranFont('madinah');
}

export function isQuranTextReady() {
  return ready.has(shownQuranFont());
}

/** The font on screen: 'madinah' | 'bold' | 'indopak'. */
export function shownQuranFont() {
  const { arabicFont } = getState();
  return ready.has(arabicFont) ? arabicFont : 'madinah';
}

const inFont = (font, html) => `<span class="quran-font-${font}">${html}</span>`;

const COLORS = {
  s: 'tj-silent',
  g: 'tj-ghunnah',
  q: 'tj-qalqalah',
  n: 'tj-madd-normal',
  o: 'tj-madd-obligatory',
  x: 'tj-madd-necessary',
};
const SIGN = /\p{Mn}/u;
// Signs with a color of their own: tanween, the dagger alef and its madd, and the small meem, noon, yeh and waw
const COLORED_SIGN = /[\u064B-\u064D\u0653\u0670\u06E2\u06E7\u06E8\u06ED\u08F0-\u08F3]/;
// Signs that stay uncolored on a colored letter: short vowels, hamza and pause signs
const PLAIN_SIGN = /[\u064E-\u0650\u0654\u06D6-\u06DB]/;

/** A color name for each character: '3gg' is three without a color, then two in green. */
function readColors(code, length) {
  const colors = new Array(length).fill('');
  let at = 0;
  for (const [part] of code.matchAll(/\d+|[a-z]/g)) {
    if (COLORS[part]) colors[at++] = COLORS[part];
    else at += Number(part);
  }
  return colors;
}

/** Paints signs in their own colors over a word: `runs` are { color, start }, in order, each from the letter at `start` on; `end` is where its last letter ends. */
function signLayers(word, runs, font) {
  // The last color covers the whole word; the ones before it are cut off where the next begins
  // (measured on a hidden start of the word, joined at its end as in the whole word)
  const layers = runs.map(({ color }, i) => {
    const paint = `<span class="tj-signs ${font} ${color || 'tj-plain'}">${word}</span>`;
    const next = runs[i + 1];
    // A wide sign may lean over the letter before it: one without a sign, or a waw as in حيوٰة
    const hasRoom = next && (runs[i].end < next.start || /و\p{Mn}*[ةء]/u.test(word));
    return next ? `<span class="tj-signs"><span class="tj-signs-part${hasRoom ? ' has-room' : ''}">${paint}<span>${word.slice(0, next.start)}\u200D</span></span></span>` : paint;
  });
  return layers.reverse().join('');
}

/**
 * Colors a word without changing its text. Browsers draw a sign in the color of the letter it sits
 * on, so signs with a color of their own are painted over it from fonts that hold only such signs.
 */
function coloredWordHtml(word, colors) {
  const letters = []; // runs of letters, with their signs, in one color
  const signs = []; // runs of colored signs
  let hasOwnColor = false;
  let hasPlainSign = false;
  for (let start = 0, end; start < word.length; start = end) {
    end = start + 1;
    while (end < word.length && SIGN.test(word[end])) end += 1;
    const color = colors[start];
    if (letters.at(-1)?.color === color) letters.at(-1).text += word.slice(start, end);
    else letters.push({ color, text: word.slice(start, end) });

    const own = [...word.slice(start, end)].map((c, i) => ({ c, color: colors[start + i] })).slice(1);
    const sign = own.find(({ c }) => COLORED_SIGN.test(c));
    if (sign) {
      if (sign.color !== color) hasOwnColor = true;
      if (signs.at(-1)?.color !== sign.color) signs.push({ color: sign.color, start });
      signs.at(-1).end = end;
    }
    const plain = own.filter(({ c }) => PLAIN_SIGN.test(c));
    // Colored vowels would be painted over too
    if (color && plain.length && plain.every((s) => !s.color)) hasPlainSign = true;
  }
  const html = lettersHtml(letters);
  const layers =
    (hasOwnColor ? signLayers(word, signs, 'is-colored') : '') +
    (hasPlainSign ? signLayers(word, [{ color: '', start: 0 }], 'is-plain') : '');
  return layers ? `<span class="tj-word"><span class="tj-layers" aria-hidden="true">${layers}</span>${html}</span>` : html;
}

function madinahVerseHtml(font, surah, ayah, isColored) {
  const [text, code] = texts[font][surah - 1][ayah - 1].split('|');
  const colors = isColored && canColorLetters() && readColors(code, text.length);
  let at = 0;
  const words = text.split(' ').map((word) => {
    const start = at;
    at += word.length + 1;
    const shown = word.replace('_', ' ');
    const html = colors ? coloredWordHtml(shown, colors.slice(start, at)) : shown;
    return shown === word ? html : `<span data-one-word>${html}</span>`;
  });
  return inFont(font, words.join(' '));
}

/** One word as the recordings count them, with the sign of a new section before it. `part` is 0 or 1 in a pair counted as one. */
function madinahWordHtml(font, surah, ayah, position, part, isColored) {
  const [text, code] = texts[font][surah - 1][ayah - 1].split('|');
  const word = [...text.matchAll(/(?:۞ )?\S+/g)][position - 1];
  let start = word.index;
  let shown = word[0];
  if (part !== null) {
    const pair = shown.split('_');
    if (part) start += pair[0].length + 1;
    shown = pair[part];
  }
  shown = shown.replace('_', ' ');
  const colors = isColored && canColorLetters() && readColors(code, text.length).slice(start, start + shown.length);
  return inFont(font, colors ? coloredWordHtml(shown, colors) : shown);
}

const indopakVerse = (surah, ayah) => texts.indopak[surah - 1][ayah - 1].split('|');
/** Two written words that count as one stay together, so that a click finds the right word. */
const indopakWordHtml = (word) =>
  word.includes('_') ? `<span data-one-word>${escapeHtml(word.replace('_', ' '))}</span>` : escapeHtml(word.replace('~', ''));

/** A verse without its number. */
export function quranVerseHtml({ surah, ayah, isColored = false }) {
  const font = shownQuranFont();
  if (font !== 'indopak') return madinahVerseHtml(font, surah, ayah, isColored);
  return inFont(font, indopakVerse(surah, ayah)[0].split(' ').map(indopakWordHtml).join(' '));
}

/** `part` is 0 or 1 where a printed page sets one counted word as two. */
export function quranWordHtml({ surah, ayah, position, part = null, isColored = false }) {
  const font = shownQuranFont();
  if (font !== 'indopak') return madinahWordHtml(font, surah, ayah, position, part, isColored);
  const word = indopakVerse(surah, ayah)[0].split(/[ ~]/)[position - 1];
  return inFont(font, indopakWordHtml(part === null ? word : word.split('_')[part]));
}

/** The verse number. IndoPak prints stopping signs over it. */
export function verseNumberHtml(surah, ayah) {
  const orb = renderAyahOrb(ayah);
  const sign = shownQuranFont() === 'indopak' && indopakVerse(surah, ayah)[1];
  return sign ? orb.replace(/<\/span>$/, `<span class="ayah-orb-sign">\u00A0${sign}</span></span>`) : orb;
}
