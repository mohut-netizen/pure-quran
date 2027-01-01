import { WordPeek, findWordAt } from './word-peek.js';
import { SURAHS, TOTAL_PAGES, getSurahMeta, pageOfVerse } from './meta.js';
import { fetchPage, fetchPageEdition, fetchPageTransliteration, fetchV4Layout, fetchPageWords, fetchVerse, escapeHtml } from './api.js';
import { desktopQuery, getReaderTranslation, getReadingMode, getState, setLastPosition, setReadingMode, setSurahPlace, showsOneSurah, showsTajweed, sidewaysQuery } from './store.js';
import { formatSurahName, t } from './i18n.js';
import { loadQuranText, quranVerseHtml, quranWordHtml, shownQuranFont, verseNumberHtml } from './quran-text.js';
import { hasPrintFont, loadPrintFont, printGlyphsHtml } from './print-font.js';

// One-screen Mushaf View grid, in letter heights (em)
const PAGE_LINES = 15;
const SIMPLE_GRID = {
  column: 18, // half of the print's lines fit in 16em
  maxColumn: 19,
  minLine: 1.55,
  maxLine: 2.4,
  minWordGap: 0.13,
  centeredWordGap: 0.28, // both sides of .is-centered .mushaf-word
};
// The print's word shapes carry their own spacing and already fill the line (15.3 to 17em)
const PRINT_GRID = {
  column: 16.4,
  maxColumn: 16.6,
  minLine: 1.6,
  maxLine: 2.2,
  minWordGap: 0,
  centeredWordGap: 0,
};
const NARROW_GRID = { ...SIMPLE_GRID, column: 16.4, maxColumn: 17 };

async function requireQuranText() {
  if (!(await loadQuranText())) throw new Error('No Quran text to show');
}

const gridOf = (lines) =>
  lines?.classList.contains('is-print') ? PRINT_GRID : lines?.classList.contains('is-narrow') ? NARROW_GRID : SIMPLE_GRID;

// Single-piece continuous Golden Quran-style Surah header SVG (zero splits, zero subpixel seams!)
const SURAH_HEADER_END_ORNAMENT = `
  <!-- Outer pointed dome arch (hollow center matching reference) -->
  <path d="M2 31 C10 18.5 22 15 32 18.5 C38 20.8 41.5 25.5 41.5 31 C41.5 36.5 38 41.2 32 43.5 C22 47 10 43.5 2 31 Z" fill="var(--bg-page)" stroke="var(--gold)" stroke-width="1.25" stroke-linejoin="round"/>
  <!-- Tiny trefoil finial inside outer arch tip -->
  <path d="M9 31 C11.8 28.5 14.5 28.4 16 31 C14.5 33.6 11.8 33.5 9 31 Z" fill="none" stroke="var(--gold)" stroke-width="0.95"/>
  <circle cx="13.2" cy="31" r="1.1" fill="var(--gold)"/>
  <!-- Concentric bullseye medallion -->
  <circle cx="42.5" cy="31" r="7.4" fill="var(--bg-page)" stroke="var(--gold)" stroke-width="1.15"/>
  <circle cx="42.5" cy="31" r="4.1" fill="var(--gold-soft)" stroke="var(--gold)" stroke-width="0.9"/>
  <circle cx="42.5" cy="31" r="1.6" fill="var(--gold)"/>
  <!-- Delicate curled scroll tendrils beside medallion -->
  <g fill="none" stroke="var(--gold)" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round">
    <path d="M50 27.5 C54.5 21.5 60.5 19.5 62.5 24 C63.2 26.8 60.5 28.5 58 26.8"/>
    <path d="M50 34.5 C54.5 40.5 60.5 42.5 62.5 38 C63.2 35.2 60.5 33.5 58 35.2"/>
    <path d="M55 19.5 C57.8 15.2 64 13.5 65.8 17 C66.6 18.8 64.8 20.5 62.2 19.5"/>
    <path d="M55 42.5 C57.8 46.8 64 48.5 65.8 45 C66.6 43.2 64.8 41.5 62.2 42.5"/>
    <path d="M35.5 13.5 C31.2 10 27.5 10 25 13.5"/>
    <path d="M35.5 48.5 C31.2 52 27.5 52 25 48.5"/>
  </g>
`;

const SURAH_HEADER_SVG = `<svg viewBox="0 0 640 62" preserveAspectRatio="none" class="surah-header-svg" aria-hidden="true">
  <!-- Single continuous outer rounded border background & shaded margin band -->
  <rect x="0.75" y="0.75" width="638.5" height="60.5" rx="7" fill="var(--gold-soft)" stroke="var(--gold)" stroke-width="1.4"/>
  <!-- Single continuous inner clean cartouche cutout spanning left scalloped bracket to right scalloped bracket -->
  <path d="M84 5.2 H556 C562.5 5.2 565.5 10.2 570.5 12.8 C571.5 17 576 19.2 580.2 20.5 C583.5 25 587.5 28.5 592 31 C587.5 33.5 583.5 37 580.2 41.5 C576 42.8 571.5 45 570.5 49.2 C565.5 51.8 562.5 56.8 556 56.8 H84 C77.5 56.8 74.5 51.8 69.5 49.2 C68.5 45 64 42.8 59.8 41.5 C56.5 37 52.5 33.5 48 31 C52.5 28.5 56.5 25 59.8 20.5 C64 19.2 68.5 17 69.5 12.8 C74.5 10.2 77.5 5.2 84 5.2 Z" fill="var(--bg-page)" stroke="var(--gold)" stroke-width="1.2" stroke-linejoin="round"/>
  <!-- Left & mirrored right ornamental end motifs -->
  <g>${SURAH_HEADER_END_ORNAMENT}</g>
  <g transform="translate(640, 0) scale(-1, 1)">${SURAH_HEADER_END_ORNAMENT}</g>
</svg>`;

/** Map<"s:a", classes>: saved verses are green, or blue when their note is a question. */
function savedVerseClasses() {
  return new Map(getState().savedVerses.map((v) => [`${v.surah}:${v.ayah}`, v.question ? 'is-saved is-question' : 'is-saved']));
}

export class QuranReader {
  constructor({ onOpenVerse, onOpenSurahInfo, onDoubleTapVerse, wordPeek, onToast, onHudUpdate }) {
    this.wordPeek = new WordPeek({
      ...wordPeek,
      onError: onToast,
      actions: {
        ...wordPeek.actions,
        study: ({ surah, ayah }) => {
          this.setSelectedVerse(surah, ayah);
          this.onOpenVerse({ surah, ayah, page: pageOfVerse(surah, ayah) });
        },
      },
    });
    this.onOpenSurahInfo = onOpenSurahInfo;
    this.onOpenVerse = onOpenVerse;
    this.onDoubleTapVerse = onDoubleTapVerse;
    this.onToast = onToast;
    this.onHudUpdate = onHudUpdate;

    this.root = document.getElementById('reader-root');
    this.contView = document.getElementById('continuous-view');
    this.contPages = document.getElementById('continuous-pages');
    this.topSentinel = document.getElementById('scroll-top-sentinel');
    this.botSentinel = document.getElementById('scroll-bottom-sentinel');
    this.topLoader = document.getElementById('scroll-top-loader');
    this.botLoader = document.getElementById('scroll-bottom-loader');

    this.pageView = document.getElementById('page-view');
    this.pageStage = document.getElementById('page-stage');
    this.mushafCard = document.getElementById('mushaf-card');
    this.pageBody = document.getElementById('mushaf-page-body');
    this.surahEnd = document.getElementById('surah-end');
    this.oneSurah = null; // the only surah in the continuous DOM, when the reader chose that
    this.btnPrevPage = document.getElementById('btn-prev-page');
    this.btnNextPage = document.getElementById('btn-next-page');

    this.loadedPages = []; // sorted ascending list of page numbers currently in continuous DOM
    this.contRequest = 0; // changes with every jump, so late pages from an earlier one are dropped
    this.isPrepending = false;
    this.isAppending = false;
    this.lastLoadFailure = 0;
    this.jumpTarget = null; // where the last jump is headed, until the reader scrolls
    this.scrollTick = false;

    this.currentPage = getState().lastPosition.page || 1;
    this.currentSurah = getState().lastPosition.surah || 1;
    this.currentAyah = getState().lastPosition.ayah || 1;
    this.currentJuz = 1;

    // Gesture state
    this.longPressTimer = null;
    this.longPressTarget = null;
    this.longPressTriggered = false;
    this.pointerStartX = 0;
    this.pointerStartY = 0;
    this.lastVerseTapTime = 0;
    this.lastVerseTapKey = null;
    this.singleTapTimer = null;

    // Page-view swipe state
    this.swipeActive = false;
    this.swipeStartX = 0;
    this.swipeStartY = 0;
    this.swipeDeltaX = 0;
    this.swipeDeltaY = 0;
    this.swipeLocked = null; // 'h' | 'v' | null
    this.isTurningPage = false;

    this.selectedVerseKey = null;
    this.playingVerseKey = null;
    this.bindEvents();
    this.initObservers();
  }

