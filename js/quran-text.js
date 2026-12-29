// The Quran's text in the font chosen in Settings. A font only shows the text it was made for
// correctly, so every piece of text carries its own font class.
import { escapeHtml, normalizeForKfgqpc, renderTajweedHtml } from './api.js';
import { renderAyahOrb } from './meta.js';
import { getState } from './store.js';

const FAMILIES = { bold: 'DigitalKhatt Old Madina', indopak: 'DigitalKhatt IndoPak' };
const ready = new Set(['madinah']);
const loading = new Map();
// [surah][ayah], as 'word word|signs over the verse number'. The app counts words as Quran.com does:
// '_' is a space inside one of them, and '~' parts two that are written as one.
let indopakText = null;

async function load(font) {
  const [faces] = await Promise.all([
    document.fonts.load(`20px "${FAMILIES[font]}"`, 'ب'),
    font === 'indopak' &&
      fetch('./data/indopak-text.json')
        .then((res) => {
          if (!res.ok) throw new Error(`IndoPak text fetch failed (${res.status})`);
          return res.json();
        })
        .then((text) => { indopakText = text; }),
  ]);
  if (!faces.length) throw new Error(`Font ${font} is missing`);
  ready.add(font);
}

/** Has to be done before text is drawn. False when the font cannot load: Madinah is shown until it can. */
export async function loadQuranFont(font = getState().arabicFont) {
  if (ready.has(font)) return true;
  if (!loading.has(font)) loading.set(font, load(font).finally(() => loading.delete(font)));
  return loading.get(font).then(() => true, () => false);
}

/** The font on screen: 'madinah' | 'bold' | 'indopak'. */
export function shownQuranFont() {
  const { arabicFont } = getState();
  return ready.has(arabicFont) ? arabicFont : 'madinah';
}

const inFont = (font, html) => `<span class="quran-font-${font}">${html}</span>`;

/** The Madinah text with standard characters in place of those only the King Fahd font reads its own way. */
const STANDARD_MARKS = {
  '\u0652': '\u06DF', // small zero
  '\u0657': '\u08F0', '\u065E': '\u08F1', '\u0656': '\u08F2', // open tanween
  '\u06EA': '\u065C', // imalah (11:41)
};

function madinahHtml(font, text, tajweed, context) {
  const normal = normalizeForKfgqpc(text.trim(), context);
  if (font === 'madinah') return renderTajweedHtml(normal, tajweed);
  // Pause signs belong on the word before them
  const html = renderTajweedHtml(normal.replace(/\s+(?=[\u06D6-\u06DC])/g, ''), tajweed);
  return inFont(font, html.replace(/[\u0652\u0656\u0657\u065E\u06EA]/g, (c) => STANDARD_MARKS[c]));
}

const indopakVerse = (surah, ayah) => indopakText[surah - 1][ayah - 1].split('|');
/** Two written words that count as one stay together, so that a click finds the right word. */
const indopakWordHtml = (word) =>
  word.includes('_') ? `<span data-one-word>${escapeHtml(word.replace('_', ' '))}</span>` : escapeHtml(word.replace('~', ''));

/** A verse without its number. `text` is the Madinah text, without a leading bismillah. */
export function quranVerseHtml({ surah, ayah, text, tajweed = null }) {
  const font = shownQuranFont();
  if (font !== 'indopak') return madinahHtml(font, text, tajweed);
  return inFont(font, indopakVerse(surah, ayah)[0].split(' ').map(indopakWordHtml).join(' '));
}

export function quranWordHtml({ surah, ayah, position, text, tajweed = null, nextWordStartsWithBa = null }) {
  const font = shownQuranFont();
  const word = font === 'indopak' && indopakVerse(surah, ayah)[0].split(/[ ~]/)[position - 1];
  if (word) return inFont(font, indopakWordHtml(word));
  return madinahHtml(font === 'indopak' ? 'madinah' : font, text, tajweed, { nextWordStartsWithBa });
}

/** The verse number. IndoPak prints stopping signs over it. */
export function verseNumberHtml(surah, ayah) {
  const orb = renderAyahOrb(ayah);
  const sign = shownQuranFont() === 'indopak' && indopakVerse(surah, ayah)[1];
  return sign ? orb.replace(/<\/span>$/, `<span class="ayah-orb-sign">\u00A0${sign}</span></span>`) : orb;
}
