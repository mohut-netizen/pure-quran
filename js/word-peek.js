import { escapeHtml, fetchArabicDictionary, fetchWordByWord, fetchWordTime, findArabicMeaning, wordAudioUrl } from './api.js';
import { t } from './i18n.js';
import { getSavedVerse, getState, showsAboveWord, toggleAboveWord } from './store.js';

const svg = (paths) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICONS = {
  verse: svg('<polygon points="6 4 20 12 6 20 6 4"/>'),
  word: svg('<path d="M4 5v14"/><polygon points="9 5 21 12 9 19 9 5"/>'),
  bookmark: svg('<path d="M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v15.5l-7-4-7 4V5a1.5 1.5 0 0 1 1.5-1.5z"/>'),
  save: svg('<path d="M6.5 3.5h11a2 2 0 0 1 2 2V14l-6 6.5h-7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M19 14h-3.5a2 2 0 0 0-2 2v4"/>'),
  arabic: svg('<path d="M5 19.5V5a2 2 0 0 1 2-2h12v18H6.5a1.5 1.5 0 0 1 0-3H19M9 8h6M9 11.5h4"/>'),
  translation: svg('<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>'),
  study: svg('<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20"/>'),
};

const ARABIC_LETTER = /[\u0621-\u063a\u0641-\u064a\u0671]/;

/** The Arabic words of a verse in the scrolling layouts, as ranges. Pause marks standing alone do not count. */
function wordRanges(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement.closest('.ayah-orb, .tj-layers') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const ranges = [];
  let range = null;
  let text = '';
  const finish = () => {
    if (range && ARABIC_LETTER.test(text)) ranges.push(range);
    range = null;
    text = '';
  };
  while (walker.nextNode()) {
    const node = walker.currentNode;
    // Tajweed colors split a word over several text nodes
    const parts = node.parentElement.closest('[data-one-word]') ? /[^]+/g : /\s+|\S+/g;
    for (const { 0: part, index } of node.data.matchAll(parts)) {
      if (!part.trim()) {
        finish();
        continue;
      }
      if (!range) {
        range = document.createRange();
        range.setStart(node, index);
      }
      range.setEnd(node, index + part.length);
      text += part;
    }
  }
  finish();
  return ranges;
}

/** The word under the pointer, in a verse with data-surah and data-ayah (`box` is the element or range it takes up): { surah, ayah, position, box }, or null beside the words. */
export function findWordAt(ayahEl, x, y) {
  const surah = Number(ayahEl.dataset.surah);
  const ayah = Number(ayahEl.dataset.ayah);
  if (ayahEl.classList.contains('mushaf-word')) {
    const position = Number(ayahEl.dataset.word);
    if (!position) return null;
    return { surah, ayah, position, box: ayahEl };
  }

  const arabic = ayahEl.classList.contains('verse-block') ? ayahEl.querySelector('.verse-arabic') : ayahEl;
  if (!arabic) return null;
  let best = null;
  wordRanges(arabic).forEach((range, i) => {
    for (const r of range.getClientRects()) {
      if (x < r.left - 4 || x > r.right + 4 || y < r.top || y > r.bottom) continue;
      // Tall Arabic letters make the lines overlap: the nearest line is meant
      const distance = Math.abs(y - (r.top + r.bottom) / 2) + Math.max(0, r.left - x, x - r.right);
      if (!best || distance < best.distance) best = { distance, range, position: i + 1 };
    }
  });
  if (!best) return null;
  // 37:130 ends in two written words that are recorded as one
  const position = surah === 37 && ayah === 130 ? Math.min(3, best.position) : best.position;
  return { surah, ayah, position, box: best.range };
}

/**
 * Says a word of the reader (with a mouse) or of Study Mode's verse aloud, marks it and shows its meaning above it,
 * next to a button with a menu of things to do with the verse.
 */
