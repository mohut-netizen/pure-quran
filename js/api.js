import { SEED_PAGES, getSurahMeta, pageGaps, pageOfVerse, toArabicIndic } from './meta.js';

const ALQURAN_BASE = 'https://api.alquran.cloud/v1';
const QURAN_COM_BASE = 'https://api.quran.com/api/v4';
const TAFSIR_CDN_BASE = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir';
const TRANSLITERATION_BASE = 'https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/ara-quran-la';
const QURANENC_BASE = 'https://quranenc.com/api/v1';

const pageCache = new Map();       // pageNum -> ayahs[]
const pageInflight = new Map();    // pageNum -> Promise<ayahs[]>
const pageWordsCache = new Map();  // pageNum -> { words, firstVerse }
const pageWordsInflight = new Map();
const pageTajweedCache = new Map(); // pageNum -> Map<"s:a", rawTajweed>
const pageTajweedInflight = new Map();
const verseTajweedCache = new Map(); // "s:a" -> rawTajweed
let v4LayoutPromise = null;        // cached QUL 1441H 15-line layout JSON
const surahCache = new Map();      // surahNum -> ayahs[]
const surahInflight = new Map();   // surahNum -> Promise<ayahs[]>
const verseCache = new Map();      // "s:a" -> ayah obj
const transEntryCache = new Map(); // "s:a:editionId" -> TranslationItem
const WORD_AUDIO_BASE = 'https://audio.qurancdn.com/wbw';
const wbwCache = new Map();        // "s:a" -> WordItem[]
const arDictSurahCache = new Map(); // surah -> Map<ayahNum, Array<{word, meaning}>>
const arDictInflight = new Map();   // surah -> Promise<Map>
const tafsirSurahCache = new Map(); // "${slug}:${surah}" -> Map<ayahNum, string>
const tafsirInflight = new Map();  // "${slug}:${surah}" -> Promise<Map>

// Pre-seed pages 1, 2, and 604 for instant zero-latency first render and offline safety
for (const [pageStr, ayahs] of Object.entries(SEED_PAGES)) {
  const pageNum = Number(pageStr);
  pageCache.set(pageNum, ayahs);
  for (const a of ayahs) {
    verseCache.set(`${a.surah.number}:${a.numberInSurah}`, a);
  }
}

/**
 * The APIs break some pages at other verses than the 1441H print. Collects exactly the
 * print's verses for a page, reading the page before or after only when some are missing.
 */
async function collectPageVerses(p, load, refOf) {
  let verses = await load(p);
  if (!verses.length) return verses;
  const gaps = pageGaps(p, refOf(verses[0]), refOf(verses[verses.length - 1]));
  const [before, after] = await Promise.all([
    gaps.before && p > 1 ? load(p - 1) : [],
    gaps.after && p < 604 ? load(p + 1) : [],
  ]);
  verses = [...before, ...verses, ...after];
  return verses.filter((v) => pageOfVerse(...refOf(v)) === p);
}

/** Remembers each page's request, so neighboring pages can share it. */
function memoPageLoader(loader) {
  const requests = new Map();
  return (p) => {
    if (!requests.has(p)) {
      requests.set(p, loader(p).catch((err) => {
        requests.delete(p);
        throw err;
      }));
    }
    return requests.get(p);
  };
}

const verseKeyRef = (v) => String(v.verse_key || '').split(':').map(Number);

const loadAlquranPage = memoPageLoader(async (p) => {
  const res = await fetch(`${ALQURAN_BASE}/page/${p}/quran-uthmani`);
  if (!res.ok) throw new Error(`Page ${p} fetch failed (${res.status})`);
  return (await res.json())?.data?.ayahs || [];
});

const loadWordsPage = memoPageLoader(async (p) => {
  const url = `${QURAN_COM_BASE}/verses/by_page/${p}?words=true&per_page=50&word_fields=text_uthmani,text_uthmani_tajweed`;
  let res = await fetch(`${url},code_v2`).catch(() => null);
  // Offline, a page saved before print lettering existed is still there without its glyph codes
  if (!res?.ok) res = await fetch(url);
  if (!res.ok) throw new Error(`Page ${p} words fetch failed (${res.status})`);
  return (await res.json())?.verses || [];
});

const loadTajweedPage = memoPageLoader(async (p) => {
  const res = await fetch(`${QURAN_COM_BASE}/quran/verses/uthmani_tajweed?page_number=${p}`);
  if (!res.ok) throw new Error(`Page ${p} tajweed fetch failed (${res.status})`);
  return (await res.json())?.verses || [];
});

