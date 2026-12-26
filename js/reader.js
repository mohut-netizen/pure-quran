import { TOTAL_PAGES, getSurahMeta, renderAyahOrb } from './meta.js';
import { fetchPage, fetchV4Layout, fetchPageWords, fetchVerse, stripLeadingBismillah, normalizeForKfgqpc, CANONICAL_BISMILLAH, escapeHtml } from './api.js';
import { getState, setLastPosition, setReadingMode } from './store.js';
import { formatHizbLocalized, formatSurahName, t } from './i18n.js';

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

const SURAH_HEADER_SVG = `<svg viewBox="0 0 640 62" class="surah-header-svg" aria-hidden="true">
  <!-- Single continuous outer rounded border background & shaded margin band -->
  <rect x="0.75" y="0.75" width="638.5" height="60.5" rx="7" fill="var(--gold-soft)" stroke="var(--gold)" stroke-width="1.4"/>
  <!-- Single continuous inner clean cartouche cutout spanning left scalloped bracket to right scalloped bracket -->
  <path d="M84 5.2 H556 C562.5 5.2 565.5 10.2 570.5 12.8 C571.5 17 576 19.2 580.2 20.5 C583.5 25 587.5 28.5 592 31 C587.5 33.5 583.5 37 580.2 41.5 C576 42.8 571.5 45 570.5 49.2 C565.5 51.8 562.5 56.8 556 56.8 H84 C77.5 56.8 74.5 51.8 69.5 49.2 C68.5 45 64 42.8 59.8 41.5 C56.5 37 52.5 33.5 48 31 C52.5 28.5 56.5 25 59.8 20.5 C64 19.2 68.5 17 69.5 12.8 C74.5 10.2 77.5 5.2 84 5.2 Z" fill="var(--bg-page)" stroke="var(--gold)" stroke-width="1.2" stroke-linejoin="round"/>
  <!-- Left & mirrored right ornamental end motifs -->
  <g>${SURAH_HEADER_END_ORNAMENT}</g>
  <g transform="translate(640, 0) scale(-1, 1)">${SURAH_HEADER_END_ORNAMENT}</g>
</svg>`;

export class QuranReader {
  constructor({ onOpenVerse, onToast, onHudUpdate }) {
    this.onOpenVerse = onOpenVerse;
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
    this.pageHeadJuz = document.getElementById('page-head-juz');
    this.pageHeadSurah = document.getElementById('page-head-surah');
    this.pageBody = document.getElementById('mushaf-page-body');
    this.pageFootNum = document.getElementById('page-foot-number');
    this.btnPrevPage = document.getElementById('btn-prev-page');
    this.btnNextPage = document.getElementById('btn-next-page');

    this.loadedPages = []; // sorted ascending list of page numbers currently in continuous DOM
    this.isPrepending = false;
    this.isAppending = false;
    this.scrollTick = false;

    this.currentPage = getState().lastPosition.page || 1;
    this.currentSurah = getState().lastPosition.surah || 1;
    this.currentAyah = getState().lastPosition.ayah || 1;
    this.currentJuz = 1;
    this.currentHizbQuarter = 0;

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

  async init() {
    const mode = getState().readingMode;
    this.applyModeClasses(mode);
    const pos = getState().lastPosition;
    await this.jumpTo({ page: pos.page, surah: pos.surah, ayah: pos.ayah, highlight: false });
  }

  applyModeClasses(mode) {
    document.body.classList.toggle('mode-scroll', mode === 'scroll');
    document.body.classList.toggle('mode-page', mode === 'page');
    document.documentElement.style.overflow = mode === 'page' ? 'hidden' : '';
    document.documentElement.style.overscrollBehavior = mode === 'page' ? 'none' : '';
    this.contView.classList.toggle('hidden', mode !== 'scroll');
    this.pageView.classList.toggle('hidden', mode !== 'page');
    if (mode === 'page') {
      window.scrollTo(0, 0);
    }

    document.querySelectorAll('[data-mode-pick]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.modePick === mode);
    });
  }