  /** `linked`: the verse of a shared link the app was opened with, in place of where the reader was. */
  async init(linked = null) {
    const mode = getReadingMode();
    this.applyModeClasses(mode);
    const pos = getState().lastPosition;
    if (linked) await this.jumpTo({ ...linked, highlight: true });
    else await this.jumpTo({ page: pos.page, surah: pos.surah, ayah: pos.ayah, offset: pos.offset, highlight: false });
    // Text set before its font arrives changes height
    document.fonts?.ready.then(() => {
      if (getReadingMode() !== 'page' && this.hasJumpTarget()) this.scrollToJumpTarget();
    });
  }

  /** Saves the exact scroll place, so the app reopens where the reader left off. */
  savePlace() {
    clearTimeout(this.savePlaceTimer);
    if (getReadingMode() === 'page' || this.hasJumpTarget()) return;
    const rect = this.verseRect(this.currentSurah, this.currentAyah);
    if (!rect?.height) return;
    setLastPosition({
      surah: this.currentSurah,
      ayah: this.currentAyah,
      page: this.currentPage,
      offset: (this.readingTop() - rect.top) / rect.height,
    });
    if (this.oneSurah !== this.currentSurah) return;
    // A surah read to its end starts over next time
    const isAtEnd = !this.surahEnd.classList.contains('hidden') && this.surahEnd.getBoundingClientRect().top < window.innerHeight;
    setSurahPlace(this.oneSurah, isAtEnd ? null : { ayah: this.currentAyah, offset: (this.readingTop() - rect.top) / rect.height });
  }

  applyModeClasses(mode) {
    document.body.classList.toggle('mode-scroll', mode === 'scroll');
    document.body.classList.toggle('mode-page', mode === 'page');
    document.body.classList.toggle('mode-translation', mode === 'translation');
    document.documentElement.style.overflow = mode === 'page' ? 'hidden' : '';
    document.documentElement.style.overscrollBehavior = mode === 'page' ? 'none' : '';
    this.contView.classList.toggle('hidden', mode === 'page');
    this.pageView.classList.toggle('hidden', mode !== 'page');
    if (mode === 'page') {
      window.scrollTo(0, 0);
    }
  }