export async function fetchPage(pageNum) {
  const p = Math.max(1, Math.min(604, Number(pageNum)));
  if (pageCache.has(p)) {
    return pageCache.get(p);
  }
  if (pageInflight.has(p)) {
    return pageInflight.get(p);
  }

  const promise = (async () => {
    const raw = await collectPageVerses(p, loadAlquranPage, (a) => [a.surah.number, a.numberInSurah]);
    const ayahs = raw.map((a) => ({
      number: a.number,
      text: a.text,
      numberInSurah: a.numberInSurah,
      juz: a.juz,
      page: pageOfVerse(a.surah.number, a.numberInSurah),
      hizbQuarter: a.hizbQuarter,
      sajda: Boolean(a.sajda),
      surah: {
        number: a.surah.number,
        name: a.surah.name,
        englishName: a.surah.englishName,
        englishNameTranslation: a.surah.englishNameTranslation,
        revelationType: a.surah.revelationType,
        numberOfAyahs: a.surah.numberOfAyahs,
      },
    }));
    pageCache.set(p, ayahs);
    for (const a of ayahs) {
      verseCache.set(`${a.surah.number}:${a.numberInSurah}`, a);
    }
    return ayahs;
  })().finally(() => {
    pageInflight.delete(p);
  });

  pageInflight.set(p, promise);
  return promise;
}

/**
 * Loads the static QUL KFGQPC V4 (1441H print) 15-line layout map exported from
 * qul/kfgqpc-v4-layout-1441h-print/qpc-v4-tajweed-15-lines.db.
 */
export async function fetchV4Layout() {
  if (!v4LayoutPromise) {
    v4LayoutPromise = fetch('./data/qpc-v4-layout.json').then((res) => {
      if (!res.ok) throw new Error(`V4 layout load failed (${res.status})`);
      return res.json();
    }).catch((err) => {
      v4LayoutPromise = null;
      throw err;
    });
  }
  return v4LayoutPromise;
}

/**
 * Fetches exact ordered word tokens for a Mushaf page from Quran.com API v4
 * so every line of qpc-v4-layout.json maps 1-to-1 to the exact words of the 1441H print.
 */
export async function fetchPageWords(pageNum) {
  const p = Math.max(1, Math.min(604, Number(pageNum)));
  if (pageWordsCache.has(p)) return pageWordsCache.get(p);
  if (pageWordsInflight.has(p)) return pageWordsInflight.get(p);

  const promise = (async () => {
    const verses = await collectPageVerses(p, loadWordsPage, verseKeyRef);
    const words = [];

    for (const v of verses) {
      const [sStr, aStr] = String(v.verse_key || '').split(':');
      const surah = Number(sStr);
      const ayah = Number(aStr);
      const juz = Number(v.juz_number || 1);
      const hizbQuarter = Number(v.rub_el_hizb_number || v.hizb_number || 0);
      const verseWords = v.words || [];
      // In 8:6 the markup after the pair below sits one word late, spilling onto the verse number
      const markupIsLate = /[\u0621-\u064A]/.test(verseWords[verseWords.length - 1]?.text_uthmani_tajweed || '');
      let pastPair = false;
      for (const [i, w] of verseWords.entries()) {
        // The layout counts this pair as two words (2:181, 8:6, 13:37)
        const pair = (w.text_uthmani || '').match(/^(بَعْدَ) (مَا)$/);
        if (pair) {
          const base = { id: w.id, isEnd: false, surah, ayah, juz, hizbQuarter };
          const markup = (w.text_uthmani_tajweed || '').replace(/مَا$/, '');
          const glyphs = [...(w.code_v2 || '').replace(/\s/g, '')];
          words.push(
            { ...base, position: w.position, text: pair[1], tajweedHtml: markup, glyphs: glyphs[0] || '' },
            { ...base, position: w.position, text: pair[2], tajweedHtml: '', glyphs: glyphs.slice(1).join('') }
          );
          pastPair = true;
          continue;
        }
        words.push({
          id: w.id,
          isEnd: w.char_type_name === 'end',
          position: w.position, // counts words only, like the recordings
          text: w.text_uthmani || w.text || '',
          glyphs: w.code_v2 || '',
          tajweedHtml: (pastPair && markupIsLate ? verseWords[i + 1] : w)?.text_uthmani_tajweed || '',
          surah,
          ayah,
          juz,
          hizbQuarter,
        });
      }
    }

    const result = { words, firstVerse: verses[0] || null };
    pageWordsCache.set(p, result);
    return result;
  })().finally(() => {
    pageWordsInflight.delete(p);
  });

  pageWordsInflight.set(p, promise);
  return promise;
}