  initObservers() {
    this.sentinelObserver = new IntersectionObserver(
      (entries) => {
        if (getState().readingMode !== 'scroll') return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === this.botSentinel) {
            this.appendNextPage();
          } else if (entry.target === this.topSentinel) {
            this.prependPrevPage();
          }
        }
      },
      { rootMargin: '600px 0px 600px 0px' }
    );
    this.sentinelObserver.observe(this.topSentinel);
    this.sentinelObserver.observe(this.botSentinel);

    window.addEventListener(
      'scroll',
      () => {
        if (getState().readingMode !== 'scroll' || this.scrollTick) return;
        this.scrollTick = true;
        requestAnimationFrame(() => {
          this.updateVisiblePositionFromScroll();
          this.scrollTick = false;
        });
      },
      { passive: true }
    );
  }

  bindEvents() {
    // Long-press or double-tap a verse to open Study Sheet; single-tap toggles chrome bars
    this.root.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    this.root.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    this.root.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    this.root.addEventListener('pointercancel', () => this.cancelLongPress());

    // Prevent native iOS context menu during long-press; on desktop right-click opens Verse Sheet
    this.root.addEventListener('contextmenu', (e) => {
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

    // Classic Page View arrow buttons (RTL: right arrow = prev page, left arrow = next page)
    this.btnPrevPage.addEventListener('click', (e) => {
      e.stopPropagation();
      this.turnPage(-1);
    });
    this.btnNextPage.addEventListener('click', (e) => {
      e.stopPropagation();
      this.turnPage(1);
    });

    // Classic Page View swipe gestures (clean page turn, no manual card dragging).
    // Uses Pointer Events so both mobile touch and desktop mouse/trackpad switch pages cleanly.
    this.pageView.addEventListener('pointerdown', (e) => this.handlePagePointerDown(e));
    this.pageView.addEventListener('pointermove', (e) => this.handlePagePointerMove(e));
    this.pageView.addEventListener('pointerup', (e) => this.handlePagePointerUp(e));
    this.pageView.addEventListener('pointercancel', () => this.resetPageSwipe());
    this.pageView.addEventListener('touchmove', (e) => {
      if (this.swipeLocked === 'h' && e.cancelable) e.preventDefault();
    }, { passive: false });

    // Re-fit single-screen Classic Page View when viewport resizes or rotates
    this.fitTimer = null;
    window.addEventListener('resize', () => {
      if (getState().readingMode !== 'page') return;
      clearTimeout(this.fitTimer);
      this.fitTimer = setTimeout(() => this.fitMushafPage(), 60);
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (getState().readingMode === 'page') this.fitMushafPage();
      });
    }
  }

  handlePointerDown(e) {
    if (e.target.closest('button, input, a')) return;
    if (e.button !== undefined && e.button !== 0) return;

    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.longPressTriggered = false;

    const ayahEl = e.target.closest('.ayah-span');
    this.cancelLongPress();

    if (ayahEl) {
      this.longPressTarget = ayahEl;
      ayahEl.classList.add('pressing');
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
      const p = Number(ayahEl.dataset.page);
      const key = `${s}:${a}`;
      const now = Date.now();

      // Double-tap on the same verse opens Study Sheet (alternative to tap-and-hold)
      if (this.lastVerseTapKey === key && now - this.lastVerseTapTime < 280) {
        this.lastVerseTapTime = 0;
        this.lastVerseTapKey = null;
        if (this.singleTapTimer) {
          clearTimeout(this.singleTapTimer);
          this.singleTapTimer = null;
        }
        this.clearSelection();
        if (navigator.vibrate) {
          try { navigator.vibrate(10); } catch {}
        }
        this.setSelectedVerse(s, a);
        this.onOpenVerse({ surah: s, ayah: a, page: p });
        return;
      }

      this.lastVerseTapTime = now;
      this.lastVerseTapKey = key;
      if (this.singleTapTimer) clearTimeout(this.singleTapTimer);
      this.singleTapTimer = setTimeout(() => {
        document.body.classList.toggle('chrome-hidden');
        this.singleTapTimer = null;
        if (getState().readingMode === 'page') {
          setTimeout(() => this.fitMushafPage(), 280);
        }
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
    document.body.classList.toggle('chrome-hidden');
    if (getState().readingMode === 'page') {
      setTimeout(() => this.fitMushafPage(), 280);
    }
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
    if (getState().readingMode !== 'page' || !e.isPrimary) return;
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
   */
  buildV4MushafPageHtml(pageNum, pageLines, words) {
    const expectedCount = pageLines.reduce((sum, l) => sum + (l[0] === 'a' ? l[2] : 0), 0);
    if (!expectedCount || words.length !== expectedCount) {
      return null;
    }

    const bm = getState().bookmark;
    let cursor = 0;
    const rowsHtml = [];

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
          if (isSel) cls.push('is-selected');
          const nextWord = words[cursor - value + idx + 1];
          const nextWordStartsWithBa = nextWord && !nextWord.isEnd ? nextWord.text.trimStart().startsWith('\u0628') : false;
          const content = w.isEnd
            ? renderAyahOrb(w.ayah)
            : escapeHtml(normalizeForKfgqpc(w.text, { nextWordStartsWithBa }));
          return `<span class="${cls.join(' ')}" tabindex="${w.isEnd ? '0' : '-1'}" role="button" aria-label="${escapeHtml(t('ariaAyahLabel', { surah: w.surah, ayah: w.ayah }))}" data-surah="${w.surah}" data-ayah="${w.ayah}" data-page="${pageNum}" data-juz="${w.juz}">${content}</span>`;
        }).join('');
        rowsHtml.push(`<div class="mushaf-line mushaf-line-ayah${isCentered ? ' is-centered' : ' is-justified'}" dir="rtl" lang="ar">${inner}</div>`);
      }
    }

    return `<div class="mushaf-lines" data-line-count="${pageLines.length}">${rowsHtml.join('')}</div>`;
  }

  buildPageInnerHtml(ayahs, pageNum, { isPageMode = false } = {}) {
    const bm = getState().bookmark;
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
        if (s.number !== 1 && s.number !== 9) {
          html += `<div class="bismillah-line" dir="rtl" lang="ar" aria-label="Bismillah ir-Rahman ir-Rahim">\uFDFD</div>`;
        }
      }

      if (!openFlow) {
        html += `<div class="scroll-page-flow" dir="rtl" lang="ar">`;
        openFlow = true;
      }

      const displayTxt = normalizeForKfgqpc(stripLeadingBismillah(a.text, s.number, a.numberInSurah));
      const isBm = bm.surah === s.number && bm.ayah === a.numberInSurah;
      const isSel = this.selectedVerseKey === `${s.number}:${a.numberInSurah}`;
      const isPlay = this.playingVerseKey === `${s.number}:${a.numberInSurah}`;
      const classes = ['ayah-span'];
      if (isBm) classes.push('is-bookmarked');
      if (isSel) classes.push('is-selected');
      if (isPlay) classes.push('is-playing');

      html += `<span class="${classes.join(' ')}" tabindex="0" role="button" aria-label="${escapeHtml(t('ariaAyahLabel', { surah: formatSurahName(getSurahMeta(s.number)), ayah: a.numberInSurah }))}" data-surah="${s.number}" data-ayah="${a.numberInSurah}" data-page="${pageNum}" data-juz="${a.juz}">${escapeHtml(displayTxt)}${renderAyahOrb(a.numberInSurah)}</span> `;
    }

    if (openFlow) {
      html += `</div>`;
    }

    if (!isPageMode) {
      html += `<div class="page-break-divider" data-break-page="${pageNum}"><span class="page-break-pill" aria-label="${escapeHtml(t('pageLabel', { page: pageNum }))}">${pageNum}</span></div>`;
    }
    return html;
  }

  async renderContinuousFromPage(targetPage, { scrollToVerse = null, highlight = false } = {}) {
    const p = Math.max(1, Math.min(TOTAL_PAGES, Number(targetPage)));
    this.contPages.innerHTML = '';
    this.loadedPages = [];

    try {
      const ayahs = await fetchPage(p);
      const block = this.createScrollBlock(p, ayahs);
      this.contPages.appendChild(block);
      this.loadedPages.push(p);

      this.currentPage = p;
      const targetAyah =
        (scrollToVerse && ayahs.find((a) => a.surah.number === scrollToVerse.surah && a.numberInSurah === scrollToVerse.ayah)) ||
        ayahs[0];
      if (targetAyah) {
        this.currentSurah = targetAyah.surah.number;
        this.currentAyah = targetAyah.numberInSurah;
        this.currentJuz = targetAyah.juz;
        this.emitHud();
      }

      // Scroll cleanly to target verse or top of page block (keep Surah banner visible on ayah 1)
      requestAnimationFrame(() => {
        if (scrollToVerse && !(scrollToVerse.surah === 1 && scrollToVerse.ayah === 1)) {
          this.scrollToVerseElement(scrollToVerse.surah, scrollToVerse.ayah, { highlight, instant: true });
        } else {
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      });

      // Preload next & previous page smoothly so scrolling never hits a dead end
      if (p < TOTAL_PAGES) this.appendNextPage();
      if (p > 1) {
        fetchPage(p - 1).catch(() => {});
      }
    } catch (err) {
      this.contPages.innerHTML = `<div class="empty-state">${escapeHtml(t('readerLoadPageError', { page: p }))}</div>`;
    }
  }

  createScrollBlock(pageNum, ayahs) {
    const block = document.createElement('div');
    block.className = 'scroll-page-block';
    block.dataset.page = String(pageNum);
    block.innerHTML = this.buildPageInnerHtml(ayahs, pageNum, { isPageMode: false });
    return block;
  }

  async appendNextPage() {
    if (this.isAppending || !this.loadedPages.length) return;
    const last = this.loadedPages[this.loadedPages.length - 1];
    if (last >= TOTAL_PAGES) return;

    this.isAppending = true;
    this.botLoader.classList.remove('hidden');
    const next = last + 1;
    try {
      const ayahs = await fetchPage(next);
      if (!this.loadedPages.includes(next)) {
        const block = this.createScrollBlock(next, ayahs);
        this.contPages.appendChild(block);
        this.loadedPages.push(next);
      }
    } catch {
      this.onToast(t('toastOfflinePage', { page: next }));
    } finally {
      this.botLoader.classList.add('hidden');
      this.isAppending = false;
    }
  }

  async prependPrevPage() {
    if (this.isPrepending || !this.loadedPages.length) return;
    const first = this.loadedPages[0];
    if (first <= 1) return;

    this.isPrepending = true;
    this.topLoader.classList.remove('hidden');
    const prev = first - 1;
    try {
      const ayahs = await fetchPage(prev);
      if (!this.loadedPages.includes(prev)) {
        const prevHeight = document.documentElement.scrollHeight;
        const block = this.createScrollBlock(prev, ayahs);
        this.contPages.prepend(block);
        this.loadedPages.unshift(prev);
        // Compensate scroll offset so user stays glued to the exact verse they were reading
        const delta = document.documentElement.scrollHeight - prevHeight;
        if (delta > 0) {
          window.scrollBy({ top: delta, behavior: 'instant' });
        }
      }
    } catch {
      this.onToast(t('toastOfflinePage', { page: prev }));
    } finally {
      this.topLoader.classList.add('hidden');
      this.isPrepending = false;
    }
  }

  /**
   * Auto-fits Classic Page View so the ENTIRE Mushaf page fits on 1 exact screen
   * without clipping or scrolling (ignoring the Continuous Scroll font size slider).
   */
  fitMushafPage() {
    if (getState().readingMode !== 'page') return;
    const body = this.pageBody;
    if (!body) return;

    const availH = body.clientHeight;
    const availW = body.clientWidth;
    if (availH < 80 || availW < 100) return;

    // On ultra-short landscape phones (< 460px tall), prioritize readable minimum size
    const isShortLandscape = window.innerWidth > window.innerHeight && window.innerHeight < 500;
    if (isShortLandscape) {
      const landSize = Math.max(18, Math.min(26, availW / 24));
      body.style.setProperty('--mushaf-page-font-size', `${landSize.toFixed(2)}px`);
      return;
    }

    const minSize = 11;
    // Balanced max so short pages like Al-Fatihah don't appear overly zoomed in
    const maxSize = Math.min(30, Math.max(18, availW / 15.2));

    let low = minSize;
    let high = maxSize;
    let best = minSize;

    // Measure with flex-start so overflow is never clipped at the top edge
    body.style.justifyContent = 'flex-start';
    for (let i = 0; i < 11; i++) {
      const mid = (low + high) / 2;
      body.style.setProperty('--mushaf-page-font-size', `${mid.toFixed(2)}px`);
      const fitsH = body.scrollHeight <= availH + 1;
      const fitsW = body.scrollWidth <= availW + 1;
      if (fitsH && fitsW) {
        best = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    // Small breathing margin so lower diacritics never clip on the bottom border
    const finalSize = Math.max(minSize, best - 0.35);
    body.style.setProperty('--mushaf-page-font-size', `${finalSize.toFixed(2)}px`);
    body.style.justifyContent = '';
  }

  async renderSinglePage(targetPage, { highlightVerse = null } = {}) {
    const p = Math.max(1, Math.min(TOTAL_PAGES, Number(targetPage)));
    try {
      // Load QUL 1441H 15-line layout + exact Quran.com v4 word list in parallel with page metadata
      let renderedHtml = null;
      let headerMeta = null;

      try {
        const [layout, wordData] = await Promise.all([fetchV4Layout(), fetchPageWords(p)]);
        const pageLines = layout?.[String(p)];
        if (pageLines && wordData?.words?.length) {
          renderedHtml = this.buildV4MushafPageHtml(p, pageLines, wordData.words);
          const firstWord = wordData.words[0];
          if (firstWord) {
            headerMeta = {
              surah: firstWord.surah,
              ayah: firstWord.ayah,
              juz: firstWord.juz,
              hizbQuarter: firstWord.hizbQuarter,
            };
          }
        }
      } catch {
        // Fallback below to alquran.cloud flow renderer
      }

      if (!renderedHtml || !headerMeta) {
        const ayahs = await fetchPage(p);
        const first = ayahs[0];
        renderedHtml = this.buildPageInnerHtml(ayahs, p, { isPageMode: true });
        headerMeta = {
          surah: first.surah.number,
          ayah: first.numberInSurah,
          juz: first.juz,
          hizbQuarter: first.hizbQuarter,
        };
      }

      const meta = getSurahMeta(headerMeta.surah);
      this.currentHizbQuarter = headerMeta.hizbQuarter || 0;
      this.pageHeadJuz.textContent = headerMeta.hizbQuarter
        ? `${t('juzLabel', { juz: headerMeta.juz })} · ${formatHizbLocalized(headerMeta.hizbQuarter)}`
        : t('juzLabel', { juz: headerMeta.juz });
      this.pageHeadSurah.textContent = meta.ar;
      this.pageFootNum.textContent = String(p);
      this.pageBody.innerHTML = renderedHtml;
      this.pageBody.scrollTop = 0;

      // Fit entire 15-line page cleanly on 1 exact screen
      requestAnimationFrame(() => this.fitMushafPage());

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
        fetchPage(p + 1).catch(() => {});
      }
      if (p > 1) {
        fetchPageWords(p - 1).catch(() => {});
        fetchPage(p - 1).catch(() => {});
      }
    } catch {
      this.pageBody.innerHTML = `<div class="empty-state">${escapeHtml(t('readerPageNotCached', { page: p }))}</div>`;
    }
  }

  updateVisiblePositionFromScroll() {
    const anchorY = 120;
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
    if (!found && verses[0]) found = verses[0];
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
    if (nextMode === getState().readingMode) return;
    const saved = {
      page: this.currentPage,
      surah: this.currentSurah,
      ayah: this.currentAyah,
    };
    setReadingMode(nextMode);
    this.applyModeClasses(nextMode);
    await this.jumpTo({ page: saved.page, surah: saved.surah, ayah: saved.ayah, highlight: true });
  }

  async jumpTo({ page, surah = null, ayah = null, highlight = true }) {
    const mode = getState().readingMode;
    const verseRef = surah && ayah ? { surah, ayah } : null;

    if (mode === 'scroll') {
      const existingEl = verseRef
        ? this.contPages.querySelector(`.ayah-span[data-surah="${verseRef.surah}"][data-ayah="${verseRef.ayah}"]`)
        : this.contPages.querySelector(`.scroll-page-block[data-page="${page}"]`);

      if (existingEl && this.loadedPages.includes(page)) {
        if (verseRef) {
          this.scrollToVerseElement(verseRef.surah, verseRef.ayah, { highlight, instant: false });
        } else {
          existingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        this.currentPage = page;
        if (verseRef) {
          this.currentSurah = verseRef.surah;
          this.currentAyah = verseRef.ayah;
        }
        setLastPosition({ surah: this.currentSurah, ayah: this.currentAyah, page: this.currentPage });
        this.emitHud();
      } else {
        await this.renderContinuousFromPage(page, { scrollToVerse: verseRef, highlight });
      }
    } else {
      await this.renderSinglePage(page, { highlightVerse: verseRef });
    }
  }

  scrollToVerseElement(surah, ayah, { highlight = false, instant = false } = {}) {
    const el = this.contPages.querySelector(`.ayah-span[data-surah="${surah}"][data-ayah="${ayah}"]`);
    if (!el) return;
    if (ayah === 1 && surah === 1) {
      window.scrollTo({ top: 0, behavior: instant ? 'instant' : 'smooth' });
    } else {
      const rect = el.getBoundingClientRect();
      const targetY = window.scrollY + rect.top - 120;
      window.scrollTo({ top: Math.max(0, targetY), behavior: instant ? 'instant' : 'smooth' });
    }
    if (highlight) this.flashVerse(surah, ayah);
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
    const mode = getState().readingMode;
    const container = mode === 'page' ? this.pageBody : this.contPages;
    let target = container?.querySelector(selector);

    if (!target) {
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

    if (target && mode === 'scroll') {
      const rect = target.getBoundingClientRect();
      const vh = window.innerHeight || 700;
      if (rect.top < 84 || rect.bottom > vh - 130) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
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

  refreshLocalizedContent() {
    this.pageHeadJuz.textContent = this.currentHizbQuarter
      ? `${t('juzLabel', { juz: this.currentJuz })} · ${formatHizbLocalized(this.currentHizbQuarter)}`
      : t('juzLabel', { juz: this.currentJuz });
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
