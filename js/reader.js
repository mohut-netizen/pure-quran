import { TOTAL_PAGES, formatHizb, getSurahMeta, renderAyahOrb } from './meta.js';
import { fetchPage, fetchV4Layout, fetchPageWords, stripLeadingBismillah, normalizeForKfgqpc, CANONICAL_BISMILLAH, escapeHtml } from './api.js';
import { getState, setLastPosition, setReadingMode } from './store.js';
import { toggleLightDarkOverride } from './theme.js';

// Traditional Madani Mushaf arabesque wing (left side; right side mirrors via scaleX(-1))
const SURAH_WING_SVG = `<svg viewBox="0 0 180 84" preserveAspectRatio="none" class="surah-wing-svg" aria-hidden="true">
  <!-- Shaded ornamental field clipped cleanly behind the ogee bracket -->
  <path d="M0 0 H148 C134 0 128 16 116 26 C126 32 134 38 144 42 C134 46 126 52 116 58 C128 68 134 84 148 84 H0 Z" fill="var(--gold-soft)"/>
  <!-- Flowing ogee inner border curving cleanly into the center frame -->
  <path d="M180 0.8 H148 C132 0.8 126 17 114 27 C124 33 132 39 144 42 C132 45 124 51 114 57 C126 67 132 83.2 148 83.2 H180" fill="none" stroke="var(--gold)" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M180 5.5 H150 C138 5.5 132 19 122 28 C130 33 137 38 148 42 C137 46 130 51 122 56 C132 65 138 78.5 150 78.5 H180" fill="none" stroke="var(--gold)" stroke-width="0.75" opacity="0.65"/>
  <!-- Symmetrical arabesque vine scrolls -->
  <g fill="none" stroke="var(--gold)" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 10 C22 10 34 22 46 30 C32 30 22 22 14 26 C8 29 8 38 16 42"/>
    <path d="M4 74 C22 74 34 62 46 54 C32 54 22 62 14 58 C8 55 8 46 16 42"/>
    <path d="M18 6 C36 6 44 16 54 22 C60 12 72 8 82 12 C90 16 94 26 98 30 C106 20 116 14 128 10"/>
    <path d="M18 78 C36 78 44 68 54 62 C60 72 72 76 82 72 C90 68 94 58 98 54 C106 64 116 70 128 74"/>
    <path d="M36 42 C36 22 52 12 70 12 C88 12 104 22 104 42 C104 62 88 72 70 72 C52 72 36 62 36 42 Z" opacity="0.55" stroke-width="0.85"/>
    <path d="M104 42 C110 34 118 32 126 36 C120 40 120 44 126 48 C118 52 110 50 104 42 Z" fill="var(--bg-page)" stroke-width="1"/>
  </g>
  <!-- Subtle emerald-accented side buds -->
  <path d="M22 42 C25 36 31 36 34 42 C31 48 25 48 22 42 Z" fill="var(--accent-soft)" stroke="var(--gold)" stroke-width="0.9"/>
  <path d="M111 42 C114 38 119 38 122 42 C119 46 114 46 111 42 Z" fill="var(--accent)" fill-opacity="0.72" stroke="var(--gold)" stroke-width="0.7"/>
  <!-- Corner trefoil accents -->
  <path d="M38 14 C42 10 47 10 49 16 C44 18 40 17 38 14 Z" fill="var(--gold)" fill-opacity="0.45"/>
  <path d="M38 70 C42 74 47 74 49 68 C44 66 40 67 38 70 Z" fill="var(--gold)" fill-opacity="0.45"/>
  <path d="M96 14 C100 10 105 10 107 16 C102 18 98 17 96 14 Z" fill="var(--gold)" fill-opacity="0.45"/>
  <path d="M96 70 C100 74 105 74 107 68 C102 66 98 67 96 70 Z" fill="var(--gold)" fill-opacity="0.45"/>
  <!-- Central 8-petal Madani lotus rosette -->
  <g transform="translate(70, 42)">
    <g fill="var(--accent-soft)" stroke="var(--gold)" stroke-width="1.05">
      <ellipse rx="5.5" ry="20" transform="rotate(0)"/>
      <ellipse rx="5.5" ry="20" transform="rotate(45)"/>
      <ellipse rx="5.5" ry="20" transform="rotate(90)"/>
      <ellipse rx="5.5" ry="20" transform="rotate(135)"/>
    </g>
    <g fill="var(--gold)" fill-opacity="0.32" stroke="var(--gold)" stroke-width="0.8">
      <ellipse rx="3.4" ry="13.5" transform="rotate(22.5)"/>
      <ellipse rx="3.4" ry="13.5" transform="rotate(67.5)"/>
      <ellipse rx="3.4" ry="13.5" transform="rotate(112.5)"/>
      <ellipse rx="3.4" ry="13.5" transform="rotate(157.5)"/>
    </g>
    <circle r="5.2" fill="var(--bg-page)" stroke="var(--gold)" stroke-width="1.2"/>
    <circle r="2.4" fill="var(--accent)"/>
  </g>
  <!-- Ogee tip finial dot -->
  <circle cx="144" cy="42" r="3" fill="var(--gold)" fill-opacity="0.85"/>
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

    // Gesture state
    this.longPressTimer = null;
    this.longPressTarget = null;
    this.longPressTriggered = false;
    this.pointerStartX = 0;
    this.pointerStartY = 0;
    this.lastTapTime = 0;
    this.singleTapTimer = null;

    // Page-view swipe state
    this.swipeActive = false;
    this.swipeStartX = 0;
    this.swipeStartY = 0;
    this.swipeDeltaX = 0;
    this.swipeLocked = null; // 'h' | 'v' | null

    this.selectedVerseKey = null;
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
    this.contView.classList.toggle('hidden', mode !== 'scroll');
    this.pageView.classList.toggle('hidden', mode !== 'page');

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
    // Long-press, single-tap chrome toggle, double-tap Light/Dark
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

    // Classic Page View touch swipe gestures
    this.pageView.addEventListener('touchstart', (e) => this.handlePageTouchStart(e), { passive: true });
    this.pageView.addEventListener('touchmove', (e) => this.handlePageTouchMove(e), { passive: true });
    this.pageView.addEventListener('touchend', () => this.handlePageTouchEnd());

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

    // Single tap vs Double tap (no conflicts)
    const now = Date.now();
    if (now - this.lastTapTime < 260) {
      this.lastTapTime = 0;
      if (this.singleTapTimer) {
        clearTimeout(this.singleTapTimer);
        this.singleTapTimer = null;
      }
      const nextTheme = toggleLightDarkOverride();
      const autoActive = getState().theme.mode === 'auto';
      const label = nextTheme === 'dark' ? 'Dark mode' : 'Light mode';
      this.onToast(autoActive ? `${label} (override until next switch)` : label);
    } else {
      this.lastTapTime = now;
      if (this.singleTapTimer) clearTimeout(this.singleTapTimer);
      this.singleTapTimer = setTimeout(() => {
        document.body.classList.toggle('chrome-hidden');
        this.singleTapTimer = null;
        if (getState().readingMode === 'page') {
          setTimeout(() => this.fitMushafPage(), 280);
        }
      }, 240);
    }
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

  handlePageTouchStart(e) {
    if (getState().readingMode !== 'page' || e.touches.length !== 1) return;
    this.swipeActive = true;
    this.swipeLocked = null;
    this.swipeStartX = e.touches[0].clientX;
    this.swipeStartY = e.touches[0].clientY;
    this.swipeDeltaX = 0;
    this.mushafCard.style.transition = 'none';
  }

  handlePageTouchMove(e) {
    if (!this.swipeActive || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - this.swipeStartX;
    const dy = e.touches[0].clientY - this.swipeStartY;

    if (!this.swipeLocked && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      this.swipeLocked = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }
    if (this.swipeLocked === 'h') {
      this.cancelLongPress();
      this.swipeDeltaX = dx;
      const damp = dx * 0.42;
      this.mushafCard.style.transform = `translateX(${damp}px)`;
    }
  }

  handlePageTouchEnd() {
    if (!this.swipeActive) return;
    this.swipeActive = false;
    this.mushafCard.style.transition = '';
    this.mushafCard.style.transform = '';

    if (this.swipeLocked === 'h' && Math.abs(this.swipeDeltaX) > 62) {
      // RTL Mushaf page turn: swipe RIGHT -> next page; swipe LEFT -> previous page
      const delta = this.swipeDeltaX > 0 ? 1 : -1;
      this.turnPage(delta);
    }
    this.swipeDeltaX = 0;
    this.swipeLocked = null;
  }

  async turnPage(delta) {
    const next = Math.max(1, Math.min(TOTAL_PAGES, this.currentPage + delta));
    if (next === this.currentPage) return;

    // Gentle directional transition
    this.mushafCard.style.opacity = '0.35';
    this.mushafCard.style.transform = `translateX(${delta > 0 ? '26px' : '-26px'})`;

    await this.renderSinglePage(next);
    this.mushafCard.style.opacity = '1';
    this.mushafCard.style.transform = 'translateX(0)';
  }

  buildSurahBannerHtml(surahNum) {
    const meta = getSurahMeta(surahNum);
    const padId = String(surahNum).padStart(3, '0');
    const fallbackCalligraphy = `<div class="surah-banner-calligraphy" dir="rtl" lang="ar"${surahNum >= 2 ? ' style="display:none"' : ''}><span class="sn-glyph">surah</span><span class="sn-glyph">${padId}</span></div>`;
    const titleHtml = surahNum >= 2
      ? `<img class="surah-qul-svg" src="https://static-cdn.tarteel.ai/qul/fonts/svg/header-surah-svg/surah-${padId}.svg" alt="Surah ${escapeHtml(meta.en)}" loading="lazy" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline-flex';" />${fallbackCalligraphy}`
      : fallbackCalligraphy;
    return `
      <div class="surah-banner" role="heading" aria-level="2" aria-label="Surah ${escapeHtml(meta.en)}">
        <div class="surah-wing left" aria-hidden="true">${SURAH_WING_SVG}</div>
        <div class="surah-banner-center">
          ${titleHtml}
          <div class="surah-banner-meta">${escapeHtml(meta.en)} · ${meta.type} · ${meta.v} Verses</div>
        </div>
        <div class="surah-wing right" aria-hidden="true">${SURAH_WING_SVG}</div>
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
        rowsHtml.push(`<div class="mushaf-line mushaf-line-bismillah" dir="rtl" lang="ar">${normalizeForKfgqpc(CANONICAL_BISMILLAH)}</div>`);
      } else if (type === 'a') {
        const lineWords = words.slice(cursor, cursor + value);
        cursor += value;
        const inner = lineWords.map((w) => {
          const isBm = bm.surah === w.surah && bm.ayah === w.ayah;
          const isSel = this.selectedVerseKey === `${w.surah}:${w.ayah}`;
          const cls = ['ayah-span', 'mushaf-word'];
          if (isBm) cls.push('is-bookmarked');
          if (isSel) cls.push('is-selected');
          const content = w.isEnd
            ? renderAyahOrb(w.ayah)
            : escapeHtml(normalizeForKfgqpc(w.text));
          return `<span class="${cls.join(' ')}" tabindex="${w.isEnd ? '0' : '-1'}" role="button" aria-label="Surah ${w.surah} verse ${w.ayah}" data-surah="${w.surah}" data-ayah="${w.ayah}" data-page="${pageNum}" data-juz="${w.juz}">${content}</span>`;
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
          html += `<div class="bismillah-line" dir="rtl" lang="ar">${normalizeForKfgqpc(CANONICAL_BISMILLAH)}</div>`;
        }
      }

      if (!openFlow) {
        html += `<div class="scroll-page-flow" dir="rtl" lang="ar">`;
        openFlow = true;
      }

      const displayTxt = normalizeForKfgqpc(stripLeadingBismillah(a.text, s.number, a.numberInSurah));
      const isBm = bm.surah === s.number && bm.ayah === a.numberInSurah;
      const isSel = this.selectedVerseKey === `${s.number}:${a.numberInSurah}`;
      const classes = ['ayah-span'];
      if (isBm) classes.push('is-bookmarked');
      if (isSel) classes.push('is-selected');

      html += `<span class="${classes.join(' ')}" tabindex="0" role="button" aria-label="Surah ${escapeHtml(s.englishName)} verse ${a.numberInSurah}" data-surah="${s.number}" data-ayah="${a.numberInSurah}" data-page="${pageNum}" data-juz="${a.juz}">${escapeHtml(displayTxt)}${renderAyahOrb(a.numberInSurah)}</span> `;
    }

    if (openFlow) {
      html += `</div>`;
    }

    if (!isPageMode) {
      html += `<div class="page-break-divider" data-break-page="${pageNum}"><span class="page-break-pill" aria-label="Page ${pageNum}">${pageNum}</span></div>`;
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
      this.contPages.innerHTML = `<div class="empty-state">Unable to load page ${p}. Connect to the internet to cache pages for offline reading.</div>`;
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
      this.onToast(`Could not load page ${next} offline`);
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
      this.onToast(`Could not load page ${prev} offline`);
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
      this.pageHeadJuz.textContent = headerMeta.hizbQuarter
        ? `Juz ${headerMeta.juz} · ${formatHizb(headerMeta.hizbQuarter)}`
        : `Juz ${headerMeta.juz}`;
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
      this.pageBody.innerHTML = `<div class="empty-state">Page ${p} isn't cached offline yet.</div>`;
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
      if (pill) pill.textContent = String(p);
    });
  }
}