  initObservers() {
    // Fonts of pages scrolled far away are dropped; they return before the page does
    this.printObserver = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && this.restorePrintFont(entry.target)),
      { rootMargin: '100% 0px 100% 0px' }
    );
    desktopQuery.addEventListener('change', () => {
      this.applyModeClasses(getReadingMode());
      this.jumpTo({ page: this.currentPage, surah: this.currentSurah, ayah: this.currentAyah, highlight: false, smooth: false });
    });

    this.sentinelObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) this.loadNearbyPages();
      },
      { rootMargin: '600px 0px 600px 0px' }
    );
    this.sentinelObserver.observe(this.topSentinel);
    this.sentinelObserver.observe(this.botSentinel);

    window.addEventListener(
      'scroll',
      () => {
        if (getReadingMode() === 'page') return;
        clearTimeout(this.savePlaceTimer);
        this.savePlaceTimer = setTimeout(() => this.savePlace(), 250);
        if (this.scrollTick) return;
        this.scrollTick = true;
        requestAnimationFrame(() => {
          this.updateVisiblePositionFromScroll();
          this.loadNearbyPages();
          this.scrollTick = false;
        });
      },
      { passive: true }
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.savePlace();
    });
    window.addEventListener('pagehide', () => this.savePlace());
    for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
      window.addEventListener(type, () => { this.jumpTarget = null; }, { passive: true, capture: true });
    }
  }

  bindEvents() {
    // Long-press a verse to open Study Mode, double-tap to bookmark (or save) it; single-tap toggles chrome bars.
    // With a mouse, a click says a word, or opens Study Mode on a verse number and the Surah Card on a banner.
    this.root.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    this.root.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    this.root.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    this.root.addEventListener('pointercancel', () => this.cancelLongPress());

    // Prevent native iOS context menu during long-press; on desktop right-click opens Verse Sheet
    this.root.addEventListener('contextmenu', (e) => {
      this.wordPeek.close();
      const ayahEl = e.target.closest('.ayah-span');
      if (!ayahEl) return;
      e.preventDefault();
      if (e.pointerType !== 'touch') {
        const s = Number(ayahEl.dataset.surah);
        const a = Number(ayahEl.dataset.ayah);
        const p = Number(ayahEl.dataset.page);
        this.setSelectedVerse(s, a);
        this.onOpenVerse({ surah: s, ayah: a, page: p });
      }
    });

    // Keyboard accessibility: Enter/Space on focused ayah opens Verse Sheet
    this.root.addEventListener('keydown', (e) => {
      const ayahEl = e.target.closest('.ayah-span');
      if (!ayahEl) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const s = Number(ayahEl.dataset.surah);
        const a = Number(ayahEl.dataset.ayah);
        const p = Number(ayahEl.dataset.page);
        this.setSelectedVerse(s, a);
        this.onOpenVerse({ surah: s, ayah: a, page: p });
      }
    });

    // One-screen Mushaf View arrow buttons (RTL: right arrow = prev page, left arrow = next page)
    this.btnPrevPage.addEventListener('click', (e) => {
      e.stopPropagation();
      this.turnPage(-1);
    });
    this.btnNextPage.addEventListener('click', (e) => {
      e.stopPropagation();
      this.turnPage(1);
    });

    // One-screen Mushaf View swipe gestures (clean page turn, no manual card dragging).
    // Uses Pointer Events so both mobile touch and desktop mouse/trackpad switch pages cleanly.
    this.pageView.addEventListener('pointerdown', (e) => this.handlePagePointerDown(e));
    this.pageView.addEventListener('pointermove', (e) => this.handlePagePointerMove(e));
    this.pageView.addEventListener('pointerup', (e) => this.handlePagePointerUp(e));
    this.pageView.addEventListener('pointercancel', () => this.resetPageSwipe());
    this.pageView.addEventListener('touchmove', (e) => {
      if (this.swipeLocked === 'h' && e.cancelable) e.preventDefault();
    }, { passive: false });

    // One surah at a time: the same swipes, and buttons at the surah's end
    this.contView.addEventListener('pointerdown', (e) => this.handleSurahPointerDown(e));
    this.contView.addEventListener('pointerup', (e) => this.handleSurahPointerUp(e));
    this.contView.addEventListener('pointercancel', () => { this.surahSwipe = null; });
    this.surahEnd.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-surah-step]');
      if (btn) this.turnSurah(Number(btn.dataset.surahStep));
    });

    // Re-fit one-screen Mushaf View whenever its space changes (window resize, rotation, Tajweed
    // legend). Hiding the bars does not change its space, so the page stays still.
    this.fitTimer = null;
    new ResizeObserver(() => {
      if (getReadingMode() !== 'page') return;
      clearTimeout(this.fitTimer);
      this.fitTimer = setTimeout(() => this.fitMushafPage(), 60);
    }).observe(this.pageBody);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (getReadingMode() === 'page') this.fitMushafPage();
      });
    }
  }

  handlePointerDown(e) {
    if (e.target.closest('button, input, a')) return;
    if (e.button !== undefined && e.button !== 0) return;

    // Clicking away from a word's meaning only closes it
    this.closedWordPeek = this.wordPeek.isOpen;
    this.wordPeek.close();

    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.longPressTriggered = false;

    const ayahEl = e.target.closest('.ayah-span');
    this.cancelLongPress();

    if (ayahEl) {
      this.longPressTarget = ayahEl;
      // With a mouse the click itself marks the word
      if (e.pointerType !== 'mouse') ayahEl.classList.add('pressing');
      this.longPressTimer = setTimeout(() => {
        this.longPressTriggered = true;
        ayahEl.classList.remove('pressing');
        this.clearSelection();
        if (navigator.vibrate) {
          try { navigator.vibrate(12); } catch {}
        }
        const s = Number(ayahEl.dataset.surah);
        const a = Number(ayahEl.dataset.ayah);
        const p = Number(ayahEl.dataset.page);
        this.setSelectedVerse(s, a);
        this.onOpenVerse({ surah: s, ayah: a, page: p });
      }, 400);
      return;
    }

    const banner = e.target.closest('[data-surah-banner]');
    if (banner) {
      this.longPressTimer = setTimeout(() => {
        this.longPressTriggered = true;
        this.clearSelection();
        if (navigator.vibrate) {
          try { navigator.vibrate(12); } catch {}
        }
        this.onOpenSurahInfo(Number(banner.dataset.surahBanner));
      }, 400);
    }
  }

  handlePointerMove(e) {
    if (!this.longPressTimer) return;
    const dx = Math.abs(e.clientX - this.pointerStartX);
    const dy = Math.abs(e.clientY - this.pointerStartY);
    if (dx > 10 || dy > 10) {
      this.cancelLongPress();
    }
  }

  handlePointerUp(e) {
    if (e.target.closest('button, input, a')) {
      this.cancelLongPress();
      return;
    }

    const wasLongPress = this.longPressTriggered;
    const moved =
      Math.abs(e.clientX - this.pointerStartX) > 10 ||
      Math.abs(e.clientY - this.pointerStartY) > 10;

    this.cancelLongPress();
    if (wasLongPress || moved) return;

    const ayahEl = e.target.closest('.ayah-span');
    if (ayahEl) {
      const s = Number(ayahEl.dataset.surah);
      const a = Number(ayahEl.dataset.ayah);
      const isMouse = e.pointerType === 'mouse';
      if (isMouse && e.target.closest('.ayah-orb, .verse-ref, .mushaf-word.is-verse-end')) {
        this.setSelectedVerse(s, a);
        this.onOpenVerse({ surah: s, ayah: a, page: Number(ayahEl.dataset.page) });
        return;
      }
      const word = isMouse ? findWordAt(ayahEl, e.clientX, e.clientY) : null;
      // With a mouse, two quick clicks on different words are not a double click
      const key = `${s}:${a}:${word?.position || 0}`;
      const now = Date.now();

      // Double-tap on the same verse moves the bookmark to it, or saves it, as chosen in Settings.
      // A double click with a mouse opens Study Mode.
      if (this.lastVerseTapKey === key && now - this.lastVerseTapTime < 280) {
        this.lastVerseTapTime = 0;
        this.lastVerseTapKey = null;
        if (this.singleTapTimer) {
          clearTimeout(this.singleTapTimer);
          this.singleTapTimer = null;
        }
        this.clearSelection();
        if (isMouse) {
          this.setSelectedVerse(s, a);
          this.onOpenVerse({ surah: s, ayah: a, page: Number(ayahEl.dataset.page) });
          return;
        }
        if (navigator.vibrate) {
          try { navigator.vibrate(10); } catch {}
        }
        this.onDoubleTapVerse({ surah: s, ayah: a });
        return;
      }

      this.lastVerseTapTime = now;
      this.lastVerseTapKey = key;
      if (this.singleTapTimer) clearTimeout(this.singleTapTimer);
      this.singleTapTimer = null;
      if (word) {
        this.wordPeek.open(word);
        return;
      }
      if (isMouse && this.closedWordPeek) return;
      this.singleTapTimer = setTimeout(() => {
        document.body.classList.toggle('chrome-hidden');
        this.singleTapTimer = null;
      }, 250);
      return;
    }

    // Single tap on empty area toggles reader chrome bars immediately
    this.lastVerseTapTime = 0;
    this.lastVerseTapKey = null;
    if (this.singleTapTimer) {
      clearTimeout(this.singleTapTimer);
      this.singleTapTimer = null;
    }
    if (e.pointerType === 'mouse') {
      const banner = e.target.closest('[data-surah-banner]');
      if (banner) {
        this.onOpenSurahInfo(Number(banner.dataset.surahBanner));
        return;
      }
      if (this.closedWordPeek) return;
    }
    document.body.classList.toggle('chrome-hidden');
  }

  clearSelection() {
    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount) sel.removeAllRanges();
    } catch {}
  }

  cancelLongPress() {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    if (this.longPressTarget) {
      this.longPressTarget.classList.remove('pressing');
      this.longPressTarget = null;
    }
  }

  handlePagePointerDown(e) {
    if (getReadingMode() !== 'page' || !e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('button')) return;
    this.swipeActive = true;
    this.swipePointerId = e.pointerId;
    this.swipeLocked = null;
    this.swipeStartX = e.clientX;
    this.swipeStartY = e.clientY;
    this.swipeDeltaX = 0;
    this.swipeDeltaY = 0;
  }

  handlePagePointerMove(e) {
    if (!this.swipeActive || e.pointerId !== this.swipePointerId) return;
    const dx = e.clientX - this.swipeStartX;
    const dy = e.clientY - this.swipeStartY;
    this.swipeDeltaX = dx;
    this.swipeDeltaY = dy;

    if (!this.swipeLocked && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      this.swipeLocked = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'h' : 'v';
    }
    if (this.swipeLocked === 'h') {
      this.cancelLongPress();
    }
  }

  resetPageSwipe() {
    this.swipeActive = false;
    this.swipePointerId = null;
    this.swipeDeltaX = 0;
    this.swipeDeltaY = 0;
    this.swipeLocked = null;
  }

  handlePagePointerUp(e) {
    if (!this.swipeActive || (e && e.pointerId !== this.swipePointerId)) return;
    const dx = this.swipeDeltaX;
    const dy = this.swipeDeltaY;
    const locked = this.swipeLocked;
    this.resetPageSwipe();

    if (locked === 'h' && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      // RTL Mushaf page turn: swipe RIGHT -> next page; swipe LEFT -> previous page
      const delta = dx > 0 ? 1 : -1;
      this.turnPage(delta);
    }
  }

  handleSurahPointerDown(e) {
    const canSwipe = this.oneSurah && e.isPrimary && !e.button && !e.target.closest('button');
    this.surahSwipe = canSwipe ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  }

  handleSurahPointerUp(e) {
    const swipe = this.surahSwipe;
    this.surahSwipe = null;
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    // Clearly sideways, so that scrolling never changes the surah
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(e.clientY - swipe.y) * 2) this.turnSurah(dx > 0 ? 1 : -1);
  }

  /** Opens the next or previous surah where it was left. */
  async turnSurah(delta) {
    const surah = this.oneSurah + delta;
    if (this.isTurningSurah || !this.oneSurah || surah < 1 || surah > 114) return;
    this.isTurningSurah = true;
    this.savePlace();
    const { ayah, offset } = getState().surahPlaces[surah] || { ayah: 1, offset: 0 };
    try {
      this.contView.style.opacity = '0';
      await new Promise((r) => setTimeout(r, 120));
      await this.jumpTo({ surah, ayah, offset, highlight: false, smooth: false });
    } finally {
      this.isTurningSurah = false;
      this.contView.style.opacity = '';
    }
  }

  /** The first and last pages to load: the whole Quran's, or the only surah's. */
  pageRange() {
    if (!this.oneSurah) return [1, TOTAL_PAGES];
    return [pageOfVerse(this.oneSurah, 1), pageOfVerse(this.oneSurah, getSurahMeta(this.oneSurah).v)];
  }

  /** The buttons below the only surah, once its last page is there. */
  renderSurahEnd() {
    const isShown = Boolean(this.oneSurah) && this.loadedPages.includes(this.pageRange()[1]);
    this.surahEnd.classList.toggle('hidden', !isShown);
    if (!isShown) return;
    // The next one is on the left, as in Mushaf View
    const button = (delta, label, arrow) => {
      const surah = this.oneSurah + delta;
      if (surah < 1 || surah > 114) return '<span></span>';
      return `<button type="button" class="surah-end-btn" data-surah-step="${delta}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="${arrow}"/></svg>
        <span class="surah-end-text" dir="auto"><small>${escapeHtml(t(label))}</small><b>${escapeHtml(formatSurahName(getSurahMeta(surah)))}</b></span>
      </button>`;
    };
    this.surahEnd.innerHTML = button(1, 'nextSurah', '15 18 9 12 15 6') + button(-1, 'prevSurah', '9 18 15 12 9 6');
  }

  /** Redraws the text after "One Surah at a Time" is switched, from the verse being read. */
  refreshSurahView() {
    if (getReadingMode() !== 'scroll') return;
    this.jumpTo({ page: this.currentPage, surah: this.currentSurah, ayah: this.currentAyah, highlight: false, smooth: false });
  }

  async turnPage(delta) {
    if (this.isTurningPage) return;
    const next = Math.max(1, Math.min(TOTAL_PAGES, this.currentPage + delta));
    if (next === this.currentPage) return;

    this.isTurningPage = true;
    try {
      this.mushafCard.style.opacity = '0';
      await new Promise((r) => setTimeout(r, 120));
      await this.renderSinglePage(next);
      this.mushafCard.style.opacity = '1';
    } finally {
      this.isTurningPage = false;
      this.mushafCard.style.opacity = '1';
    }
  }

  buildSurahBannerHtml(surahNum) {
    const meta = getSurahMeta(surahNum);
    const padId = String(surahNum).padStart(3, '0');
    return `
      <div class="surah-banner" role="heading" aria-level="2" aria-label="${escapeHtml(t('ariaSurahHeading', { name: formatSurahName(meta) }))}" data-surah-banner="${surahNum}">
        ${SURAH_HEADER_SVG}
        <div class="surah-banner-title-layer">
          <div class="surah-banner-calligraphy" dir="rtl" lang="ar"><span class="sn-glyph">surah</span><span class="sn-glyph">${padId}</span></div>
        </div>
      </div>
    `;
  }

  /**
   * Renders exact 15-line KFGQPC V4 (1441H print) layout from QUL qpc-v4-layout.json + Quran.com v4 words.
   * Returns null if word counts mismatch or network fails, triggering clean fallback.
   * With printFamily, words are drawn as the print's own shapes from that page's font.
   */
  buildV4MushafPageHtml(pageNum, pageLines, words, printFamily = null) {
    const expectedCount = pageLines.reduce((sum, l) => sum + (l[0] === 'a' ? l[2] : 0), 0);
    if (!expectedCount || words.length !== expectedCount) {
      return null;
    }

    const bm = getState().bookmark;
    const saved = savedVerseClasses();
    let cursor = 0;
    const rowsHtml = [];
    // Pages 1 and 2 are set inside a round frame in print, so none of their lines are stretched
    const isRoundPage = pageLines.length < PAGE_LINES;

    for (const [type, isCentered, value] of pageLines) {
      if (type === 's') {
        rowsHtml.push(`<div class="mushaf-line mushaf-line-surah">${this.buildSurahBannerHtml(value)}</div>`);
      } else if (type === 'b') {
        rowsHtml.push(`<div class="mushaf-line mushaf-line-bismillah" dir="rtl" lang="ar" aria-label="Bismillah ir-Rahman ir-Rahim">\uFDFD</div>`);
      } else if (type === 'a') {
        const lineWords = words.slice(cursor, cursor + value);
        cursor += value;
        const inner = lineWords.map((w, idx) => {
          const isBm = bm.surah === w.surah && bm.ayah === w.ayah;
          const isSel = this.selectedVerseKey === `${w.surah}:${w.ayah}`;
          const cls = ['ayah-span', 'mushaf-word'];
          if (isBm) cls.push('is-bookmarked');
          if (saved.has(`${w.surah}:${w.ayah}`)) cls.push(saved.get(`${w.surah}:${w.ayah}`));
          if (isSel) cls.push('is-selected');
          if (this.playingVerseKey === `${w.surah}:${w.ayah}`) cls.push('is-playing');
          if (idx > 0 && lineWords[idx - 1].isEnd) cls.push('is-verse-start');
          if (w.isEnd) cls.push('is-verse-end');
          const content = w.isEnd
            ? verseNumberHtml(w.surah, w.ayah) // the print's own ornament has much smaller numbers
            : printFamily
            ? printGlyphsHtml(pageNum, w.glyphs)
            : quranWordHtml({ ...w, isColored: showsTajweed() });
          return `<span class="${cls.join(' ')}" tabindex="${w.isEnd ? '0' : '-1'}" role="button" aria-label="${escapeHtml(t('ariaAyahLabel', { surah: w.surah, ayah: w.ayah }))}" data-surah="${w.surah}" data-ayah="${w.ayah}" data-page="${pageNum}" data-juz="${w.juz}"${w.isEnd ? '' : ` data-word="${w.position}"`}>${content}</span>`;
        }).join('');
        rowsHtml.push(`<div class="mushaf-line mushaf-line-ayah${isCentered || isRoundPage ? ' is-centered' : ' is-justified'}" dir="rtl" lang="ar">${inner}</div>`);
      }
    }

    return printFamily
      ? `<div class="mushaf-lines is-print" style="--print-font: ${printFamily}">${rowsHtml.join('')}</div>`
      : `<div class="mushaf-lines${shownQuranFont() === 'indopak' ? '' : ' is-narrow'}">${rowsHtml.join('')}</div>`;
  }

  /** What the scrolling pages show: changes with the layout, the font, the translation and its options. */
  contentKey() {
    const { arabicFont, translationView } = getState();
    if (getReadingMode() !== 'translation') return [desktopQuery.matches ? 'mushaf' : 'scroll', arabicFont, this.oneSurah].join();
    return ['translation', arabicFont, getReaderTranslation().id, translationView.arabic, translationView.transliteration].join();
  }

  /** With `translation` ({ book, texts, transliteration, bismillah }), each verse gets its own block for Translation Mode. */
  buildPageInnerHtml(ayahs, pageNum, { isPageMode = false, translation = null } = {}) {
    const bm = getState().bookmark;
    const saved = savedVerseClasses();
    const useTajweed = showsTajweed();
    let html = '';

    let openFlow = false;
    for (let i = 0; i < ayahs.length; i++) {
      const a = ayahs[i];
      const s = a.surah;
      const isSurahStart = a.numberInSurah === 1;

      if (isSurahStart) {
        if (openFlow) {
          html += `</div>`;
          openFlow = false;
        }
        html += this.buildSurahBannerHtml(s.number);
        if (translation) {
          const meta = getSurahMeta(s.number);
          html += `<div class="surah-english-name" dir="ltr" lang="en"><b>${escapeHtml(meta.en)}</b> · ${escapeHtml(meta.tr)}</div>`;
        }
        if (s.number !== 1 && s.number !== 9) {
          html += `<div class="bismillah-line" dir="rtl" lang="ar" aria-label="Bismillah ir-Rahman ir-Rahim">\uFDFD</div>`;
          if (translation?.bismillah) {
            const { book, bismillah } = translation;
            html += `<p class="study-prose bismillah-translation${book.dir === 'rtl' ? ' arabic' : ''}" dir="${book.dir}" lang="${book.lang}">${escapeHtml(bismillah)}</p>`;
          }
        }
      }

      if (!openFlow && !translation) {
        html += `<div class="scroll-page-flow" dir="rtl" lang="ar">`;
        openFlow = true;
      }

      const ayahHtml =
        quranVerseHtml({ surah: s.number, ayah: a.numberInSurah, isColored: useTajweed }) +
        verseNumberHtml(s.number, a.numberInSurah);
      const isBm = bm.surah === s.number && bm.ayah === a.numberInSurah;
      const isSel = this.selectedVerseKey === `${s.number}:${a.numberInSurah}`;
      const isPlay = this.playingVerseKey === `${s.number}:${a.numberInSurah}`;
      const classes = ['ayah-span'];
      if (isBm) classes.push('is-bookmarked');
      if (saved.has(`${s.number}:${a.numberInSurah}`)) classes.push(saved.get(`${s.number}:${a.numberInSurah}`));
      if (isSel) classes.push('is-selected');
      if (isPlay) classes.push('is-playing');

      if (translation) {
        const key = `${s.number}:${a.numberInSurah}`;
        const { book, texts, transliteration } = translation;
        const arabic = `<div class="scroll-page-flow verse-arabic" dir="rtl" lang="ar">${ayahHtml}</div>`;
        classes.push('verse-block');
        html += `<div class="${classes.join(' ')}" tabindex="0" role="group" aria-label="${escapeHtml(t('ariaAyahLabel', { surah: formatSurahName(getSurahMeta(s.number)), ayah: a.numberInSurah }))}" data-surah="${s.number}" data-ayah="${a.numberInSurah}" data-page="${pageNum}" data-juz="${a.juz}">
          <span class="verse-ref" dir="ltr">${key}</span>
          ${getState().translationView.arabic ? arabic : ''}
          ${transliteration ? `<p class="verse-transliteration" dir="ltr" lang="ar-Latn">${escapeHtml(transliteration.get(key) || '')}</p>` : ''}
          <p class="study-prose${book.dir === 'rtl' ? ' arabic' : ''}" dir="${book.dir}" lang="${book.lang}">${escapeHtml(texts.get(key) || '')}</p>
        </div>`;
        continue;
      }

      html += `<span class="${classes.join(' ')}" tabindex="0" role="button" aria-label="${escapeHtml(t('ariaAyahLabel', { surah: formatSurahName(getSurahMeta(s.number)), ayah: a.numberInSurah }))}" data-surah="${s.number}" data-ayah="${a.numberInSurah}" data-page="${pageNum}" data-juz="${a.juz}">${ayahHtml}</span> `;
    }

    if (openFlow) {
      html += `</div>`;
    }

    if (!isPageMode) {
      html += this.pageBreakHtml(pageNum);
    }
    return html;
  }

  pageBreakHtml(pageNum) {
    return `<div class="page-break-divider" data-break-page="${pageNum}"><span class="page-break-pill" aria-label="${escapeHtml(t('pageLabel', { page: pageNum }))}">${pageNum}</span></div>`;
  }

  async renderContinuousFromPage(targetPage, { scrollToVerse = null, offset = 0, highlight = false } = {}) {
    const p = Math.max(1, Math.min(TOTAL_PAGES, Number(targetPage)));
    const request = ++this.contRequest;
    this.isPrepending = false;
    this.isAppending = false;
    this.lastLoadFailure = 0;
    this.topLoader.classList.add('hidden');
    this.botLoader.classList.add('hidden');
    // The old text stays until the new page is ready: an empty reader would flash, and on
    // desktop lose its scroll bar for a moment, shifting everything sideways
    this.loadedPages = [];
    this.shownContent = this.contentKey();
    const [, lastPage] = this.pageRange();

    try {
      const [pageAyahs, block] = await Promise.all([fetchPage(p), this.fetchScrollBlock(p)]);
      if (request !== this.contRequest) return; // a newer jump has started since
      const ayahs = this.versesToShow(pageAyahs);
      this.printObserver.disconnect();
      this.contView.classList.toggle('is-mushaf', this.shownContent.startsWith('mushaf'));
      this.contPages.replaceChildren(block);
      this.fitScrollBlock(block);
      this.loadedPages.push(p);
      // Room to scroll any verse to the top before the next page arrives. Not at the very end,
      // where too little text follows for that anyway.
      this.contPages.style.marginBottom = p < lastPage - 1 ? '100vh' : '';
      this.renderSurahEnd();

      this.currentPage = p;
      const targetAyah =
        (scrollToVerse && ayahs.find((a) => a.surah.number === scrollToVerse.surah && a.numberInSurah === scrollToVerse.ayah)) ||
        ayahs[0];
      if (targetAyah) {
        this.currentSurah = targetAyah.surah.number;
        this.currentAyah = targetAyah.numberInSurah;
        this.currentJuz = targetAyah.juz;
        setLastPosition({ surah: this.currentSurah, ayah: this.currentAyah, page: p, offset });
        this.emitHud();
      }

      this.startJump({ page: p, verse: scrollToVerse, offset });
      if (scrollToVerse && highlight) this.flashVerse(scrollToVerse.surah, scrollToVerse.ayah);
      // Load the pages on both sides so scrolling never hits a dead end
      this.loadNearbyPages();
    } catch (err) {
      if (request !== this.contRequest) return;
      this.contPages.style.marginBottom = '';
      this.surahEnd.classList.add('hidden');
      this.contPages.innerHTML = `<div class="empty-state">${escapeHtml(t('readerLoadPageError', { page: p }))}</div>`;
    }
  }

  startJump({ page, verse = null, offset = 0, smooth = false }) {
    this.jumpTarget = { page, verse, offset, smooth, until: Date.now() + 3000 };
    this.scrollToJumpTarget();
  }

  hasJumpTarget() {
    if (this.jumpTarget && Date.now() > this.jumpTarget.until) this.jumpTarget = null;
    return Boolean(this.jumpTarget);
  }

  scrollToJumpTarget() {
    const { page, verse, offset, smooth } = this.jumpTarget;
    // A surah's first verse is shown with its title, unless returning to an exact place
    const start =
      verse?.ayah === 1 && !offset && this.contPages.querySelector(`[data-surah-banner="${verse.surah}"]`);
    const rect =
      (start && start.getBoundingClientRect()) ||
      (verse && this.verseRect(verse.surah, verse.ayah)) ||
      this.contPages.querySelector(`.scroll-page-block[data-page="${page}"]`)?.getBoundingClientRect();
    if (!rect) return;
    const top = window.scrollY + rect.top + offset * rect.height - this.readingTop();
    window.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'instant' });
  }

  /** Where a loaded verse is on screen, also when each of its words is separate; null if not loaded. */
  verseRect(surah, ayah) {
    const parts = this.contPages.querySelectorAll(`.ayah-span[data-surah="${surah}"][data-ayah="${ayah}"]`);
    if (!parts.length) return null;
    const { top } = parts[0].getBoundingClientRect();
    const { bottom } = parts[parts.length - 1].getBoundingClientRect();
    return { top, bottom, height: bottom - top };
  }

  /** Where the text starts below the top bar. */
  readingTop() {
    return parseFloat(getComputedStyle(this.contView).paddingTop) || 0;
  }

  /** Runs a change to the loaded pages without moving the text on screen. */
  changeInPlace(change) {
    const anchor = this.contPages.firstElementChild;
    const before = anchor?.getBoundingClientRect().top;
    change();
    if (this.hasJumpTarget()) {
      this.scrollToJumpTarget();
    } else if (anchor) {
      const delta = anchor.getBoundingClientRect().top - before;
      if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
    }
  }

  /** Remembers the verse being read; the function it returns puts that verse back after its text changes size. */
  holdPlace() {
    const line = this.readingTop();
    const verse = [...this.contPages.querySelectorAll('.ayah-span')].find((v) => v.getBoundingClientRect().bottom > line);
    if (!verse) return () => {};
    const { top, height } = verse.getBoundingClientRect();
    const below = Math.max(0, top - line);
    const share = Math.max(0, line - top) / height;
    return () => {
      const rect = verse.getBoundingClientRect();
      if (!rect.height) return;
      window.scrollBy({ top: rect.top + share * rect.height - line - below, behavior: 'instant' });
    };
  }

  /** Loads the previous or next page whenever the text's start or end is near the screen. */
  loadNearbyPages() {
    if (getReadingMode() === 'page' || !this.loadedPages.length) return;
    // After a failure (offline), wait before trying again
    if (Date.now() - this.lastLoadFailure < 4000) return;
    const rect = this.contPages.getBoundingClientRect();
    if (rect.bottom < window.innerHeight + 600) this.appendNextPage();
    if (rect.top > -600) this.prependPrevPage();
  }

  createScrollBlock(pageNum, ayahs, options) {
    const block = document.createElement('div');
    block.className = 'scroll-page-block';
    block.dataset.page = String(pageNum);
    block.innerHTML = this.buildPageInnerHtml(ayahs, pageNum, options);
    return block;
  }

  async appendNextPage() {
    if (this.isAppending || !this.loadedPages.length) return;
    const next = this.loadedPages[this.loadedPages.length - 1] + 1;
    if (next > this.pageRange()[1]) return;

    const request = this.contRequest;
    this.isAppending = true;
    this.botLoader.classList.remove('hidden');
    let block = null;
    try {
      block = await this.fetchScrollBlock(next);
    } catch {
      if (request === this.contRequest) this.reportLoadFailure(next);
    }
    if (request !== this.contRequest) return;
    this.isAppending = false;
    this.changeInPlace(() => {
      this.botLoader.classList.add('hidden');
      this.contPages.style.marginBottom = '';
      if (!block) return;
      this.contPages.appendChild(block);
      this.fitScrollBlock(block);
      this.loadedPages.push(next);
      this.renderSurahEnd();
    });
    if (block) this.loadNearbyPages();
  }

  async prependPrevPage() {
    if (this.isPrepending || !this.loadedPages.length) return;
    const prev = this.loadedPages[0] - 1;
    if (prev < this.pageRange()[0]) return;

    const request = this.contRequest;
    this.isPrepending = true;
    this.changeInPlace(() => this.topLoader.classList.remove('hidden'));
    let block = null;
    try {
      block = await this.fetchScrollBlock(prev);
    } catch {
      if (request === this.contRequest) this.reportLoadFailure(prev);
    }
    if (request !== this.contRequest) return;
    this.isPrepending = false;
    this.changeInPlace(() => {
      this.topLoader.classList.add('hidden');
      if (!block) return;
      this.contPages.prepend(block);
      this.fitScrollBlock(block);
      this.loadedPages.unshift(prev);
    });
    if (block) this.loadNearbyPages();
  }

  /** A page's 15 lines as printed: { html, first }, or null without the layout or its words. */
  async fetchMushafPage(page) {
    const usesPrintFont = getState().arabicFont === 'madinah';
    try {
      const [layout, wordData, family] = await Promise.all([
        fetchV4Layout(),
        fetchPageWords(page),
        usesPrintFont ? loadPrintFont(page).catch(() => null) : null,
        loadQuranText(),
      ]);
      const pageLines = layout?.[String(page)];
      const words = wordData?.words;
      if (!pageLines || !words?.length) return null;
      // Without its font or glyph codes, the page is still readable in the simple lettering
      const printFamily = family && words.every((w) => w.glyphs) ? family : null;
      const html = this.buildV4MushafPageHtml(page, pageLines, words, printFamily);
      return html && { html, first: words[0] };
    } catch {
      return null;
    }
  }

  async restorePrintFont(block) {
    const page = Number(block.dataset.page);
    if (!block.querySelector('.is-print')) return;
    const isMissing = !hasPrintFont(page);
    block.classList.toggle('is-font-loading', isMissing);
    try {
      await loadPrintFont(page);
    } catch {
      // Offline without a copy: the same page in the simple lettering
      if (isMissing) await this.redrawBlock(block);
    }
    block.classList.remove('is-font-loading');
  }

  async redrawBlock(block) {
    block.innerHTML = (await this.fetchScrollBlock(Number(block.dataset.page))).innerHTML;
    this.fitScrollBlock(block);
  }

  /** Once a mushaf page is in the document: its long lines are narrowed. Its size is set in the styles. */
  fitScrollBlock(block) {
    const lines = block.querySelector('.mushaf-lines');
    if (!lines) return;
    this.printObserver.observe(block);
    const size = parseFloat(getComputedStyle(lines).fontSize);
    this.fitLines(lines, gridOf(lines), size, lines.clientWidth);
  }

  /** A page's verses, without those of other surahs when only one is shown. */
  versesToShow(ayahs) {
    return this.oneSurah ? ayahs.filter((a) => a.surah.number === this.oneSurah) : ayahs;
  }

  async fetchScrollBlock(page) {
    if (this.shownContent.startsWith('mushaf')) {
      const mushaf = await this.fetchMushafPage(page);
      if (mushaf) {
        const block = document.createElement('div');
        block.className = 'scroll-page-block';
        block.dataset.page = String(page);
        block.innerHTML = `<div class="mushaf-page-body" dir="rtl">${mushaf.html}</div>${this.pageBreakHtml(page)}`;
        return block;
      }
    }
    const book = getReadingMode() === 'translation' ? getReaderTranslation() : null;
    const [ayahs, texts, transliteration] = await Promise.all([
      fetchPage(page),
      book && fetchPageEdition(page, book.id),
      book && getState().translationView.transliteration ? fetchPageTransliteration(page) : null,
      requireQuranText(),
    ]);
    // The bismillah above a surah is worded like the book's own translation of 1:1
    const opensWithBismillah = ayahs.some((a) => a.numberInSurah === 1 && a.surah.number !== 1 && a.surah.number !== 9);
    const bismillah =
      book && opensWithBismillah ? (await fetchPageEdition(1, book.id).catch(() => null))?.get('1:1') : null;
    return this.createScrollBlock(page, this.versesToShow(ayahs), { translation: book && { book, texts, transliteration, bismillah } });
  }

  reportLoadFailure(page) {
    this.lastLoadFailure = Date.now();
    this.onToast(t('toastOfflinePage', { page }));
  }

  /**
   * Sizes one-screen Mushaf View. Every page shares one letter size, column width and line
   * height, worked out from the screen alone, so turning a page never changes them.
   */
  fitMushafPage() {
    if (getReadingMode() !== 'page') return;
    const body = this.pageBody;
    if (!body) return;

    const style = getComputedStyle(body);
    const availH = body.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const availW = body.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (availH < 80 || availW < 100) return;

    // Phones and tablets held sideways scroll vertically, so there only the width limits the letter size
    const canScroll = sidewaysQuery.matches;
    const grid = gridOf(body.querySelector('.mushaf-lines'));
    const size = canScroll
      ? availW / grid.column
      : Math.min(availW / grid.column, availH / (PAGE_LINES * grid.minLine));
    const column = Math.min(availW, size * grid.maxColumn);
    const lineHeight = canScroll ? size * 1.65 : Math.min(availH / PAGE_LINES, size * grid.maxLine);
    body.style.setProperty('--mushaf-page-font-size', `${size.toFixed(2)}px`);
    // The page details around the text line up with its edges, so the stage shares these
    const stage = body.closest('.page-stage');
    const inset = Math.max(0, (availH - lineHeight * PAGE_LINES) / 2);
    stage.style.setProperty('--mushaf-column', `${column.toFixed(2)}px`);
    stage.style.setProperty('--mushaf-inset', `${inset.toFixed(2)}px`);
    body.style.setProperty('--mushaf-line-height', `${lineHeight.toFixed(2)}px`);

    this.fitLines(body, grid, size, column);
  }

  /** The few lines longer than the column are narrowed slightly instead of shrinking the page. */
  fitLines(container, grid, size, column) {
    const lines = [...container.querySelectorAll('.mushaf-line-ayah')];
    for (const line of lines) {
      line.style.width = '';
      line.style.transform = '';
      line.classList.add('is-measuring');
    }
    const natural = lines.map((line) => {
      const gap = line.classList.contains('is-centered') ? grid.centeredWordGap : grid.minWordGap;
      let width = (line.children.length - 1) * size * gap;
      for (const word of line.children) width += word.getBoundingClientRect().width;
      return width;
    });
    lines.forEach((line, i) => {
      line.classList.remove('is-measuring');
      if (natural[i] <= column) return;
      line.style.width = `${(natural[i] / size).toFixed(4)}em`;
      line.style.transform = `scaleX(${(column / natural[i]).toFixed(4)})`;
    });
  }

  async renderSinglePage(targetPage, { highlightVerse = null } = {}) {
    const p = Math.max(1, Math.min(TOTAL_PAGES, Number(targetPage)));
    const request = (this.pageRequest = {});
    try {
      const mushaf = await this.fetchMushafPage(p);
      let renderedHtml = mushaf?.html;
      let headerMeta = mushaf?.first;

      if (!renderedHtml || !headerMeta) {
        const [ayahs] = await Promise.all([
          fetchPage(p),
          requireQuranText(),
        ]);
        const first = ayahs[0];
        renderedHtml = this.buildPageInnerHtml(ayahs, p, { isPageMode: true });
        headerMeta = {
          surah: first.surah.number,
          ayah: first.numberInSurah,
          juz: first.juz,
        };
      }

      // A newer page turn or setting change has started since
      if (this.pageRequest !== request) return;

      this.pageBody.innerHTML = renderedHtml;
      this.pageBody.scrollTop = 0;
      this.pageStage.scrollTop = 0; // what scrolls on phones and tablets held sideways

      this.fitMushafPage();

      this.currentPage = p;
      this.currentSurah = highlightVerse?.surah || headerMeta.surah;
      this.currentAyah = highlightVerse?.ayah || headerMeta.ayah;
      this.currentJuz = headerMeta.juz;
      setLastPosition({ surah: this.currentSurah, ayah: this.currentAyah, page: this.currentPage });
      this.emitHud();

      this.btnPrevPage.disabled = p <= 1;
      this.btnNextPage.disabled = p >= TOTAL_PAGES;

      if (highlightVerse) {
        this.flashVerse(highlightVerse.surah, highlightVerse.ayah);
      }

      // Quietly prefetch neighbors for instantaneous 15-line page swiping
      if (p < TOTAL_PAGES) {
        fetchPageWords(p + 1).catch(() => {});
        if (shownQuranFont() === 'madinah') loadPrintFont(p + 1).catch(() => {});
        fetchPage(p + 1).catch(() => {});
      }
      if (p > 1) {
        fetchPageWords(p - 1).catch(() => {});
        if (shownQuranFont() === 'madinah') loadPrintFont(p - 1).catch(() => {});
        fetchPage(p - 1).catch(() => {});
      }
    } catch {
      if (this.pageRequest !== request) return;
      this.pageBody.innerHTML = `<div class="empty-state">${escapeHtml(t('readerPageNotCached', { page: p }))}</div>`;
    }
  }

  updateVisiblePositionFromScroll() {
    // The jump already set the position; the verse before it may share its first line
    if (this.hasJumpTarget() || !this.loadedPages.length) return;
    const anchorY = this.readingTop() + 12;
    const blocks = this.contPages.querySelectorAll('.scroll-page-block');
    let activeBlock = null;
    for (const block of blocks) {
      const rect = block.getBoundingClientRect();
      if (rect.top <= anchorY && rect.bottom >= anchorY) {
        activeBlock = block;
        break;
      }
      if (rect.top > anchorY && !activeBlock) {
        activeBlock = block;
        break;
      }
    }
    if (!activeBlock) return;
    const pageNum = Number(activeBlock.dataset.page);
    const verses = activeBlock.querySelectorAll('.ayah-span');
    let found = null;
    for (const v of verses) {
      const r = v.getBoundingClientRect();
      if (r.bottom >= anchorY - 12) {
        found = v;
        break;
      }
    }
    // Between two pages, the page's last verse is the one just passed
    if (!found) found = verses[verses.length - 1];
    if (found) {
      const s = Number(found.dataset.surah);
      const a = Number(found.dataset.ayah);
      const j = Number(found.dataset.juz);
      if (pageNum !== this.currentPage || s !== this.currentSurah || a !== this.currentAyah) {
        this.currentPage = pageNum;
        this.currentSurah = s;
        this.currentAyah = a;
        this.currentJuz = j || this.currentJuz;
        setLastPosition({ surah: s, ayah: a, page: pageNum });
        this.emitHud();
      }
    }
  }

  emitHud() {
    this.onHudUpdate({
      surah: this.currentSurah,
      ayah: this.currentAyah,
      page: this.currentPage,
      juz: this.currentJuz,
    });
  }

  async switchMode(nextMode) {
    if (nextMode === getReadingMode()) return;
    const saved = {
      page: this.currentPage,
      surah: this.currentSurah,
      ayah: this.currentAyah,
    };
    setReadingMode(nextMode);
    this.applyModeClasses(nextMode);
    await this.jumpTo({ page: saved.page, surah: saved.surah, ayah: saved.ayah, highlight: true, smooth: false });
  }

  async jumpTo({ page, surah = null, ayah = null, offset = 0, highlight = true, smooth = true }) {
    // Saved positions may hold a page number from the APIs' different page breaks
    if (surah && ayah) page = pageOfVerse(surah, ayah);
    const mode = getReadingMode();
    const verseRef = surah && ayah ? { surah, ayah } : null;
    // A page alone opens the surah named with it in Navigate: the last one to begin by then
    this.oneSurah = showsOneSurah() ? surah || SURAHS.filter((s) => s.p <= page).pop().n : null;

    if (mode !== 'page') {
      const existingEl = verseRef
        ? this.contPages.querySelector(`.ayah-span[data-surah="${verseRef.surah}"][data-ayah="${verseRef.ayah}"]`)
        : this.contPages.querySelector(`.scroll-page-block[data-page="${page}"]`);

      if (existingEl && this.loadedPages.includes(page) && this.shownContent === this.contentKey()) {
        this.startJump({ page, verse: verseRef, smooth });
        if (verseRef && highlight) this.flashVerse(verseRef.surah, verseRef.ayah);
        this.currentPage = page;
        const verseEl = verseRef ? existingEl : existingEl.querySelector('.ayah-span');
        if (verseEl) {
          this.currentSurah = Number(verseEl.dataset.surah);
          this.currentAyah = Number(verseEl.dataset.ayah);
          this.currentJuz = Number(verseEl.dataset.juz) || this.currentJuz;
        }
        setLastPosition({ surah: this.currentSurah, ayah: this.currentAyah, page: this.currentPage });
        this.emitHud();
      } else {
        await this.renderContinuousFromPage(page, { scrollToVerse: verseRef, offset, highlight });
      }
    } else {
      await this.renderSinglePage(page, { highlightVerse: verseRef });
    }
  }

  /** Redraws Translation Mode after its translation or options change, from the verse being read. */
  refreshTranslation() {
    if (getReadingMode() !== 'translation' || this.shownContent === this.contentKey()) return;
    this.jumpTo({ page: this.currentPage, surah: this.currentSurah, ayah: this.currentAyah, highlight: false, smooth: false });
  }

  /** Marks the verse last studied, moving the reader only if that verse is off screen. */
  returnToVerse({ page, surah, ayah }) {
    if (getReadingMode() !== 'page') {
      const rect = this.verseRect(surah, ayah);
      if (rect && rect.bottom > this.readingTop() && rect.top < window.innerHeight - 100) {
        this.flashVerse(surah, ayah);
        return;
      }
    }
    this.jumpTo({ page, surah, ayah, highlight: true });
  }

  flashVerse(surah, ayah) {
    const selector = `.ayah-span[data-surah="${surah}"][data-ayah="${ayah}"]`;
    document.querySelectorAll(selector).forEach((el) => {
      el.classList.remove('flash-highlight');
      void el.offsetWidth;
      el.classList.add('flash-highlight');
      setTimeout(() => el.classList.remove('flash-highlight'), 1500);
    });
  }

  setSelectedVerse(surah, ayah) {
    document.querySelectorAll('.ayah-span.is-selected').forEach((el) => el.classList.remove('is-selected'));
    if (!surah || !ayah) {
      this.selectedVerseKey = null;
      return;
    }
    this.selectedVerseKey = `${surah}:${ayah}`;
    document
      .querySelectorAll(`.ayah-span[data-surah="${surah}"][data-ayah="${ayah}"]`)
      .forEach((el) => el.classList.add('is-selected'));
  }

  async setPlayingVerse(surah, ayah) {
    document.querySelectorAll('.ayah-span.is-playing').forEach((el) => el.classList.remove('is-playing'));
    if (!surah || !ayah) {
      this.playingVerseKey = null;
      return;
    }
    const key = `${surah}:${ayah}`;
    this.playingVerseKey = key;
    const selector = `.ayah-span[data-surah="${surah}"][data-ayah="${ayah}"]`;
    const mode = getReadingMode();
    const container = mode === 'page' ? this.pageBody : this.contPages;
    let target = container?.querySelector(selector);
    // The reader stays still behind Study Mode
    const canMove = () => !document.body.classList.contains('sheet-open');

    if (!target && canMove()) {
      try {
        const v = await fetchVerse(surah, ayah);
        if (this.playingVerseKey !== key) return;
        await this.jumpTo({ page: v.page, surah, ayah, highlight: false, instant: false });
        target = container?.querySelector(selector);
      } catch {
        // Ignore if offline
      }
    }

    if (this.playingVerseKey !== key) return;
    document.querySelectorAll(selector).forEach((el) => el.classList.add('is-playing'));

    if (target && mode !== 'page' && canMove()) {
      const rect = this.verseRect(surah, ayah);
      const vh = window.innerHeight || 700;
      if (rect.top < 84 || rect.bottom > vh - 130) {
        this.jumpTarget = null;
        if (rect.height > vh - 214) {
          // Too tall to fit: center would hide how the verse begins
          window.scrollBy({ top: rect.top - this.readingTop(), behavior: 'smooth' });
        } else {
          window.scrollBy({ top: rect.top - (vh - rect.height) / 2, behavior: 'smooth' });
        }
      }
    }
  }

  refreshSavedHighlights() {
    const saved = savedVerseClasses();
    document.querySelectorAll('.ayah-span').forEach((el) => {
      const classes = saved.get(`${el.dataset.surah}:${el.dataset.ayah}`) || '';
      el.classList.toggle('is-saved', classes.includes('is-saved'));
      el.classList.toggle('is-question', classes.includes('is-question'));
    });
  }

  refreshBookmarkHighlights() {
    const bm = getState().bookmark;
    document.querySelectorAll('.ayah-span.is-bookmarked').forEach((el) => {
      el.classList.remove('is-bookmarked');
    });
    document
      .querySelectorAll(`.ayah-span[data-surah="${bm.surah}"][data-ayah="${bm.ayah}"]`)
      .forEach((el) => {
        el.classList.add('is-bookmarked');
      });
  }

  refreshBreakLabels() {
    this.contPages.querySelectorAll('.page-break-divider').forEach((div) => {
      const p = Number(div.dataset.breakPage);
      const pill = div.querySelector('.page-break-pill');
      if (pill) {
        pill.textContent = String(p);
        pill.setAttribute('aria-label', t('pageLabel', { page: p }));
      }
    });
  }

  /** Redraws the text after its font changes, from the verse being read. */
  refreshFont() {
    if (getReadingMode() === 'page') return this.refreshTajweedDisplay();
    return this.jumpTo({ page: this.currentPage, surah: this.currentSurah, ayah: this.currentAyah, highlight: false, smooth: false });
  }

  async refreshTajweedDisplay() {
    if (getReadingMode() === 'page') {
      // Drop hidden scroll blocks so switching modes re-renders them with the new setting
      this.contRequest += 1;
      this.contPages.innerHTML = '';
      this.loadedPages = [];
      await this.renderSinglePage(this.currentPage);
      return;
    }
    const blocks = Array.from(this.contPages.querySelectorAll('.scroll-page-block'));
    await Promise.all(
      blocks.map(async (block) => {
        const p = Number(block.dataset.page);
        if (!p) return;
        try {
          await this.redrawBlock(block);
        } catch {
          // Leave existing block untouched if offline
        }
      })
    );
    if (this.playingVerseKey) {
      const [ps, pa] = this.playingVerseKey.split(':').map(Number);
      document
        .querySelectorAll(`.ayah-span[data-surah="${ps}"][data-ayah="${pa}"]`)
        .forEach((el) => el.classList.add('is-playing'));
    }
  }

  refreshLocalizedContent() {
    this.renderSurahEnd();
    this.refreshBreakLabels();
    document.querySelectorAll('[data-surah-banner]').forEach((el) => {
      const meta = getSurahMeta(Number(el.dataset.surahBanner));
      el.setAttribute('aria-label', t('ariaSurahHeading', { name: formatSurahName(meta) }));
    });
    document.querySelectorAll('.ayah-span').forEach((el) => {
      const s = Number(el.dataset.surah);
      const a = Number(el.dataset.ayah);
      const meta = getSurahMeta(s);
      el.setAttribute('aria-label', t('ariaAyahLabel', { surah: formatSurahName(meta), ayah: a }));
    });
  }
}
