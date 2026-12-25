import { REFERENCE_TABS, TAFSIR_CATALOG } from './meta.js';

const STORAGE_KEY = 'noor-quran-state-v1';

const DEFAULT_STATE = {
  readingMode: 'scroll', // 'scroll' | 'page'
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
  tabOrder: REFERENCE_TABS.map((t) => t.id),
  tafsirOrder: TAFSIR_CATALOG.map((b) => ({ id: b.id, enabled: b.defaultEnabled })),
  selectedTranslationId: 'en.sahih',
  quranFontSize: 32,
  studyFontSize: 16,
  showBreakMeta: true,
  showTafsirPills: true,
  theme: {
    mode: 'light', // 'light' | 'sepia' | 'dark' | 'system' | 'auto'
    autoMethod: 'custom', // 'custom' | 'solar'
    darkStart: '19:00',
    lightStart: '06:30',
    lat: null,
    lng: null,
    overrideTheme: null, // 'light' | 'dark' | null
    overrideUntil: null, // epoch ms | null
  },
  hintDismissed: false,
};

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

  const validBookIds = TAFSIR_CATALOG.map((b) => b.id);
  const savedBooks = Array.isArray(saved.tafsirOrder)
    ? saved.tafsirOrder.filter((item) => item && validBookIds.includes(item.id))
    : [];
  const seenBooks = new Set(savedBooks.map((b) => b.id));
  for (const cat of TAFSIR_CATALOG) {
    if (!seenBooks.has(cat.id)) {
      savedBooks.push({ id: cat.id, enabled: cat.defaultEnabled });
    }
  }

  return {
    readingMode: saved.readingMode === 'page' ? 'page' : 'scroll',
    lastPosition: {
      surah: clampInt(saved.lastPosition?.surah, 1, 114, 1),
      ayah: clampInt(saved.lastPosition?.ayah, 1, 286, 1),
      page: clampInt(saved.lastPosition?.page, 1, 604, 1),
    },
    bookmark: {
      surah: clampInt(saved.bookmark?.surah, 1, 114, 1),
      ayah: clampInt(saved.bookmark?.ayah, 1, 286, 1),
      page: clampInt(saved.bookmark?.page, 1, 604, 1),
      updatedAt: saved.bookmark?.updatedAt || null,
    },
    tabOrder: savedTabs,
    tafsirOrder: savedBooks,
    selectedTranslationId: typeof saved.selectedTranslationId === 'string' ? saved.selectedTranslationId : 'en.sahih',
    quranFontSize: clampInt(saved.quranFontSize, 22, 50, 32),
    studyFontSize: clampInt(saved.studyFontSize, 14, 24, 16),
    showBreakMeta: saved.showBreakMeta !== false,
    showTafsirPills: saved.showTafsirPills !== false,
    theme: {
      ...DEFAULT_STATE.theme,
      ...(saved.theme && typeof saved.theme === 'object' ? saved.theme : {}),
    },
    hintDismissed: Boolean(saved.hintDismissed),
  };
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

let state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    return mergeState(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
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

export function setReadingMode(mode) {
  const next = mode === 'page' ? 'page' : 'scroll';
  if (state.readingMode === next) return;
  state.readingMode = next;
  emit('readingMode');
}

export function setLastPosition(pos) {
  state.lastPosition = {
    surah: clampInt(pos.surah, 1, 114, state.lastPosition.surah),
    ayah: clampInt(pos.ayah, 1, 286, state.lastPosition.ayah),
    page: clampInt(pos.page, 1, 604, state.lastPosition.page),
  };
  persist(); // quiet persist without re-rendering heavy lists
}

// Overwrites the single "Currently Reading" bookmark immediately
export function setBookmark({ surah, ayah, page }) {
  state.bookmark = {
    surah: clampInt(surah, 1, 114, 1),
    ayah: clampInt(ayah, 1, 286, 1),
    page: clampInt(page, 1, 604, 1),
    updatedAt: Date.now(),
  };
  emit('bookmark');
}

export function setTabOrder(order) {
  state.tabOrder = [...order];
  emit('tabOrder');
}

export function setTafsirOrder(order) {
  state.tafsirOrder = order.map((b) => ({ id: b.id, enabled: Boolean(b.enabled) }));
  emit('tafsirOrder');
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
  state.theme = {
    ...state.theme,
    ...partial,
  };
  emit('theme');
}

export function dismissHint() {
  if (state.hintDismissed) return;
  state.hintDismissed = true;
  persist();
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