const TAJWEED_CLASS_MAP = {
  ham_wasl: 'tj-silent',
  laam_shamsiyah: 'tj-silent',
  slnt: 'tj-silent',
  idgham_wo_ghunnah: 'tj-silent',
  idgham_mutajanisayn: 'tj-silent',
  idgham_mutaqaribayn: 'tj-silent',
  ghunnah: 'tj-ghunnah',
  idgham_ghunnah: 'tj-ghunnah',
  idgham_shafawi: 'tj-ghunnah',
  // Read with a ghunnah too, and the same color in the print's font
  ikhafa: 'tj-ghunnah',
  ikhafa_shafawi: 'tj-ghunnah',
  iqlab: 'tj-ghunnah',
  qalaqah: 'tj-qalqalah',
  madda_normal: 'tj-madd-normal',
  madda_permissible: 'tj-madd-normal',
  madda_obligatory: 'tj-madd-obligatory',
  madda_obligatory_monfasel: 'tj-madd-obligatory',
  madda_obligatory_mottasel: 'tj-madd-obligatory',
  madda_necessary: 'tj-madd-necessary',
};

// Letters/marks that Quran.com's Tajweed text spells differently from our Madani text
const TAJWEED_EQUIV = {
  '\u0671': '\u0627', '\u0622': '\u0627', '\u0623': '\u0627', '\u0625': '\u0627',
  '\u0649': '\u064A', '\u0626': '\u064A', '\u066E': '\u064A', '\u06CC': '\u064A',
  '\u0624': '\u0648',
  '\u0657': '\u064B', '\u065E': '\u064C', '\u0656': '\u064D',
  '\u06E1': '\u0652', '\u06DF': '\u0652',
  '\u0672': '\u0670',
};
const COMBINING_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/;
// Marks that carry their own Tajweed colour instead of following their base letter
const OWN_COLOR_MARK_RE = /[\u0670\u06E2\u06ED]/;
const JOINS_NEXT_RE = /[\u0626\u0628\u062A-\u062E\u0633-\u063A\u0641-\u0647\u064A]/;

