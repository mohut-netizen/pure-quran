import { RECITERS, REFERENCE_TABS, TAFSIR_CATALOG, REPLACED_TRANSLATIONS, TRANSLATION_CATALOG, getSurahMeta } from './meta.js';

const STORAGE_KEY = 'safa-quran-state-v1';
const OLD_STORAGE_KEY = 'noor-quran-state-v1'; // the app's earlier name; index.html reads both too
let storageKey = STORAGE_KEY;

const DEFAULT_TAFSIR_BY_LANG = {
  en: ['en-tafsir-al-mukhtasar', 'en-tafsir-maarif-ul-quran'],
  ar: ['ar-tafsir-muyassar', 'ar-tafseer-al-saddi'],
};

function buildDefaultTafsirOrder(lang = 'en') {
  const picks = DEFAULT_TAFSIR_BY_LANG[lang === 'ar' ? 'ar' : 'en'];
  const pickSet = new Set(picks);
  const rest = TAFSIR_CATALOG.filter((b) => !pickSet.has(b.id)).map((b) => ({
    id: b.id,
    enabled: false,
  }));
  return [
    ...picks.map((id) => ({ id, enabled: true })),
    ...rest,
  ];
}

// Choices on the Customize UI screen: the bars' items and the language of surah names
const DEFAULT_BOTTOM_BAR = { theme: true, layout: true, listen: true, feedback: true, hizb: false, arabicSurah: false, search: true };

const MAX_PREVIOUS_BOOKMARKS = 2;
const MAX_RECENT_SEARCHES = 5;

export const READING_MODES = ['scroll', 'page', 'translation'];

/** A mouse or trackpad is the main way to point. css/styles.css has the same condition. */
export const mouseQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

/** A window with a mouse and room for the mushaf's lines. css/styles.css has the same condition. */
export const desktopQuery = window.matchMedia('(min-width: 860px) and (min-height: 500px) and (hover: hover) and (pointer: fine)');

/** A phone or tablet held sideways, where one-screen Mushaf View scrolls. css/styles.css has the same condition. */
export const sidewaysQuery = window.matchMedia('(orientation: landscape) and (max-height: 499px), (orientation: landscape) and (pointer: coarse)');

/** The layout on screen. On desktop, Continuous Scroll and the one-screen Mushaf View are one. */
export function getReadingMode() {
  return desktopQuery.matches && state.readingMode === 'page' ? 'scroll' : state.readingMode;
}

/** Whether Continuous Scroll stops at the surah's end. Not on desktop, whose Mushaf pages can hold several surahs. */
export function showsOneSurah() {
  return state.oneSurah && getReadingMode() === 'scroll' && !desktopQuery.matches;
}

const DEFAULT_STATE = {
  language: 'en', // 'en' | 'ar'
  readingMode: 'scroll', // one of READING_MODES
  oneSurah: false,
  surahPlaces: {}, // { surah: { ayah, offset } }: where each was left, while only one is shown
  translationView: { arabic: true, transliteration: false }, // shown with the translation in Translation Mode
  lastPosition: {
    surah: 1,
    ayah: 1,
    page: 1,
  },
  // Strictly ONE active "Currently Reading" bookmark (overwrite only)
  bookmark: {
    surah: 1,
    ayah: 1,
    page: 1,
    updatedAt: null,
  },
  // The places the bookmark was moved from, newest first
  previousBookmarks: [],
  // Verses kept with the Save button, newest first: { surah, ayah, text, note }
  savedVerses: [],
  recentSearches: [], // newest first
  pinnedSurahs: [], // surah numbers, oldest pin first
  tabOrder: REFERENCE_TABS.map((t) => t.id),
  hiddenTabs: [],
  tabOrderChosen: false, // the reader moved a tab, so the order no longer follows the language
  wbwChosen: false, // the reader turned Word-by-Word on or off
  translationOrder: TRANSLATION_CATALOG.map((b) => ({ id: b.id, enabled: b.defaultEnabled })),
  tafsirOrder: buildDefaultTafsirOrder('en'),
  selectedTranslationId: 'en.sahih',
  quranFontSize: 32,
  studyFontSize: 16,
  tajweedEnabled: false,
  arabicFont: 'madinah', // 'madinah' | 'bold' | 'indopak'
  showBreakMeta: true,
  showTafsirPills: true,
  bottomBar: { ...DEFAULT_BOTTOM_BAR },
  // Shown above a clicked word, with a mouse; null follows the app's language
  wordTranslation: null,
  wordArabicMeaning: null,
  doubleTap: 'bookmark', // what double-tapping a verse does: 'bookmark' | 'save'
  theme: {
    mode: 'light', // 'light' | 'sepia' | 'dark' | 'system' | 'auto'
    preferredLightTheme: 'light', // 'light' | 'sepia'
    autoMethod: 'custom', // 'custom' | 'solar'
    darkStart: '19:00',
    lightStart: '06:30',
    lat: null,
    lng: null,
    overrideTheme: null, // 'light' | 'dark' | null
    overrideUntil: null, // epoch ms | null
  },
  wordHintSeen: false,
  onboardingCompleted: false,
  showWhatsNew: true, // after an update
  debugMode: false, // see debug.js
  shareLink: false, // shared and copied text ends with a link to the verse
  whatsNewSeen: 0, // the latest release whose highlights were shown
  audio: {
    reciter: 'ar.alafasy',
    speed: 1,
    mode: 'continuous', // what Play does: 'continuous' | 'single'
    pinned: [], // reciter ids, oldest pin first
  },
};