export class WordPeek {
  /** `actions`: { playVerse, playWord, bookmark, save, study }, each called with the verse. */
  constructor({ onPlay, onError, getReciter, actions }) {
    this.onPlay = onPlay;
    this.onError = onError;
    this.getReciter = getReciter;
    this.actions = actions;
    this.audio = new Audio();
    this.token = 0;
    this.word = null;

    this.mark = this.addElement('word-mark');
    this.el = this.addElement('word-peek');
    this.el.innerHTML = `<div class="word-peek-text" role="status"><div class="word-peek-arabic" lang="ar" dir="rtl"></div><div class="word-peek-translation" dir="auto"></div></div>
      <button type="button" class="word-peek-more" aria-haspopup="menu" aria-expanded="false">${svg('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>')}</button>`;
    this.textEl = this.el.querySelector('.word-peek-text');
    this.arabicEl = this.el.querySelector('.word-peek-arabic');
    this.translationEl = this.el.querySelector('.word-peek-translation');
    this.btnMore = this.el.querySelector('.word-peek-more');
    this.menu = this.addElement('word-menu');
    this.menu.setAttribute('role', 'menu');

    this.btnMore.addEventListener('click', () => this.toggleMenu(this.menu.classList.contains('hidden')));
    this.menu.addEventListener('click', (e) => {
      const action = e.target.closest('[data-word-action]')?.dataset.wordAction;
      if (action) this.run(action);
    });
    // The reader closes it on its own clicks
    document.addEventListener('pointerdown', (e) => {
      if (this.isOpen && !e.target.closest('.word-peek, .word-menu, #reader-root')) this.close();
    });
    window.addEventListener('scroll', (e) => {
      // Pages loading above also scroll, without moving the text
      const isAroundWord = e.target === document || (this.inStudy && e.target.id === 'sheet-scroll');
      if (this.isOpen && isAroundWord && Math.abs(this.word.box.getBoundingClientRect().top - this.top) > 2) this.close();
    }, { passive: true, capture: true });
    window.addEventListener('resize', () => this.close());
  }

  addElement(className) {
    const el = document.createElement('div');
    el.className = `${className} hidden`;
    document.body.append(el);
    return el;
  }

  get isOpen() {
    return Boolean(this.word);
  }

  async open(word, { inStudy = false } = {}) {
    this.close();
    this.inStudy = inStudy;
    for (const el of [this.mark, this.el, this.menu]) el.classList.toggle('is-in-study', inStudy);
    const token = this.token;
    const { surah, ayah, position, box } = word;
    this.word = word;
    this.top = box.getBoundingClientRect().top;
    this.onPlay();
    this.audio.src = wordAudioUrl(surah, ayah, position);
    this.audio.play().catch((err) => {
      if (err?.name !== 'AbortError' && token === this.token) this.onError(t('toastAudioError'));
    });
    this.btnMore.setAttribute('aria-label', t('wordOptions'));
    this.btnMore.title = t('wordOptions');
    this.translation = '…';
    this.arabic = ''; // null when the dictionary has nothing on the word
    this.show();

    const words = fetchWordByWord(surah, ayah);
    const update = (key, value) => {
      if (token !== this.token) return;
      this[key] = value;
      this.show();
    };
    words.then(
      (list) => update('translation', list.find((w) => w.position === position)?.translation || '—'),
      () => update('translation', t('errorWbw')),
    );
    Promise.all([words, fetchArabicDictionary(surah, ayah)]).then(
      ([list, entries]) => {
        const entry = findArabicMeaning(list.map((w) => w.arabic), entries, position);
        // A phrase is named, as its meaning isn't that of the word alone
        update('arabic', entry && (entry.isPhrase ? `${entry.word}: ${entry.meaning}` : entry.meaning));
      },
      () => update('arabic', t('errorArDict')),
    );
  }

  show() {
    const word = this.word.box.getBoundingClientRect();
    this.mark.classList.remove('hidden');
    Object.assign(this.mark.style, {
      left: `${word.left - 2}px`, top: `${word.top + 2}px`, width: `${word.width + 4}px`, height: `${word.height - 4}px`,
    });
    const showsArabic = showsAboveWord('wordArabicMeaning') && Boolean(this.arabic);
    const showsTranslation = showsAboveWord('wordTranslation');
    this.arabicEl.textContent = this.arabic || '';
    this.arabicEl.classList.toggle('hidden', !showsArabic);
    this.translationEl.textContent = this.translation;
    this.translationEl.classList.toggle('hidden', !showsTranslation);
    this.textEl.classList.toggle('hidden', !showsArabic && !showsTranslation);
    this.el.classList.remove('hidden');
    const above = word.top - this.el.offsetHeight - 4;
    this.place(this.el, above < 8 ? word.bottom + 4 : above);
    if (!this.menu.classList.contains('hidden')) {
      this.syncSwitches();
      this.placeMenu();
    }
  }