function parseTajweedMarkup(rawMarkup) {
  const src = rawMarkup
    .replace(/<span\s+class=["']?end["']?[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/\u0622/g, '\u0627\u0653')
    .trim();
  const chars = [];
  const classes = [];
  const stack = [];
  for (const [token, ruleName] of src.matchAll(/<[a-z]+\s+class=["']?([a-z_]+)["']?[^>]*>|<[^>]*>|[^<]/gi)) {
    if (token.startsWith('</')) {
      stack.pop();
    } else if (token.startsWith('<')) {
      // Nested helper tags (e.g. custom-alef-maksora) keep the colour of the rule around them
      stack.push(TAJWEED_CLASS_MAP[ruleName] || stack[stack.length - 1] || '');
    } else {
      chars.push(TAJWEED_EQUIV[token] || token);
      classes.push(stack[stack.length - 1] || '');
    }
  }
  return { chars, classes };
}

/**
 * Colours `plainText` (our own, already normalized Quran text) using Quran.com Tajweed markup.
 * The markup's spelling differs from the Madani text, so it only decides which letters get a
 * colour: the visible text is always `plainText`. The only addition is a tatweel (joining line,
 * not a letter) under a coloured dagger alef, as in one-screen Mushaf View's own text, because
 * browsers cannot colour a mark separately from the letter it sits on.
 */
export function renderTajweedHtml(plainText, rawMarkup) {
  if (!plainText) return '';
  if (!rawMarkup || typeof rawMarkup !== 'string') return escapeHtml(plainText);

  const { chars: ref, classes: refClasses } = parseTajweedMarkup(rawMarkup);
  const out = Array.from(plainText);
  const keys = out.map((c) => TAJWEED_EQUIV[c] || c);
  const n = keys.length;
  const m = ref.length;

  // Longest common subsequence, weighted so letters anchor the alignment rather than marks
  const w = m + 1;
  const score = new Uint16Array((n + 1) * w);
  const weights = keys.map((c) => (COMBINING_RE.test(c) || c === '\u0640' || c === ' ' ? 1 : 4));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      let best = Math.max(score[(i + 1) * w + j], score[i * w + j + 1]);
      if (keys[i] === ref[j]) best = Math.max(best, score[(i + 1) * w + j + 1] + weights[i]);
      score[i * w + j] = best;
    }
  }

  const total = weights.reduce((a, b) => a + b, 0);
  if (score[0] < total * 0.7) return escapeHtml(plainText); // not the same text: show it uncoloured

  const matched = new Array(n).fill('');
  for (let i = 0, j = 0; i < n && j < m;) {
    if (keys[i] === ref[j] && score[i * w + j] === score[(i + 1) * w + j + 1] + weights[i]) {
      matched[i] = refClasses[j];
      i += 1;
      j += 1;
    } else if (score[(i + 1) * w + j] >= score[i * w + j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }

  let html = '';
  let open = '';
  let baseChar = '';
  let baseClass = '';
  let prevClass = '';
  for (let i = 0; i < n; i += 1) {
    const c = out[i];
    let cls;
    if (!COMBINING_RE.test(c)) {
      cls = matched[i];
      baseChar = c;
      baseClass = cls;
    } else if (OWN_COLOR_MARK_RE.test(c)) {
      cls = matched[i] || baseClass;
    } else if (c === '\u0653') {
      cls = prevClass; // maddah follows the alef (or dagger alef) it sits on
    } else {
      cls = baseClass;
    }
    if (cls !== open) {
      if (open) html += '</span>';
      if (cls) html += `<span class="${cls}">`;
      open = cls;
    }
    if (c === '\u0670' && cls !== baseClass && JOINS_NEXT_RE.test(baseChar)) html += '\u0640';
    html += escapeHtml(c);
    prevClass = cls;
  }
  return open ? `${html}</span>` : html;
}

/**
 * Fetches page-level Tajweed markup from Quran.com v4 for Continuous Scroll.
 * Returns Map<"surah:ayah", rawTajweedMarkup>.
 */
export async function fetchPageTajweed(pageNum) {
  const p = Math.max(1, Math.min(604, Number(pageNum)));
  if (pageTajweedCache.has(p)) return pageTajweedCache.get(p);
  if (pageTajweedInflight.has(p)) return pageTajweedInflight.get(p);

  const promise = (async () => {
    const verses = await collectPageVerses(p, loadTajweedPage, verseKeyRef);
    const map = new Map();
    for (const v of verses) {
      const key = String(v.verse_key || '');
      const raw = v.text_uthmani_tajweed || '';
      if (key && raw) {
        map.set(key, raw);
        verseTajweedCache.set(key, raw);
      }
    }
    pageTajweedCache.set(p, map);
    return map;
  })().finally(() => {
    pageTajweedInflight.delete(p);
  });

  pageTajweedInflight.set(p, promise);
  return promise;
}

export function getCachedVerseTajweed(surah, ayah) {
  return verseTajweedCache.get(`${surah}:${ayah}`) || null;
}

export async function fetchVerseTajweed(surah, ayah) {
  const key = `${surah}:${ayah}`;
  if (verseTajweedCache.has(key)) return verseTajweedCache.get(key);
  const res = await fetch(`${QURAN_COM_BASE}/quran/verses/uthmani_tajweed?verse_key=${key}`);
  if (!res.ok) throw new Error(`Verse ${key} tajweed fetch failed (${res.status})`);
  const json = await res.json();
  const raw = json?.verses?.[0]?.text_uthmani_tajweed || '';
  if (raw) verseTajweedCache.set(key, raw);
  return raw;
}

export function getCachedVerse(surah, ayah) {
  return verseCache.get(`${surah}:${ayah}`) || null;
}

export async function fetchSurah(surahNum) {
  const s = Math.max(1, Math.min(114, Number(surahNum)));
  if (surahCache.has(s)) return surahCache.get(s);
  if (surahInflight.has(s)) return surahInflight.get(s);

  const promise = (async () => {
    const res = await fetch(`${ALQURAN_BASE}/surah/${s}/quran-uthmani`);
    if (!res.ok) throw new Error(`Surah ${s} fetch failed (${res.status})`);
    const json = await res.json();
    const meta = getSurahMeta(s);
    const ayahs = (json?.data?.ayahs || []).map((a) => ({
      number: a.number,
      text: a.text,
      numberInSurah: a.numberInSurah,
      juz: a.juz,
      page: pageOfVerse(s, a.numberInSurah),
      hizbQuarter: a.hizbQuarter,
      sajda: Boolean(a.sajda),
      surah: {
        number: meta.n,
        name: json?.data?.name || meta.ar,
        englishName: json?.data?.englishName || meta.en,
        englishNameTranslation: json?.data?.englishNameTranslation || meta.tr,
        revelationType: json?.data?.revelationType || meta.type,
        numberOfAyahs: meta.v,
      },
    }));
    surahCache.set(s, ayahs);
    for (const a of ayahs) {
      verseCache.set(`${s}:${a.numberInSurah}`, a);
    }
    return ayahs;
  })().finally(() => {
    surahInflight.delete(s);
  });

  surahInflight.set(s, promise);
  return promise;
}

export function formatCopyArabicVerse(rawText, surahNum, ayahNum) {
  const cleaned = String(rawText || '').replace(/^\uFEFF/, '').trim();
  return stripLeadingBismillah(cleaned, surahNum, ayahNum).trim();
}

export function formatVersesForCopy(ayahList) {
  if (!Array.isArray(ayahList) || !ayahList.length) return '';
  if (ayahList.length === 1) {
    const item = ayahList[0];
    return formatCopyArabicVerse(item.text, item.surahNum, item.ayahNum);
  }
  const groups = [];
  for (const item of ayahList) {
    const clean = formatCopyArabicVerse(item.text, item.surahNum, item.ayahNum);
    if (!clean) continue;
    const chunk = `${clean} ﴿${toArabicIndic(item.ayahNum)}﴾`;
    const last = groups[groups.length - 1];
    if (last && last.surahNum === item.surahNum) {
      last.chunks.push(chunk);
    } else {
      groups.push({ surahNum: item.surahNum, chunks: [chunk] });
    }
  }
  return groups.map((g) => g.chunks.join(' ')).join('\n\n');
}

export async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  ta.style.top = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  if (!ok) throw new Error('COPY_FAILED');
  return true;
}

export async function fetchVerse(surah, ayah) {
  const key = `${surah}:${ayah}`;
  if (verseCache.has(key)) return verseCache.get(key);

  const res = await fetch(`${ALQURAN_BASE}/ayah/${surah}:${ayah}/quran-uthmani`);
  if (!res.ok) throw new Error(`Verse ${key} fetch failed`);
  const json = await res.json();
  const a = json.data;
  const meta = getSurahMeta(surah);
  const normalized = {
    number: a.number,
    text: a.text,
    numberInSurah: a.numberInSurah,
    juz: a.juz,
    page: pageOfVerse(a.surah.number, a.numberInSurah),
    hizbQuarter: a.hizbQuarter,
    sajda: Boolean(a.sajda),
    surah: {
      number: meta.n,
      name: a.surah?.name || meta.ar,
      englishName: a.surah?.englishName || meta.en,
      englishNameTranslation: a.surah?.englishNameTranslation || meta.tr,
      revelationType: a.surah?.revelationType || meta.type,
      numberOfAyahs: meta.v,
    },
  };
  verseCache.set(key, normalized);
  return normalized;
}

/**
 * Fetches selected translations from api.alquran.cloud, caching each edition per verse
 * so toggling translations on/off never re-downloads already fetched editions.
 */
export async function fetchTranslations(surah, ayah, editionIds = ['en.sahih']) {
  const ids = (Array.isArray(editionIds) ? editionIds : [editionIds]).filter(Boolean);
  if (!ids.length) return [];

  const missing = ids.filter((id) => !transEntryCache.has(`${surah}:${ayah}:${id}`));
  if (missing.length) {
    const res = await fetch(`${ALQURAN_BASE}/ayah/${surah}:${ayah}/editions/${missing.join(',')}`);
    if (!res.ok) throw new Error(`Translations fetch failed (${res.status})`);
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : json?.data ? [json.data] : [];
    for (const ed of rows) {
      const id = ed.edition?.identifier || '';
      if (!id) continue;
      transEntryCache.set(`${surah}:${ayah}:${id}`, {
        id,
        name: ed.edition?.englishName || 'Translation',
        translator: ed.edition?.name || '',
        text: ed.text || '',
      });
    }
  }

  return ids.map((id) => transEntryCache.get(`${surah}:${ayah}:${id}`)).filter(Boolean);
}

const editionPageLoaders = new Map(); // editionId -> page loader

/** A page's verses in one translation, as Map<"s:a", text>. */
export async function fetchPageEdition(page, editionId) {
  if (!editionPageLoaders.has(editionId)) {
    editionPageLoaders.set(editionId, memoPageLoader(async (p) => {
      const res = await fetch(`${ALQURAN_BASE}/page/${p}/${editionId}`);
      if (!res.ok) throw new Error(`Page ${p} ${editionId} fetch failed (${res.status})`);
      return (await res.json())?.data?.ayahs || [];
    }));
  }
  const verses = await collectPageVerses(page, editionPageLoaders.get(editionId), (a) => [a.surah.number, a.numberInSurah]);
  return new Map(verses.map((a) => [`${a.surah.number}:${a.numberInSurah}`, a.text]));
}

/** Written closer to how it is said: "alssamawati" becomes "assamawati", and AA becomes ʿ. */
function tidyTransliteration(text) {
  return text.replace(/(a)l(th|sh|dh|kh|[tdrzsn])\2/gi, '$1$2$2').replace(/AA/g, 'ʿ');
}

/**
 * A surah's transliteration (Tanzil's), as Map<ayah, text>. AlQuran Cloud's own edition is not
 * used because some of its verses hold another verse's text (50:19, 37:60).
 */
const loadTransliteration = memoPageLoader(async (surah) => {
  const res = await fetch(`${TRANSLITERATION_BASE}/${surah}.min.json`);
  if (!res.ok) throw new Error(`Transliteration ${surah} fetch failed (${res.status})`);
  return new Map((await res.json()).chapter.map((v) => [v.verse, tidyTransliteration(v.text)]));
});

export async function fetchPageTransliteration(page) {
  const verses = (await fetchPage(page)).map((a) => [a.surah.number, a.numberInSurah]);
  return new Map(await Promise.all(verses.map(async ([s, a]) => [`${s}:${a}`, (await loadTransliteration(s)).get(a)])));
}

/**
 * Recordings are numbered by word position. The API's own audio_url also counts
 * pause marks, so after one it points to the wrong word (e.g. 60:1, word 21).
 */
export function wordAudioUrl(surah, ayah, position) {
  const name = [surah, ayah, position].map((n) => String(n).padStart(3, '0')).join('_');
  return `${WORD_AUDIO_BASE}/${name}.mp3`;
}

/**
 * Fetches Word-by-Word Arabic dictionary (text + English meaning + pronunciation audio) from Quran.com v4
 */
export async function fetchWordByWord(surah, ayah) {
  const key = `${surah}:${ayah}`;
  if (wbwCache.has(key)) return wbwCache.get(key);

  const url = `${QURAN_COM_BASE}/verses/by_key/${surah}:${ayah}?words=true&word_fields=text_uthmani,translation`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Word-by-word fetch failed (${res.status})`);
  const json = await res.json();
  const rawWords = json?.verse?.words || [];
  const words = rawWords
    .filter((w) => w.char_type_name === 'word')
    .map((w) => ({
      position: w.position,
      arabic: w.text_uthmani || w.text || '',
      audioUrl: wordAudioUrl(surah, ayah, w.position),
      translation: w.translation?.text || '',
    }));
  wbwCache.set(key, words);
  return words;
}

const wordTimesCache = new Map(); // "recitation:s:a" -> [[from, to, startMs, endMs]]

/** The second at which a recitation (`timings` in RECITERS) starts a word of a verse; null if it has no time of its own. */
export async function fetchWordTime(timings, surah, ayah, position) {
  const key = `${timings}:${surah}:${ayah}`;
  if (!wordTimesCache.has(key)) {
    const res = await fetch(`${QURAN_COM_BASE}/recitations/${timings}/by_ayah/${surah}:${ayah}?fields=segments`);
    if (!res.ok) throw new Error(`Word times fetch failed (${res.status})`);
    const segments = (await res.json()).audio_files?.[0]?.segments || [];
    wordTimesCache.set(key, segments.filter((s) => s.length === 4).map((s) => s.map(Number)));
  }
  // Some words have no time of their own, or share one that starts at an earlier word
  const segment = wordTimesCache.get(key).find(([from]) => from === position - 1);
  return segment ? segment[2] / 1000 : null;
}

/**
 * Fetches a full Surah of a Tafsir (or Asbab al-Nuzul) from spa5k/tafsir_api via jsDelivr,
 * caching the whole Surah Map so Next/Previous verse stepping is instant.
 */
export async function fetchTafsirSurahMap(slug, surah) {
  const key = `${slug}:${surah}`;
  if (tafsirSurahCache.has(key)) return tafsirSurahCache.get(key);
  if (tafsirInflight.has(key)) return tafsirInflight.get(key);

  const promise = (async () => {
    const res = await fetch(`${TAFSIR_CDN_BASE}/${slug}/${surah}.json`);
    if (res.status === 404) {
      const empty = new Map();
      tafsirSurahCache.set(key, empty);
      return empty;
    }
    if (!res.ok) throw new Error(`Tafsir ${slug} fetch failed (${res.status})`);
    const json = await res.json();
    const map = new Map();
    const rows = Array.isArray(json)
      ? json
      : Array.isArray(json?.ayahs)
      ? json.ayahs
      : [];
    for (const row of rows) {
      const ayahNum = Number(row.ayah);
      const txt = typeof row.text === 'string' ? row.text.trim() : '';
      if (ayahNum && txt) {
        map.set(ayahNum, txt);
      }
    }
    tafsirSurahCache.set(key, map);
    return map;
  })().finally(() => {
    tafsirInflight.delete(key);
  });

  tafsirInflight.set(key, promise);
  return promise;
}

export async function fetchTafsirVerse(slug, surah, ayah) {
  const map = await fetchTafsirSurahMap(slug, surah);
  return map.get(Number(ayah)) || null;
}

export async function fetchAsbabAlNuzul(surah, ayah) {
  return fetchTafsirVerse('en-asbab-al-nuzul-by-al-wahidi', surah, ayah);
}

function parseArabicDictLines(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries = [];
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const word = line.slice(0, idx).trim();
      const meaning = line.slice(idx + 1).trim();
      if (word && meaning) {
        entries.push({ word, meaning });
        continue;
      }
    }
    entries.push({ word: '', meaning: line });
  }
  return entries;
}

/**
 * Fetches Golden Quran-style Arabic word meanings (Al-Siraj via QuranEnc) per Surah.
 */
export async function fetchArabicDictionary(surah, ayah) {
  const s = Number(surah);
  if (!arDictSurahCache.has(s)) {
    if (!arDictInflight.has(s)) {
      const promise = (async () => {
        const res = await fetch(`${QURANENC_BASE}/translation/sura/arabic_seraj/${s}`);
        if (!res.ok) throw new Error(`QuranEnc arabic_seraj fetch failed (${res.status})`);
        const json = await res.json();
        const map = new Map();
        const rows = Array.isArray(json?.result) ? json.result : [];
        for (const row of rows) {
          const ayahNum = Number(row.aya);
          const entries = parseArabicDictLines(row.translation);
          if (ayahNum && entries.length) {
            map.set(ayahNum, entries);
          }
        }
        arDictSurahCache.set(s, map);
        return map;
      })().finally(() => {
        arDictInflight.delete(s);
      });
      arDictInflight.set(s, promise);
    }
    await arDictInflight.get(s);
  }
  const map = arDictSurahCache.get(s);
  return map?.get(Number(ayah)) || [];
}

/**
 * Ways to compare the mushaf's spelling with the dictionary's, strictest first: without vowel marks,
 * without alefs (the mushaf leaves many out), and without any long vowels
 * or doubled lams.
 */
const plainSpelling = (text) =>
  text
    .replace(/[\u0622\u0623\u0625\u0670\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064a')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0629/g, '\u062a')
    .replace(/[^\u0627-\u063a\u0641-\u064a]/g, '');
const SPELLINGS = [
  plainSpelling,
  (text) => plainSpelling(text).replace(/\u0627/g, ''),
  (text) => plainSpelling(text).replace(/[\u0627\u0648\u064a]/g, '').replace(/\u0644+/g, '\u0644'),
];

/** Where `phrase` stands in a verse: [[first, last]] word indexes. */
function findPhrase(words, phrase, spell) {
  const target = spell(phrase);
  const found = [];
  if (!target) return found;
  words.forEach((_, first) => {
    let text = '';
    for (let last = first; last < words.length && text.length < target.length; last++) {
      text = spell(words.slice(first, last + 1).join(' '));
      if (text === target) found.push([first, last]);
    }
  });
  return found;
}

/**
 * The dictionary entry on a word of a verse, or null. `words` are the verse's words in order.
 * An entry may explain a phrase: `isPhrase` is then true.
 */
export function findArabicMeaning(words, entries, position) {
  let best = null;
  for (const entry of entries) {
    let places = [];
    for (const spell of SPELLINGS) {
      places = findPhrase(words, entry.word, spell);
      if (places.length) break;
    }
    // Without long vowels, only a single match is sure
    if (places.length > 1 && !findPhrase(words, entry.word, SPELLINGS[1]).length) places = [];
    // A word explained twice in a verse has its entries in order
    const same = entries.filter((e) => e.word === entry.word);
    if (same.length > 1) places = places.slice(same.indexOf(entry), same.indexOf(entry) + 1);
    for (const [first, last] of places) {
      if (position - 1 < first || position - 1 > last) continue;
      if (!best || last - first < best.length) best = { ...entry, length: last - first, isPhrase: last > first };
    }
  }
  return best;
}

/**
 * Strips potentially unsafe HTML while preserving readable paragraph breaks.
 */
export function formatStudyTextToHtml(rawText) {
  if (!rawText) return '';
  const withBreaks = rawText
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  const paragraphs = withBreaks
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (!paragraphs.length) return '';
  return paragraphs
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** `words` as a pattern that also matches them with vowel marks. */
const vowelled = (words) => [...words].map((c) => (c === ' ' ? '\\s+' : `${c}[\u064b-\u065f\u0670]*`)).join('');
const COMMENTARY_START = new RegExp(vowelled('القول في تأويل'));
const EDGE_BISMILLAH = new RegExp(`^\\s*${vowelled('بسم الله الرحمن الرحيم')}|${vowelled('بسم الله الرحمن الرحيم')}\\s*$`, 'g');

/** Al-Qasimi introduces each surah before his commentary on its first verse. */
const loadArabicSurahInfo = memoPageLoader(async (surah) => {
  const res = await fetch(`${TAFSIR_CDN_BASE}/mahasin-al-ta-wil-al-qasimi/${surah}/1.json`);
  if (!res.ok) throw new Error(`Surah ${surah} introduction fetch failed (${res.status})`);
  const text = ((await res.json()).text || '').replace(/<[^>]+>/g, ' ').replace(/\(p-[^)]*\)/g, ' ');
  const end = text.search(COMMENTARY_START);
  const intro = end > 0 ? text.slice(0, end).replace(EDGE_BISMILLAH, '').trim() : '';
  return formatStudyTextToHtml(intro);
});

const loadEnglishSurahInfo = memoPageLoader(async (surah) => {
  const res = await fetch(`${QURAN_COM_BASE}/chapters/${surah}/info?language=en`);
  if (!res.ok) throw new Error(`Surah ${surah} information fetch failed (${res.status})`);
  const info = (await res.json()).chapter_info;
  const page = new DOMParser().parseFromString(info.text, 'text/html');
  return [...page.body.querySelectorAll('h2, h3, p, li')]
    .filter((el) => el.textContent.trim() && !el.querySelector('p, li'))
    .map((el) => {
      const tag = /^H/.test(el.tagName) ? 'h3' : 'p';
      const text = el.textContent.trim().replace(/^xName$/, 'Name'); // a typo in the source
      return `<${tag}>${escapeHtml(text)}</${tag}>`;
    })
    .join('');
});

/** A surah's introduction as HTML, empty if there is none. */
export function fetchSurahInfo(surah, lang) {
  return lang === 'ar' ? loadArabicSurahInfo(surah) : loadEnglishSurahInfo(surah);
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Helper to strip duplicated Bismillah prefix on Ayah 1 of surahs other than Al-Fatihah & At-Tawbah
 * (since we display Bismillah ornamentally above the surah flow).
 */
export const CANONICAL_BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

function stripArabicDiacritics(s) {
  return s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\u0671/g, '\u0627');
}

/**
 * Normalizes Tanzil/alquran.cloud & Quran.com Uthmani codepoints to match KFGQPC UthmanicHafs1Ver18.woff2.
 * Order matters: \u0652 -> \u06E1 first, then \u06DF -> \u0652; Iqlab & tanween rules match hafsData_v18.
 */
export function normalizeForKfgqpc(text, { nextWordStartsWithBa = null } = {}) {
  if (!text) return '';
  let out = text
    .replace(/\uFEFF/g, '')
    .replace(/\u0652/g, '\u06E1') // sukun circle -> Madani head-of-khah sukun (ۡ)
    .replace(/\u06DF/g, '\u0652') // sifr mustadir -> KFGQPC small zero (ْ)
    .replace(/\u06E3/g, '\u06DC') // small low seen (52:37) -> KFGQPC small seen (ۜ)
    .replace(/\u06EB/g, '\u06EC') // ishmam stop (12:11) -> KFGQPC ishmam dot (۬)
    // Iqlab meem & sequential tanween matching official KFGQPC hafsData_v18
    .replace(/\u064C\u06E2/g, '\u064F\u06E2') // dammatan + high meem -> damma + high meem (أَلِيمُۢ, صُمُّۢ)
    .replace(/\u064B\u06E2/g, '\u064E\u06E2') // fathatan + high meem -> fatha + high meem (أَبَدَۢا)
    .replace(/\u064C\u06ED/g, '\u065E')       // open dammatan -> KFGQPC sequential dammatan (مَّرَضٞ)
    .replace(/\u064B\u06ED/g, '\u0657');      // open fathatan -> KFGQPC sequential fathatan (مَرَضٗا, هُدٗى)

  if (nextWordStartsWithBa === true) {
    out = out.replace(/\u064D[\u06E2\u06ED]$/g, '\u0650\u06ED');
  } else if (nextWordStartsWithBa === false) {
    out = out.replace(/\u064D[\u06E2\u06ED]$/g, '\u0656');
  }

  return out
    .replace(/\u064D[\u06E2\u06ED](?=\s*\u0628)/g, '\u0650\u06ED') // kasratan iqlab before ب -> kasra + low meem (كَافِرِۭ)
    .replace(/\u064D[\u06E2\u06ED]/g, '\u0656'); // remaining open kasratan -> KFGQPC sequential kasratan (كَصَيِّبٖ)
}

export function stripLeadingBismillah(text, surahNum, ayahNum) {
  if (ayahNum !== 1 || surahNum === 1 || surahNum === 9) return text;
  if (text.startsWith(CANONICAL_BISMILLAH)) {
    const rest = text.slice(CANONICAL_BISMILLAH.length).trim();
    if (rest) return rest;
  }
  const words = text.trim().split(/\s+/);
  if (words.length >= 5) {
    const prefix = stripArabicDiacritics(words.slice(0, 4).join(' '));
    if (prefix === 'بسم الله الرحمن الرحيم') {
      return words.slice(4).join(' ');
    }
  }
  return text;
}
