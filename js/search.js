import { stripLeadingBismillah } from './api.js';
import { SURAHS } from './meta.js';

const TEXT_URL = 'https://api.alquran.cloud/v1/quran/quran-simple'; // everyday spelling, as people type it

let versesPromise = null; // [{ surah, ayah, words, starts, plain }]

/** Loosely normalizes a surah name so "baqarah", "Al-Baqara", "Yasin", "Yaseen" and unvowelled Arabic all match. */
function normalizeSurahName(text) {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/[^a-z\u0621-\u064A]/g, '')
    .replace(/ee/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/ai/g, 'ay')
    .replace(/dh/g, 'd')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/ah$/, 'a');
}

function toWesternDigits(text) {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

/** By name in either language, meaning or number. */
export function matchSurahs(query) {
  const q = toWesternDigits(query).trim().toLowerCase();
  if (!q) return [];
  if (/^\d+$/.test(q)) return SURAHS.filter((s) => String(s.n) === q);
  const name = normalizeSurahName(q);
  return SURAHS.filter(
    (s) =>
      s.tr.toLowerCase().includes(q) ||
      (name.length >= Math.min(2, q.length) && (normalizeSurahName(s.en).includes(name) || normalizeSurahName(s.ar).includes(name)))
  );
}

/** Reads "2:255", "2 255" or "baqarah 255" as verse references. */
export function matchVerses(query) {
  const m = toWesternDigits(query).trim().match(/^(.*?)[\s:.]+(\d{1,3})$/);
  if (!m || !m[1].trim()) return [];
  const ayah = Number(m[2]);
  return matchSurahs(m[1])
    .filter((s) => ayah >= 1 && ayah <= s.v)
    .slice(0, 5)
    .map((s) => ({ surah: s, ayah }));
}

/** Drops vowel marks and evens out letters that people type in more than one way. */
export function normalizeArabic(text) {
  return text
    .replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627')
    .replace(/[\u0649\u0626\u06CC]/g, '\u064A')
    .replace(/\u06A9/g, '\u0643')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0629/g, '\u0647')
    .replace(/[^\u0621-\u064A]+/g, ' ')
    .trim();
}

function indexVerse(surah, ayah, text) {
  const words = stripLeadingBismillah(text.replace(/\uFEFF/g, ''), surah, ayah).trim().split(/\s+/);
  const starts = []; // where each word begins in the plain text; -1 for a pause mark
  let plain = '';
  for (const word of words) {
    const letters = normalizeArabic(word);
    if (letters && plain) plain += ' ';
    starts.push(letters ? plain.length : -1);
    plain += letters;
  }
  return { surah, ayah, words, starts, plain };
}

/** Downloaded with the first search, then kept for offline use by the service worker. */
export function loadSearchText() {
  versesPromise ??= (async () => {
    const res = await fetch(TEXT_URL);
    if (!res.ok) throw new Error(`Search text ${res.status}`);
    const { data } = await res.json();
    return data.surahs.flatMap((s) => s.ayahs.map((a) => indexVerse(s.number, a.numberInSurah, a.text)));
  })().catch((err) => {
    versesPromise = null; // so that the next search tries again
    throw err;
  });
  return versesPromise;
}

/** The verses containing the words, in Quran order, with the positions of the words found. */
export async function searchVerses(query) {
  const q = normalizeArabic(query);
  const found = [];
  if (!q) return found;
  for (const { surah, ayah, words, starts, plain } of await loadSearchText()) {
    if (!plain.includes(q)) continue;
    const hits = new Set();
    for (let at = plain.indexOf(q); at !== -1; at = plain.indexOf(q, at + 1)) {
      starts.forEach((start, i) => {
        const end = start + normalizeArabic(words[i]).length;
        if (start !== -1 && start < at + q.length && end > at) hits.add(i);
      });
    }
    found.push({ surah, ayah, words, hits });
  }
  return found;
}