  place(el, top) {
    const word = this.word.box.getBoundingClientRect();
    const left = (word.left + word.right - el.offsetWidth) / 2;
    el.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - el.offsetWidth - 8, left))}px`;
    el.style.top = `${top}px`;
  }

  /** Below the word where it fits, or above its meaning. */
  placeMenu() {
    const word = this.word.box.getBoundingClientRect();
    const bubble = this.el.getBoundingClientRect();
    const below = Math.max(word.bottom, bubble.bottom) + 6;
    const above = Math.min(word.top, bubble.top) - this.menu.offsetHeight - 6;
    const fits = below + this.menu.offsetHeight < window.innerHeight - 8;
    this.place(this.menu, fits ? below : Math.max(8, above));
  }

  toggleMenu(isOpen) {
    this.btnMore.setAttribute('aria-expanded', String(isOpen));
    this.menu.classList.toggle('hidden', !isOpen);
    if (!isOpen) return;
    this.renderMenu();
    this.syncSwitches();
    this.placeMenu();
    this.loadWordTime();
  }

  renderMenu() {
    const { surah, ayah } = this.word;
    const { bookmark } = getState();
    const isBookmarked = bookmark.surah === surah && bookmark.ayah === ayah;
    const item = (action, icon, label, attrs = '') =>
      `<button type="button" class="sheet-more-item" role="menuitem" data-word-action="${action}" ${attrs}>${ICONS[icon]}<span>${escapeHtml(t(label))}</span></button>`;
    const toggle = (key, icon, label) =>
      `<button type="button" class="sheet-more-item" role="menuitemcheckbox" data-word-action="${key}">${ICONS[icon]}<span>${escapeHtml(t(label))}<small></small></span><span class="word-switch" aria-hidden="true"></span></button>`;
    const line = '<div class="sheet-more-sep" aria-hidden="true"></div>';
    if (this.inStudy) {
      // The rest is in the bar above the verse
      this.menu.innerHTML = [
        item('playWord', 'word', 'wordPlayWord', 'disabled'),
        line,
        toggle('wordTranslation', 'translation', 'wordShowTranslation'),
        toggle('wordArabicMeaning', 'arabic', 'wordShowArabic'),
      ].join('');
      return;
    }
    this.menu.innerHTML = [
      item('playVerse', 'verse', 'wordPlayVerse'),
      item('playWord', 'word', 'wordPlayWord', 'disabled'),
      line,
      item('bookmark', 'bookmark', isBookmarked ? 'wordBookmarked' : 'wordBookmark', isBookmarked ? 'disabled' : ''),
      item('save', 'save', getSavedVerse(surah, ayah) ? 'wordSaved' : 'wordSave'),
      line,
      toggle('wordTranslation', 'translation', 'wordShowTranslation'),
      toggle('wordArabicMeaning', 'arabic', 'wordShowArabic'),
      line,
      item('study', 'study', 'wordStudy'),
    ].join('');
  }

  syncSwitches() {
    for (const key of ['wordTranslation', 'wordArabicMeaning']) {
      const button = this.menu.querySelector(`[data-word-action="${key}"]`);
      const isOn = showsAboveWord(key);
      button.setAttribute('aria-checked', String(isOn));
      button.querySelector('.word-switch').classList.toggle('is-on', isOn);
      // Explains why nothing shows although the switch is on
      if (key === 'wordArabicMeaning') button.querySelector('small').textContent = isOn && this.arabic === null ? t('wordNoArabic') : '';
    }
  }

  /** Fetched when the menu opens, so that playing starts right at the click, as Safari requires. */
  async loadWordTime() {
    const { timings } = this.getReciter();
    const { token, word } = this;
    let problem = timings ? null : 'wordNoTimeReciter';
    if (timings) {
      try {
        word.startAt = await fetchWordTime(timings, word.surah, word.ayah, word.position);
        if (word.startAt === null) problem = 'wordNoTimeWord';
      } catch {
        problem = 'wordNoTimeError';
      }
    }
    const button = this.menu.querySelector('[data-word-action="playWord"]');
    if (token !== this.token || !button) return;
    button.disabled = Boolean(problem);
    if (problem) {
      // Says why, rather than starting at another word
      button.querySelector('span').insertAdjacentHTML('beforeend', `<small>${escapeHtml(t(problem))}</small>`);
      this.placeMenu();
    }
  }

  run(action) {
    if (action === 'wordTranslation' || action === 'wordArabicMeaning') {
      toggleAboveWord(action);
      this.show();
      return;
    }
    const { surah, ayah, startAt } = this.word;
    this.close();
    this.actions[action]({ surah, ayah, startAt });
  }

  close() {
    this.token++;
    this.audio.pause();
    if (!this.word) return;
    this.word = null;
    this.toggleMenu(false);
    this.el.classList.add('hidden');
    this.mark.classList.add('hidden');
  }
}