function mergeBookmark(saved) {
  return {
    surah: clampInt(saved?.surah, 1, 114, 1),
    ayah: clampInt(saved?.ayah, 1, 286, 1),
    page: clampInt(saved?.page, 1, 604, 1),
    updatedAt: Number(saved?.updatedAt) || null,
  };
}

const DEFAULT_TAB_ORDERS = [
  ['translation', 'tafsir', 'wbw', 'arabic_dict', 'asbab'],
  ['tafsir', 'wbw', 'arabic_dict', 'asbab', 'translation'],
].map((ids) => ids.join());

const withWordTabs = (order, first, second) =>
  order.map((id) => (id === 'wbw' || id === 'arabic_dict' ? null : id))
    .map((id, i, ids) => id ?? (ids.indexOf(null) === i ? first : second));

/** Whether an order saved before `tabOrderChosen` existed was the reader's own. */
const isOwnTabOrder = (order) => !DEFAULT_TAB_ORDERS.includes(withWordTabs(order, 'wbw', 'arabic_dict').join());

/**
 * Until the reader changes them, the two word tabs follow the language: Arabic puts the Arabic Dictionary
 * first and, on desktop, where clicking a word does the same, leaves out Word-by-Word with its English.
 */
function arrangeWordTabs(s) {
  const isArabic = s.language === 'ar';
  if (!s.tabOrderChosen) {
    s.tabOrder = isArabic
      ? withWordTabs(s.tabOrder, 'arabic_dict', 'wbw')
      : withWordTabs(s.tabOrder, 'wbw', 'arabic_dict');
  }
  if (!s.wbwChosen) {
    const others = s.hiddenTabs.filter((id) => id !== 'wbw');
    const isLeftOut = isArabic && desktopQuery.matches && others.length < s.tabOrder.length - 1;
    s.hiddenTabs = isLeftOut ? [...others, 'wbw'] : others;
  }
  return s;
}

function mergeState(saved) {
  if (!saved || typeof saved !== 'object') {
    return structuredClone(DEFAULT_STATE);
  }

  const validTabIds = REFERENCE_TABS.map((t) => t.id);
  const savedTabs = Array.isArray(saved.tabOrder)
    ? saved.tabOrder.filter((id) => validTabIds.includes(id))
    : [];
  for (const id of validTabIds) {
    if (!savedTabs.includes(id)) savedTabs.push(id);
  }

  const validTransIds = TRANSLATION_CATALOG.map((b) => b.id);
  const savedTrans = Array.isArray(saved.translationOrder)
    ? saved.translationOrder
      .map((item) => (item && REPLACED_TRANSLATIONS[item.id] ? { ...item, id: REPLACED_TRANSLATIONS[item.id] } : item))
      .filter((item) => item && validTransIds.includes(item.id))
    : [];
  const seenTrans = new Set(savedTrans.map((b) => b.id));
  for (const cat of TRANSLATION_CATALOG) {
    if (!seenTrans.has(cat.id)) {
      savedTrans.push({ id: cat.id, enabled: cat.defaultEnabled });
    }
  }
  // A reader whose only translation has been taken out of the app gets the default one
  if (!savedTrans.some((b) => b.enabled) && saved.translationOrder?.some?.((item) => item?.enabled)) {
    savedTrans.find((b) => b.id === 'en.sahih').enabled = true;
  }

  const validBookIds = TAFSIR_CATALOG.map((b) => b.id);
  const savedBooks = Array.isArray(saved.tafsirOrder)
    ? saved.tafsirOrder.filter((item) => item && validBookIds.includes(item.id))
    : [];
  const seenBooks = new Set(savedBooks.map((b) => b.id));
  for (const cat of TAFSIR_CATALOG) {
    if (!seenBooks.has(cat.id)) {
      savedBooks.push({ id: cat.id, enabled: false });
    }
  }

  let savedHidden = Array.isArray(saved.hiddenTabs)
    ? [...new Set(saved.hiddenTabs.filter((id) => validTabIds.includes(id)))]
    : [];
  // Safety: auto-hide Translation / Tafsir if 0 items enabled (when another tab stays visible)
  const hasEnabledTrans = savedTrans.some((b) => b.enabled);
  const hasEnabledTafsir = savedBooks.some((b) => b.enabled);
  if (!hasEnabledTrans && !savedHidden.includes('translation') && validTabIds.length - savedHidden.length > 1) {
    savedHidden.push('translation');
  }
  if (!hasEnabledTafsir && !savedHidden.includes('tafsir') && validTabIds.length - savedHidden.length > 1) {
    savedHidden.push('tafsir');
  }
  // Safety: never allow every tab to be hidden
  if (savedHidden.length >= validTabIds.length) {
    savedHidden = savedHidden.filter((id) => id !== savedTabs[0]);
  }

  return arrangeWordTabs({
    language: saved.language === 'ar' ? 'ar' : 'en',
    readingMode: READING_MODES.includes(saved.readingMode) ? saved.readingMode : 'scroll',
    oneSurah: saved.oneSurah === true,
    surahPlaces: mergeSurahPlaces(saved.surahPlaces),
    translationView: {
      arabic: saved.translationView?.arabic !== false,
      transliteration: saved.translationView?.transliteration === true,
    },
    lastPosition: {
      surah: clampInt(saved.lastPosition?.surah, 1, 114, 1),
      ayah: clampInt(saved.lastPosition?.ayah, 1, 286, 1),
      page: clampInt(saved.lastPosition?.page, 1, 604, 1),
      offset: clampOffset(saved.lastPosition?.offset),
    },
    bookmark: mergeBookmark(saved.bookmark),
    previousBookmarks: Array.isArray(saved.previousBookmarks)
      ? saved.previousBookmarks.filter((b) => b?.updatedAt).slice(0, MAX_PREVIOUS_BOOKMARKS).map(mergeBookmark)
      : [],
    savedVerses: mergeSavedVerses(saved.savedVerses),
    recentSearches: Array.isArray(saved.recentSearches)
      ? saved.recentSearches.filter((q) => typeof q === 'string' && q).slice(0, MAX_RECENT_SEARCHES)
      : [],
    pinnedSurahs: Array.isArray(saved.pinnedSurahs)
      ? [...new Set(saved.pinnedSurahs)].filter((n) => Number.isInteger(n) && n >= 1 && n <= 114)
      : [],
    tabOrder: savedTabs,
    hiddenTabs: savedHidden,
    tabOrderChosen: saved.tabOrderChosen ?? isOwnTabOrder(savedTabs),
    wbwChosen: saved.wbwChosen ?? savedHidden.includes('wbw'),
    translationOrder: savedTrans,
    tafsirOrder: savedBooks,
    selectedTranslationId: typeof saved.selectedTranslationId === 'string' ? saved.selectedTranslationId : 'en.sahih',
    quranFontSize: clampInt(saved.quranFontSize, 22, 50, 32),
    studyFontSize: clampInt(saved.studyFontSize, 14, 24, 16),
    tajweedEnabled: Boolean(saved.tajweedEnabled),
    arabicFont: ['bold', 'indopak'].includes(saved.arabicFont) ? saved.arabicFont : 'madinah',
    showBreakMeta: saved.showBreakMeta !== false,
    showTafsirPills: saved.showTafsirPills !== false,
    bottomBar: Object.fromEntries(
      Object.entries(DEFAULT_BOTTOM_BAR).map(([item, shown]) => [
        item,
        typeof saved.bottomBar?.[item] === 'boolean' ? saved.bottomBar[item] : shown,
      ])
    ),
    doubleTap: saved.doubleTap === 'save' ? 'save' : 'bookmark',
    theme: {
      ...DEFAULT_STATE.theme,
      ...(saved.theme && typeof saved.theme === 'object' ? saved.theme : {}),
      preferredLightTheme:
        saved.theme?.preferredLightTheme === 'sepia' ||
        (!saved.theme?.preferredLightTheme && saved.theme?.mode === 'sepia')
          ? 'sepia'
          : 'light',
    },
    wordHintSeen: Boolean(saved.wordHintSeen),
    wordTranslation: typeof saved.wordTranslation === 'boolean' ? saved.wordTranslation : null,
    wordArabicMeaning: typeof saved.wordArabicMeaning === 'boolean' ? saved.wordArabicMeaning : null,
    onboardingCompleted: Boolean(saved.onboardingCompleted),
    showWhatsNew: saved.showWhatsNew !== false,
    debugMode: saved.debugMode === true,
    shareLink: saved.shareLink === true,
    whatsNewSeen: clampInt(saved.whatsNewSeen, 0, 1e6, 0),
    audio: {
      reciter: typeof saved.audio?.reciter === 'string' ? saved.audio.reciter : 'ar.alafasy',
      speed: clampAudioSpeed(saved.audio?.speed),
      mode: saved.audio?.mode === 'single' ? 'single' : 'continuous',
      pinned: Array.isArray(saved.audio?.pinned)
        ? [...new Set(saved.audio.pinned)].filter((id) => RECITERS.some((r) => r.id === id))
        : [],
    },
  });
}

function mergeSavedVerses(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .filter((v) => {
      const inQuran = Number.isInteger(v?.surah) && v.surah >= 1 && v.surah <= 114
        && Number.isInteger(v.ayah) && v.ayah >= 1 && v.ayah <= getSurahMeta(v.surah).v;
      const key = `${v?.surah}:${v?.ayah}`;
      if (!inQuran || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((v) => ({
      surah: v.surah,
      ayah: v.ayah,
      text: typeof v.text === 'string' ? v.text : '',
      note: typeof v.note === 'string' ? v.note : '',
      question: v.question === true && Boolean(v.note),
    }));
}

function clampAudioSpeed(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1;
  return Math.max(0.5, Math.min(1.5, Math.round(n * 100) / 100));
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

let state = loadState();
const listeners = new Set();

/** The translation in the phone's or browser's own language; none for English and Arabic, which the app is in. */
function getDeviceTranslationId() {
  const languages = (navigator.languages?.length ? navigator.languages : [navigator.language || 'en']).map((tag) => {
    const code = tag.toLowerCase().split(/[-_]/)[0];
    if (code === 'in') return 'id'; // Indonesian's older code
    if (code === 'zh') return 'zh-CN'; // the one Chinese translation is in simplified characters
    return code;
  });
  const known = languages.find((code) => code === 'ar' || TRANSLATION_CATALOG.some((b) => b.lang === code));
  if (!known || known === 'en' || known === 'ar') return null;
  return TRANSLATION_CATALOG.find((b) => b.lang === known).id;
}

/** A new reader's translations: the app language's, with the device language's above them. */
function buildFirstTranslationOrder(lang) {
  const deviceId = getDeviceTranslationId();
  const order = TRANSLATION_CATALOG.map((b) => ({ id: b.id, enabled: b.id === deviceId || (lang !== 'ar' && b.defaultEnabled) }));
  return [...order.filter((b) => b.id === deviceId), ...order.filter((b) => b.id !== deviceId)];
}

function newReaderState() {
  return { ...structuredClone(DEFAULT_STATE), translationOrder: buildFirstTranslationOrder('en') };
}

/** Moves what was saved under the app's earlier name. If the device has no room to, the old name stays in use. */
function moveOldState() {
  const old = localStorage.getItem(OLD_STORAGE_KEY);
  if (old === null || localStorage.getItem(STORAGE_KEY) !== null) return;
  try {
    localStorage.setItem(STORAGE_KEY, old);
    localStorage.removeItem(OLD_STORAGE_KEY);
  } catch {
    storageKey = OLD_STORAGE_KEY;
  }
}

function loadState() {
  try {
    moveOldState();
    const raw = localStorage.getItem(storageKey);
    if (!raw) return newReaderState();
    return mergeState(JSON.parse(raw));
  } catch (err) {
    console.error('Failed to load saved state:', err);
    return structuredClone(DEFAULT_STATE);
  }
}

/** How much of the verse is scrolled past the top, as a share of its height (below 0 or above 1: the space around it). */
function mergeSurahPlaces(saved) {
  const places = {};
  for (const [surah, place] of Object.entries(saved && typeof saved === 'object' ? saved : {})) {
    const n = Number(surah);
    if (!Number.isInteger(n) || n < 1 || n > 114 || !place) continue;
    places[n] = { ayah: clampInt(place.ayah, 1, 286, 1), offset: clampOffset(place.offset) };
  }
  return places;
}

function clampOffset(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(-10, Math.min(10, n)) : 0;
}

let isErased = false; // stops the closing page from saving its state again after a reset

/** Returns whether the state was stored; it isn't when the device's storage is full. */
function persist() {
  if (isErased) return false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(changeKey) {
  persist();
  for (const fn of listeners) {
    try {
      fn(state, changeKey);
    } catch (err) {
      console.error('Store listener error:', err);
    }
  }
}

export function getLanguage() {
  return state.language === 'ar' ? 'ar' : 'en';
}

export function setLanguage(lang) {
  const next = lang === 'ar' ? 'ar' : 'en';
  if (state.language === next) return;
  state.language = next;
  emit('language');
}

/** The colors are made for the Madinah spelling. */
export function showsTajweed() {
  return state.tajweedEnabled && state.arabicFont !== 'indopak';
}

export function setArabicFont(font) {
  state.arabicFont = font;
  emit('arabicFont');
}

export function setTajweedEnabled(enabled) {
  const next = Boolean(enabled);
  if (state.tajweedEnabled === next) return;
  state.tajweedEnabled = next;
  emit('tajweed');
}

export function setBottomBarItem(item, shown) {
  if (!(item in DEFAULT_BOTTOM_BAR)) return;
  state.bottomBar = { ...state.bottomBar, [item]: Boolean(shown) };
  emit('bottomBar');
}

export function resetBottomBar() {
  state.bottomBar = { ...DEFAULT_BOTTOM_BAR };
  emit('bottomBar');
}

export function setReadingMode(mode) {
  const next = READING_MODES.includes(mode) ? mode : 'scroll';
  if (state.readingMode === next) return;
  state.readingMode = next;
  emit('readingMode');
}

export function setOneSurah(isOn) {
  state.oneSurah = Boolean(isOn);
  emit('oneSurah');
}

/** Remembers where a surah was left; without a place, it opens at its start. */
export function setSurahPlace(surah, place = null) {
  const { [surah]: _, ...others } = state.surahPlaces;
  state.surahPlaces = place ? { ...others, [surah]: { ayah: place.ayah, offset: clampOffset(place.offset) } } : others;
  persist();
}

export function setTranslationView(partial) {
  state.translationView = { ...state.translationView, ...partial };
  emit('translationView');
}

export function setLastPosition(pos) {
  state.lastPosition = {
    surah: clampInt(pos.surah, 1, 114, state.lastPosition.surah),
    ayah: clampInt(pos.ayah, 1, 286, state.lastPosition.ayah),
    page: clampInt(pos.page, 1, 604, state.lastPosition.page),
    offset: clampOffset(pos.offset),
  };
  persist(); // quiet persist without re-rendering heavy lists
}

// Overwrites the single "Currently Reading" bookmark immediately
export function setBookmark({ surah, ayah, page }) {
  const old = state.bookmark;
  const isAt = (b) => b.surah === surah && b.ayah === ayah;
  // A new reader's bookmark has no date: it was never placed, so it isn't kept
  const replaced = old.updatedAt && !isAt(old) ? [old] : [];
  state.previousBookmarks = [...replaced, ...state.previousBookmarks.filter((b) => !isAt(b))].slice(0, MAX_PREVIOUS_BOOKMARKS);
  state.bookmark = mergeBookmark({ surah, ayah, page, updatedAt: Date.now() });
  emit('bookmark');
}

/** Puts back a bookmark that was replaced by mistake, and the list of those before it. */
export function restoreBookmark({ bookmark, previousBookmarks }) {
  state.bookmark = bookmark;
  state.previousBookmarks = previousBookmarks;
  emit('bookmark');
}

export function addRecentSearch(query) {
  const others = state.recentSearches.filter((q) => q.toLowerCase() !== query.toLowerCase());
  state.recentSearches = [query, ...others].slice(0, MAX_RECENT_SEARCHES);
  emit('recentSearches');
}

export function clearRecentSearches() {
  state.recentSearches = [];
  emit('recentSearches');
}

export function toggleSurahPin(surah) {
  const isPinned = !state.pinnedSurahs.includes(surah);
  state.pinnedSurahs = isPinned ? [...state.pinnedSurahs, surah] : state.pinnedSurahs.filter((n) => n !== surah);
  emit('pinnedSurahs');
  return isPinned;
}

export function setDoubleTap(action) {
  state.doubleTap = action === 'save' ? 'save' : 'bookmark';
  emit('doubleTap');
}

export function getSavedVerse(surah, ayah) {
  return state.savedVerses.find((v) => v.surah === surah && v.ayah === ayah) || null;
}

/** Replaces the saved verses, or keeps the old ones and returns false if they can't be stored. */
function storeSavedVerses(next) {
  const previous = state.savedVerses;
  state.savedVerses = next;
  if (persist()) return true;
  state.savedVerses = previous;
  return false;
}

export function saveVerse({ surah, ayah, text = '', note = '', question = false }) {
  if (getSavedVerse(surah, ayah)) return true;
  return storeSavedVerses([{ surah, ayah, text, note, question }, ...state.savedVerses]);
}

export function unsaveVerse(surah, ayah) {
  return storeSavedVerses(state.savedVerses.filter((v) => v.surah !== surah || v.ayah !== ayah));
}

export function deleteAllSavedVerses() {
  return storeSavedVerses([]);
}

/** Changes a saved verse's note, whether the note is a question, or its stored text. */
export function updateSavedVerse(surah, ayah, changes) {
  return storeSavedVerses(
    state.savedVerses.map((v) => (v.surah === surah && v.ayah === ayah ? { ...v, ...changes } : v))
  );
}

const SAVED_FILE_KIND = 'safa-quran-saved-verses';
const OLD_SAVED_FILE_KIND = 'pure-quran-saved-verses'; // files exported before the app was renamed

export function exportSavedVerses() {
  return JSON.stringify({ kind: SAVED_FILE_KIND, savedVerses: state.savedVerses }, null, 2);
}

/** Keeps every paragraph of both notes, without repeating the ones they share. */
function combineNotes(current, imported) {
  const split = (note) => note.replace(/\r\n?/g, '\n').split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  const known = new Set(split(current));
  return [current, ...split(imported).filter((part) => !known.has(part))].filter(Boolean).join('\n\n');
}

/**
 * Adds an exported file's verses to the saved ones; nothing already saved is removed.
 * Returns how many verses are new, or an error: 'invalid' file or 'full' storage.
 */
export function importSavedVerses(fileText) {
  let imported;
  try {
    const data = JSON.parse(fileText);
    if (![SAVED_FILE_KIND, OLD_SAVED_FILE_KIND].includes(data?.kind) || !Array.isArray(data.savedVerses)) return { error: 'invalid' };
    imported = mergeSavedVerses(data.savedVerses);
  } catch {
    return { error: 'invalid' };
  }
  const byRef = new Map(imported.map((v) => [`${v.surah}:${v.ayah}`, v]));
  const current = state.savedVerses.map((v) => {
    const match = byRef.get(`${v.surah}:${v.ayah}`);
    if (!match) return v;
    const note = combineNotes(v.note, match.note);
    // An older file must not reopen a question that has been answered here since
    const question = v.question || (match.question && note !== v.note);
    return { ...v, text: v.text || match.text, note, question };
  });
  const added = imported.filter((v) => !getSavedVerse(v.surah, v.ayah));
  return storeSavedVerses([...current, ...added]) ? { added: added.length } : { error: 'full' };
}

/**
 * Show or hide a Verse Study tab. Always keeps at least 1 tab visible.
 * Returns true if updated, false if blocked (last visible tab).
 */
export function setTabVisibility(tabId, visible) {
  const validIds = REFERENCE_TABS.map((t) => t.id);
  if (!validIds.includes(tabId)) return false;

  const hidden = new Set(state.hiddenTabs);
  if (visible) {
    // Prevent enabling Translation or Tafsir Books when 0 items are enabled
    if (tabId === 'translation' && getEnabledTranslations().length === 0) return false;
    if (tabId === 'tafsir' && getEnabledTafsirBooks().length === 0) return false;
    if (!hidden.has(tabId)) return true;
    hidden.delete(tabId);
  } else {
    const visibleCount = state.tabOrder.filter((id) => !hidden.has(id)).length;
    if (!hidden.has(tabId) && visibleCount <= 1) {
      return false;
    }
    hidden.add(tabId);
  }

  state.hiddenTabs = [...hidden];
  if (tabId === 'wbw') state.wbwChosen = true;
  emit('tabOrder');
  return true;
}

/**
 * Reorder only the currently visible tabs (preserving hidden tabs in order).
 */
export function setVisibleTabOrder(visibleIds) {
  const hiddenSet = new Set(state.hiddenTabs);
  const validSet = new Set(REFERENCE_TABS.map((t) => t.id));
  const cleanVisible = visibleIds.filter((id) => validSet.has(id) && !hiddenSet.has(id));
  const missingVisible = state.tabOrder.filter((id) => !hiddenSet.has(id) && !cleanVisible.includes(id));
  const hiddenIds = state.tabOrder.filter((id) => hiddenSet.has(id));
  state.tabOrder = [...cleanVisible, ...missingVisible, ...hiddenIds];
  state.tabOrderChosen = true;
  emit('tabOrder');
}

/**
 * Reset study tabs to defaults for the current language.
 * Keeps Translation / Tafsir hidden if 0 items are enabled inside them.
 */
export function resetTabsToDefault() {
  const base = REFERENCE_TABS.map((t) => t.id);
  // In Arabic it starts with tafsir, unless the device's own language has a translation on
  const leadsWithTranslation = getEnabledTranslations().some((b) => b.id === getDeviceTranslationId());
  if (state.language === 'ar' && !leadsWithTranslation) {
    const rest = base.filter((id) => id !== 'tafsir' && id !== 'translation');
    state.tabOrder = ['tafsir', ...rest, 'translation'];
  } else {
    state.tabOrder = base;
  }
  const hidden = [];
  if (getEnabledTranslations().length === 0) hidden.push('translation');
  if (getEnabledTafsirBooks().length === 0) hidden.push('tafsir');
  state.hiddenTabs = hidden;
  state.tabOrderChosen = false;
  state.wbwChosen = false;
  arrangeWordTabs(state);
  emit('tabOrder');
}

/** Study tab defaults for the language chosen on a first start. Arabic starts without the English translation. */
export function applyFirstRunDefaults(lang) {
  state.translationOrder = buildFirstTranslationOrder(lang);
  state.tafsirOrder = buildDefaultTafsirOrder(lang);
  emit('translationOrder');
  emit('tafsirOrder');
  resetTabsToDefault();
}

/**
 * Switching language later keeps the reader's own setup. Tafsir books follow the
 * language only while they are an untouched default set, and English turns on
 * its default translation when none is enabled. The word tabs: see arrangeWordTabs.
 */
export function adaptToLanguageSwitch(lang) {
  const enabledBooks = state.tafsirOrder.filter((b) => b.enabled).map((b) => b.id).join();
  if (Object.values(DEFAULT_TAFSIR_BY_LANG).some((ids) => ids.join() === enabledBooks)) {
    state.tafsirOrder = buildDefaultTafsirOrder(lang);
    emit('tafsirOrder');
  }
  if (lang !== 'ar' && getEnabledTranslations().length === 0) {
    state.translationOrder = TRANSLATION_CATALOG.map((b) => ({ id: b.id, enabled: b.defaultEnabled }));
    state.tabOrder = ['translation', ...state.tabOrder.filter((id) => id !== 'translation')];
    state.hiddenTabs = state.hiddenTabs.filter((id) => id !== 'translation');
    emit('translationOrder');
  }
  arrangeWordTabs(state);
  emit('tabOrder');
}

export function setOnboardingCompleted(done = true) {
  state.onboardingCompleted = Boolean(done);
  persist();
}

export function setShareLink(include) {
  state.shareLink = Boolean(include);
  persist();
}

export function setShowWhatsNew(show) {
  state.showWhatsNew = Boolean(show);
  persist();
}

export function setDebugMode(on) {
  state.debugMode = Boolean(on);
  persist();
}

export function setWhatsNewSeen(release) {
  state.whatsNewSeen = release;
  persist();
}

let triedTranslation = null; // turned on for Study Mode only by picking it for Translation Mode

/**
 * Makes a book the one Translation Mode shows, which is also the first in Study Mode. Trying several
 * leaves only the last one on there. With no translation on in Study Mode, it stays that way.
 */
export function setReaderTranslation(id) {
  const order = state.translationOrder;
  const isInStudy = order.some((b) => b.enabled);
  const isNew = isInStudy && (id === triedTranslation || !order.find((b) => b.id === id).enabled);
  const others = order.filter((b) => b.id !== id).map((b) => (b.id === triedTranslation ? { ...b, enabled: false } : b));
  setTranslationOrder([{ id, enabled: isInStudy }, ...others]);
  triedTranslation = isNew ? id : null;
}

export function setTranslationOrder(order) {
  triedTranslation = null;
  const prevEnabled = state.translationOrder.filter((b) => b.enabled).length;
  state.translationOrder = order.map((b) => ({ id: b.id, enabled: Boolean(b.enabled) }));
  const nextEnabled = state.translationOrder.filter((b) => b.enabled).length;

  let tabsChanged = false;
  if (prevEnabled > 0 && nextEnabled === 0) {
    // Auto-hide Translation tab when 0 translations remain enabled (keep >= 1 active tab)
    const hidden = new Set(state.hiddenTabs);
    const visibleCount = state.tabOrder.filter((id) => !hidden.has(id)).length;
    if (!hidden.has('translation') && visibleCount > 1) {
      hidden.add('translation');
      state.hiddenTabs = [...hidden];
      tabsChanged = true;
    }
  } else if (prevEnabled === 0 && nextEnabled > 0 && state.hiddenTabs.includes('translation')) {
    state.hiddenTabs = state.hiddenTabs.filter((id) => id !== 'translation');
    tabsChanged = true;
  }

  emit('translationOrder');
  if (tabsChanged) emit('tabOrder');
}

export function setTafsirOrder(order) {
  const prevEnabled = state.tafsirOrder.filter((b) => b.enabled).length;
  state.tafsirOrder = order.map((b) => ({ id: b.id, enabled: Boolean(b.enabled) }));
  const nextEnabled = state.tafsirOrder.filter((b) => b.enabled).length;

  let tabsChanged = false;
  if (prevEnabled > 0 && nextEnabled === 0) {
    const hidden = new Set(state.hiddenTabs);
    const visibleCount = state.tabOrder.filter((id) => !hidden.has(id)).length;
    if (!hidden.has('tafsir') && visibleCount > 1) {
      hidden.add('tafsir');
      state.hiddenTabs = [...hidden];
      tabsChanged = true;
    }
  } else if (prevEnabled === 0 && nextEnabled > 0 && state.hiddenTabs.includes('tafsir')) {
    state.hiddenTabs = state.hiddenTabs.filter((id) => id !== 'tafsir');
    tabsChanged = true;
  }

  emit('tafsirOrder');
  if (tabsChanged) emit('tabOrder');
}

export function setSelectedTranslation(id) {
  state.selectedTranslationId = id;
  persist();
}

export function setTypography({ quranFontSize, studyFontSize }) {
  if (quranFontSize !== undefined) {
    state.quranFontSize = clampInt(quranFontSize, 22, 50, 32);
  }
  if (studyFontSize !== undefined) {
    state.studyFontSize = clampInt(studyFontSize, 14, 24, 16);
  }
  emit('typography');
}

export function setDisplayPrefs({ showBreakMeta, showTafsirPills }) {
  if (showBreakMeta !== undefined) state.showBreakMeta = Boolean(showBreakMeta);
  if (showTafsirPills !== undefined) state.showTafsirPills = Boolean(showTafsirPills);
  emit('displayPrefs');
}

export function updateThemePrefs(partial) {
  const next = {
    ...state.theme,
    ...partial,
  };
  if (partial && (partial.mode === 'light' || partial.mode === 'sepia')) {
    next.preferredLightTheme = partial.mode;
  }
  if (partial && partial.preferredLightTheme !== undefined) {
    next.preferredLightTheme = partial.preferredLightTheme === 'sepia' ? 'sepia' : 'light';
  }
  state.theme = next;
  emit('theme');
}

/** Erases everything this app saved. Other sites on the same address keep their data. */
export async function eraseSavedData() {
  isErased = true;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(OLD_STORAGE_KEY);
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.unregister();
    const names = (await window.caches?.keys()) || [];
    await Promise.all(names.filter((name) => /^(safa|noor)-quran-/.test(name)).map((name) => caches.delete(name)));
  } catch {
    // The saved settings are already gone; offline copies refresh by themselves
  }
}

export function markWordHintSeen() {
  state.wordHintSeen = true;
  persist();
}

/** `key`: 'wordTranslation' (on by default in English) or 'wordArabicMeaning' (on by default in Arabic). */
export function showsAboveWord(key) {
  return state[key] ?? (key === 'wordArabicMeaning') === (state.language === 'ar');
}

export function toggleAboveWord(key) {
  state[key] = !showsAboveWord(key);
  emit(key);
}

export function updateAudioPrefs(partial) {
  const next = { ...state.audio, ...partial };
  next.speed = clampAudioSpeed(next.speed);
  state.audio = next;
  emit('audio');
}

export function toggleReciterPin(id) {
  const { pinned } = state.audio;
  const isPinned = !pinned.includes(id);
  updateAudioPrefs({ pinned: isPinned ? [...pinned, id] : pinned.filter((p) => p !== id) });
  return isPinned;
}

export function getEnabledTranslations() {
  const byId = new Map(TRANSLATION_CATALOG.map((b) => [b.id, b]));
  return state.translationOrder
    .filter((item) => item.enabled && byId.has(item.id))
    .map((item) => byId.get(item.id));
}

/** Translation Mode shows the top translation, even when none is enabled for Study Mode. */
export function getReaderTranslation() {
  return getEnabledTranslations()[0] || TRANSLATION_CATALOG.find((b) => b.id === state.translationOrder[0].id);
}

export function getEnabledTafsirBooks() {
  const byId = new Map(TAFSIR_CATALOG.map((b) => [b.id, b]));
  return state.tafsirOrder
    .filter((item) => item.enabled && byId.has(item.id))
    .map((item) => byId.get(item.id));
}

export function getOrderedTabs() {
  const byId = new Map(REFERENCE_TABS.map((t) => [t.id, t]));
  return state.tabOrder.map((id) => byId.get(id)).filter(Boolean);
}

export function getVisibleTabs() {
  const hidden = new Set(state.hiddenTabs || []);
  const ordered = getOrderedTabs();
  const visible = ordered.filter((t) => !hidden.has(t.id));
  return visible.length ? visible : ordered.slice(0, 1);
}

export function getHiddenTabs() {
  const hidden = new Set(state.hiddenTabs || []);
  return getOrderedTabs().filter((t) => hidden.has(t.id));
}

/** A page left open since before the rename still saves under the old name: its saved verses are added to these. */
function addVersesFromOldPage() {
  if (storageKey === OLD_STORAGE_KEY) return;
  try {
    const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY));
    if (!old) return;
    const result = importSavedVerses(JSON.stringify({ kind: SAVED_FILE_KIND, savedVerses: old.savedVerses || [] }));
    if (!result.error) localStorage.removeItem(OLD_STORAGE_KEY);
  } catch {
    // Left in place, for the next start
  }
}
addVersesFromOldPage();
