import { getSurahMeta, renderAyahOrb } from './meta.js';
import {
  escapeHtml,
  fetchArabicDictionary,
  fetchAsbabAlNuzul,
  fetchTafsirVerse,
  fetchTranslations,
  fetchVerse,
  fetchWordByWord,
  formatStudyTextToHtml,
  getCachedVerse,
  normalizeForKfgqpc,
  stripLeadingBismillah,
} from './api.js';
import {
  getEnabledTafsirBooks,
  getState,
  getVisibleTabs,
  setBookmark,
  setSelectedTranslation,
  setVisibleTabOrder,
} from './store.js';
import { formatSurahName, formatTab, isRtl, t } from './i18n.js';
import { attachHorizontalDragReorder } from './drag.js';

export class VerseSheet {
  constructor({ onClose, onBookmarkChange, onEditTabs, onToast }) {
    this.onClose = onClose;
    this.onBookmarkChange = onBookmarkChange;
    this.onEditTabs = onEditTabs;
    this.onToast = onToast;

    this.backdrop = document.getElementById('sheet-backdrop');
    this.sheet = document.getElementById('verse-sheet');
    this.grabArea = document.getElementById('sheet-grab-area');
    this.refEl = document.getElementById('sheet-verse-ref');
    this.metaEl = document.getElementById('sheet-verse-meta');
    this.arabicEl = document.getElementById('sheet-arabic-text');
    this.tabsEl = document.getElementById('sheet-tabs');
    this.jumpBar = document.getElementById('tafsir-jump-bar');
    this.swipeViewport = document.getElementById('sheet-swipe-viewport');
    this.swipeTrack = document.getElementById('sheet-swipe-track');

    this.btnBookmark = document.getElementById('btn-sheet-bookmark');
    this.btnExpand = document.getElementById('btn-sheet-expand');
    this.btnClose = document.getElementById('btn-sheet-close');
    this.btnEditTabs = document.getElementById('btn-sheet-edit-tabs');
    this.btnPrev = document.getElementById('btn-verse-prev');
    this.btnNext = document.getElementById('btn-verse-next');
    this.footerRef = document.getElementById('sheet-footer-ref');
    this.footerTab = document.getElementById('sheet-footer-tab');
    this.detachTabStripDrag = null;

    this.isOpen = false;
    this.isFullscreen = false;
    this.surah = 1;
    this.ayah = 1;
    this.page = 1;
    this.activeTabIndex = 0;
    this.renderToken = 0;

    // Horizontal tab swipe state
    this.dragActive = false;
    this.dragLocked = null;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragDeltaX = 0;

    // Sheet pull-down-to-close state
    this.pullStartY = 0;
    this.pullDeltaY = 0;
    this.pulling = false;

    this.bindEvents();
  }

  bindEvents() {
    this.backdrop.addEventListener('click', () => this.close());
    this.btnClose.addEventListener('click', () => this.close());
    this.btnExpand.addEventListener('click', () => this.toggleFullscreen());
    this.btnEditTabs?.addEventListener('click', () => {
      if (this.onEditTabs) this.onEditTabs();
    });

    this.btnBookmark.addEventListener('click', () => {
      setBookmark({ surah: this.surah, ayah: this.ayah, page: this.page });
      this.syncBookmarkButton();
      this.onBookmarkChange({ surah: this.surah, ayah: this.ayah, page: this.page });
      const meta = getSurahMeta(this.surah);
      this.onToast(t('toastBookmarkMoved', { surah: formatSurahName(meta), ref: `${this.surah}:${this.ayah}` }));
    });

    // Previous / Next Verse buttons — LOCKED to active tab!
    this.btnPrev.addEventListener('click', () => this.stepVerse(-1));
    this.btnNext.addEventListener('click', () => this.stepVerse(1));

    // Horizontal swipe between enabled reference modules
    this.swipeViewport.addEventListener('touchstart', (e) => this.handleSwipeStart(e), { passive: true });
    this.swipeViewport.addEventListener('touchmove', (e) => this.handleSwipeMove(e), { passive: true });
    this.swipeViewport.addEventListener('touchend', () => this.handleSwipeEnd());

    // Pull down handle to close (when not fullscreen)
    this.grabArea.addEventListener('touchstart', (e) => {
      if (this.isFullscreen || e.target.closest('button')) return;
      this.pulling = true;
      this.pullStartY = e.touches[0].clientY;
      this.pullDeltaY = 0;
      this.sheet.style.transition = 'none';
    }, { passive: true });

    this.grabArea.addEventListener('touchmove', (e) => {
      if (!this.pulling) return;
      const dy = e.touches[0].clientY - this.pullStartY;
      if (dy > 0) {
        this.pullDeltaY = dy;
        this.sheet.style.transform = `translateY(${dy}px)`;
      }
    }, { passive: true });

    this.grabArea.addEventListener('touchend', () => {
      if (!this.pulling) return;
      this.pulling = false;
      this.sheet.style.transition = '';
      if (this.pullDeltaY > 110) {
        this.sheet.style.transform = '';
        this.close();
      } else {
        this.sheet.style.transform = '';
      }
      this.pullDeltaY = 0;
    });
  }

  handleSwipeStart(e) {
    if (e.touches.length !== 1) return;
    this.dragActive = true;
    this.dragLocked = null;
    this.dragStartX = e.touches[0].clientX;
    this.dragStartY = e.touches[0].clientY;
    this.dragDeltaX = 0;
    this.swipeTrack.classList.add('dragging');
  }

  handleSwipeMove(e) {
    if (!this.dragActive || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - this.dragStartX;
    const dy = e.touches[0].clientY - this.dragStartY;

    if (!this.dragLocked && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      this.dragLocked = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }
    if (this.dragLocked === 'h') {
      const tabs = getVisibleTabs();
      const rtl = isRtl();
      const atStart = this.activeTabIndex === 0;
      const atEnd = this.activeTabIndex === tabs.length - 1;
      // Subtle edge resistance matching reading direction
      let effectiveDx = dx;
      const pullingPastStart = rtl ? dx < 0 : dx > 0;
      const pullingPastEnd = rtl ? dx > 0 : dx < 0;
      if ((atStart && pullingPastStart) || (atEnd && pullingPastEnd)) {
        effectiveDx = dx * 0.25;
      }
      this.dragDeltaX = dx;
      const sign = rtl ? 1 : -1;
      const basePct = sign * this.activeTabIndex * 100;
      this.swipeTrack.style.transform = `translateX(calc(${basePct}% + ${effectiveDx}px))`;
    }
  }

  handleSwipeEnd() {
    if (!this.dragActive) return;
    this.dragActive = false;
    this.swipeTrack.classList.remove('dragging');
    const tabs = getVisibleTabs();
    const rtl = isRtl();

    if (this.dragLocked === 'h' && Math.abs(this.dragDeltaX) > 58) {
      const goNext = rtl ? this.dragDeltaX > 0 : this.dragDeltaX < 0;
      const goPrev = rtl ? this.dragDeltaX < 0 : this.dragDeltaX > 0;
      if (goNext && this.activeTabIndex < tabs.length - 1) {
        this.setActiveTab(this.activeTabIndex + 1);
      } else if (goPrev && this.activeTabIndex > 0) {
        this.setActiveTab(this.activeTabIndex - 1);
      } else {
        this.applyTrackTransform();
      }
    } else {
      this.applyTrackTransform();
    }
    this.dragDeltaX = 0;
    this.dragLocked = null;
  }

  open({ surah, ayah, page }) {
    this.surah = Number(surah);
    this.ayah = Number(ayah);
    this.page = Number(page);
    this.isOpen = true;
    this.isFullscreen = false;
    this.sheet.classList.remove('fullscreen');

    // ALWAYS opens to tab #1 from Settings -> Tab Order!
    this.activeTabIndex = 0;
    this.buildTabStructure();

    this.backdrop.classList.remove('hidden');
    this.sheet.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.backdrop.classList.add('open');
      this.sheet.classList.add('open');
    });

    this.loadVerseContent();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const lastStudied = { surah: this.surah, ayah: this.ayah, page: this.page };
    this.backdrop.classList.remove('open');
    this.sheet.classList.remove('open');
    setTimeout(() => {
      if (!this.isOpen) {
        this.backdrop.classList.add('hidden');
        this.sheet.classList.add('hidden');
        this.sheet.classList.remove('fullscreen');
        this.isFullscreen = false;
      }
    }, 280);
    this.onClose(lastStudied);
  }

  toggleFullscreen() {
    this.isFullscreen = !this.isFullscreen;
    this.sheet.classList.toggle('fullscreen', this.isFullscreen);
    this.btnExpand.title = this.isFullscreen ? t('titleCollapseSheet') : t('titleExpandSheet');
  }

  buildTabStructure() {
    const tabs = getVisibleTabs().map(formatTab);
    this.tabsEl.innerHTML = tabs
      .map(
        (tItem, idx) =>
          `<button class="sheet-tab${idx === this.activeTabIndex ? ' active' : ''}" role="tab" type="button" data-tab-idx="${idx}" data-tab-id="${tItem.id}" aria-selected="${idx === this.activeTabIndex}">${escapeHtml(tItem.label)}</button>`
      )
      .join('');

    this.tabsEl.querySelectorAll('.sheet-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setActiveTab(Number(btn.dataset.tabIdx));
      });
    });

    if (this.detachTabStripDrag) this.detachTabStripDrag();
    this.detachTabStripDrag = attachHorizontalDragReorder(this.tabsEl, {
      onReorder: (newIds) => {
        const activeId = getVisibleTabs()[this.activeTabIndex]?.id;
        setVisibleTabOrder(newIds);
        this.buildTabStructure();
        const newIdx = Math.max(0, newIds.indexOf(activeId));
        this.activeTabIndex = newIdx;
        this.syncActiveTabUI();
        this.loadVerseContent();
        this.onToast(t('toastTabReordered'));
      },
    });

    this.swipeTrack.innerHTML = tabs
      .map(
        (tItem) =>
          `<section class="sheet-panel" data-panel-id="${tItem.id}" aria-label="${escapeHtml(tItem.label)}"><div class="sheet-panel-inner"></div></section>`
      )
      .join('');

    this.applyTrackTransform();
    this.syncTafsirJumpBar();
  }

  refreshTabsIfOrderChanged() {
    if (!this.isOpen) return;
    const tabs = getVisibleTabs();
    const activeId = this.tabsEl.querySelector('.sheet-tab.active')?.dataset.tabId;
    this.buildTabStructure();
    const newIdx = Math.max(0, tabs.findIndex((tItem) => tItem.id === activeId));
    this.activeTabIndex = newIdx;
    this.syncActiveTabUI();
    this.loadVerseContent();
  }

  refreshLanguage() {
    if (!this.isOpen) return;
    this.btnExpand.title = this.isFullscreen ? t('titleCollapseSheet') : t('titleExpandSheet');
    this.refreshTabsIfOrderChanged();
  }

  setActiveTab(idx) {
    const tabs = getVisibleTabs();
    this.activeTabIndex = Math.max(0, Math.min(tabs.length - 1, idx));
    this.syncActiveTabUI();
  }

  syncActiveTabUI() {
    const tabs = getVisibleTabs().map(formatTab);
    const activeTab = tabs[this.activeTabIndex];
    this.tabsEl.querySelectorAll('.sheet-tab').forEach((btn, i) => {
      const isAct = i === this.activeTabIndex;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
      if (isAct) {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
    this.footerTab.textContent = activeTab?.label || '';
    this.applyTrackTransform();
    this.syncTafsirJumpBar();
  }

  applyTrackTransform() {
    const sign = isRtl() ? 1 : -1;
    this.swipeTrack.style.transform = `translateX(${sign * this.activeTabIndex * 100}%)`;
  }

  syncTafsirJumpBar() {
    const tabs = getVisibleTabs();
    const activeTab = tabs[this.activeTabIndex];
    const show = activeTab?.id === 'tafsir' && getState().showTafsirPills;
    const books = getEnabledTafsirBooks();

    if (!show || books.length < 2) {
      this.jumpBar.classList.add('hidden');
      return;
    }
    this.jumpBar.classList.remove('hidden');
    this.jumpBar.innerHTML = books
      .map(
        (b) =>
          `<button class="tafsir-jump-pill" type="button" data-jump-book="${b.id}"><bdi>${escapeHtml(b.shortName)}</bdi> <span style="opacity:.65;font-weight:500;">${b.lang.toUpperCase()}</span></button>`
      )
      .join('');

    this.jumpBar.querySelectorAll('.tafsir-jump-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const bookId = pill.dataset.jumpBook;
        const panel = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="tafsir"]');
        const target = panel?.querySelector(`[data-tafsir-card="${bookId}"]`);
        if (target && panel) {
          const top = target.offsetTop - 10;
          panel.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        }
      });
    });
  }

  syncBookmarkButton() {
    const bm = getState().bookmark;
    const isCurrent = bm.surah === this.surah && bm.ayah === this.ayah;
    this.btnBookmark.classList.toggle('is-current-bm', isCurrent);
    const label = this.btnBookmark.querySelector('.sheet-bm-text');
    if (label) {
      label.textContent = isCurrent ? t('bookmarked') : t('bookmark');
    }
    this.btnBookmark.title = isCurrent
      ? t('titleSheetBookmarkCurrent')
      : t('titleSheetBookmarkMove');
  }

  stepVerse(delta) {
    // Steps strictly across Surah boundaries while staying LOCKED on the active tab!
    let s = this.surah;
    let a = this.ayah + delta;
    const meta = getSurahMeta(s);

    if (a < 1) {
      if (s <= 1) return;
      s -= 1;
      a = getSurahMeta(s).v;
    } else if (a > meta.v) {
      if (s >= 114) return;
      s += 1;
      a = 1;
    }

    this.surah = s;
    this.ayah = a;
    this.loadVerseContent();
  }

  loadingMarkup(label) {
    return `<div class="loading-state"><div class="loading-dots"><span></span><span></span><span></span></div><div>${escapeHtml(label)}</div></div>`;
  }

  async loadVerseContent() {
    const token = ++this.renderToken;
    const s = this.surah;
    const a = this.ayah;
    const meta = getSurahMeta(s);

    // Update header & footer immediately
    this.refEl.textContent = `${formatSurahName(meta)} ${s}:${a}`;
    this.footerRef.textContent = `${s}:${a}`;
    this.metaEl.textContent = t('pageLabel', { page: this.page });
    this.btnPrev.disabled = s === 1 && a === 1;
    this.btnNext.disabled = s === 114 && a === meta.v;
    this.syncBookmarkButton();
    const activeTab = formatTab(getVisibleTabs()[this.activeTabIndex]);
    this.footerTab.textContent = activeTab?.label || '';

    // Show cached Arabic text right away if available
    const cached = getCachedVerse(s, a);
    if (cached) {
      this.page = cached.page;
      this.metaEl.textContent = `${t('pageLabel', { page: cached.page })} · ${t('juzLabel', { juz: cached.juz })}`;
      const clean = normalizeForKfgqpc(stripLeadingBismillah(cached.text, s, a));
      this.arabicEl.innerHTML = `${escapeHtml(clean)} ${renderAyahOrb(a)}`;
    } else {
      this.arabicEl.textContent = '…';
      fetchVerse(s, a)
        .then((v) => {
          if (token !== this.renderToken) return;
          this.page = v.page;
          this.metaEl.textContent = `${t('pageLabel', { page: v.page })} · ${t('juzLabel', { juz: v.juz })}`;
          const clean = normalizeForKfgqpc(stripLeadingBismillah(v.text, s, a));
          this.arabicEl.innerHTML = `${escapeHtml(clean)} ${renderAyahOrb(a)}`;
          this.syncBookmarkButton();
        })
        .catch(() => {});
    }

    // Reset panel scroll positions smoothly for the newly selected verse
    this.swipeTrack.querySelectorAll('.sheet-panel').forEach((p) => (p.scrollTop = 0));

    // Hydrate all 5 modules in parallel so horizontal swiping feels instantaneous
    this.populateTranslation(s, a, token);
    this.populateWordByWord(s, a, token);
    this.populateArabicDictionary(s, a, token);
    this.populateAsbab(s, a, token);
    this.populateTafsirStack(s, a, token);
  }

  shortTranslationLabel(ed) {
    if (ed.id === 'en.sahih') return t('transSaheeh');
    if (ed.id === 'en.pickthall') return t('transPickthall');
    if (ed.id === 'en.yusufali') return t('transYusufAli');
    return ed.name;
  }

  async populateTranslation(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="translation"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup(t('loadingTranslations'));
    try {
      const items = await fetchTranslations(s, a);
      if (token !== this.renderToken) return;
      if (!items.length) {
        inner.innerHTML = `<div class="empty-state">${escapeHtml(t('noTranslation', { ref: `${s}:${a}` }))}</div>`;
        return;
      }

      const preferredId = getState().selectedTranslationId;
      let activeIdx = items.findIndex((ed) => ed.id === preferredId);
      if (activeIdx < 0) activeIdx = 0;

      const renderActive = () => {
        const active = items[activeIdx];
        inner.innerHTML = `
          <div class="trans-pills-row" role="tablist" aria-label="${escapeHtml(t('ariaSelectTranslation'))}">
            ${items
              .map(
                (ed, i) =>
                  `<button class="tafsir-jump-pill${i === activeIdx ? ' active' : ''}" type="button" role="tab" aria-selected="${i === activeIdx}" data-trans-idx="${i}">${escapeHtml(this.shortTranslationLabel(ed))}</button>`
              )
              .join('')}
          </div>
          <article class="study-card">
            <div class="study-card-head" dir="ltr">
              <div>
                <div class="study-card-title">${escapeHtml(active.name)}</div>
                <div class="study-card-sub">${escapeHtml(active.translator)}</div>
              </div>
              <span class="lang-badge">EN</span>
            </div>
            <div class="study-prose" dir="ltr" lang="en">${formatStudyTextToHtml(active.text)}</div>
          </article>
        `;
        inner.querySelectorAll('[data-trans-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeIdx = Number(btn.dataset.transIdx);
            setSelectedTranslation(items[activeIdx].id);
            renderActive();
          });
        });
      };

      renderActive();
    } catch {
      if (token !== this.renderToken) return;
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('errorTranslations'))}</div>`;
    }
  }

  async populateWordByWord(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="wbw"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup(t('loadingWbw'));
    try {
      const words = await fetchWordByWord(s, a);
      if (token !== this.renderToken) return;
      if (!words.length) {
        inner.innerHTML = `<div class="empty-state">${escapeHtml(t('noWbw', { ref: `${s}:${a}` }))}</div>`;
        return;
      }
      inner.innerHTML = `
        <div class="wbw-grid">
          ${words
            .map(
              (w) => `
              <div class="wbw-chip">
                <div class="wbw-ar" lang="ar">${escapeHtml(normalizeForKfgqpc(w.arabic))}</div>
                ${w.transliteration ? `<div class="wbw-tr">${escapeHtml(w.transliteration)}</div>` : ''}
                <div class="wbw-en">${escapeHtml(w.translation || '—')}</div>
              </div>
            `
            )
            .join('')}
        </div>
      `;
    } catch {
      if (token !== this.renderToken) return;
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('errorWbw'))}</div>`;
    }
  }

  async populateArabicDictionary(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="arabic_dict"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup(t('loadingArDict'));
    try {
      const entries = await fetchArabicDictionary(s, a);
      if (token !== this.renderToken) return;
      if (!entries.length) {
        inner.innerHTML = `
          <div class="study-card">
            <div class="study-card-head">
              <div>
                <div class="study-card-title" dir="rtl">السراج في بيان غريب القرآن</div>
                <div class="study-card-sub">${escapeHtml(t('arDictSubShort'))}</div>
              </div>
              <span class="lang-badge ar">AR</span>
            </div>
            <div class="empty-state" style="padding:18px 8px;">${escapeHtml(t('arDictEmptyNote', { ref: `${s}:${a}` }))}</div>
          </div>
        `;
        return;
      }
      inner.innerHTML = `
        <article class="study-card">
          <div class="study-card-head">
            <div>
              <div class="study-card-title" dir="rtl">معاني الكلمات — السراج في بيان غريب القرآن</div>
              <div class="study-card-sub">${escapeHtml(t('arDictSub'))}</div>
            </div>
            <span class="lang-badge ar">AR</span>
          </div>
          <div class="ar-dict-list">
            ${entries
              .map(
                (entry) => `
                <div class="ar-dict-row">
                  ${entry.word ? `<div class="ar-dict-word" lang="ar">${escapeHtml(normalizeForKfgqpc(entry.word))}</div>` : ''}
                  <div class="ar-dict-meaning" lang="ar">${escapeHtml(entry.meaning)}</div>
                </div>
              `
              )
              .join('')}
          </div>
        </article>
      `;
    } catch {
      if (token !== this.renderToken) return;
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('errorArDict'))}</div>`;
    }
  }

  async populateAsbab(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="asbab"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup(t('loadingAsbab'));
    try {
      const text = await fetchAsbabAlNuzul(s, a);
      if (token !== this.renderToken) return;
      if (!text) {
        inner.innerHTML = `
          <div class="study-card">
            <div class="study-card-head">
              <div>
                <div class="study-card-title">${escapeHtml(t('asbabShortTitle'))}</div>
                <div class="study-card-sub">${escapeHtml(t('asbabAuthorShort'))}</div>
              </div>
              <span class="lang-badge">EN</span>
            </div>
            <div class="empty-state" style="padding:18px 8px;">${escapeHtml(t('asbabEmpty', { ref: `${s}:${a}` }))}</div>
          </div>
        `;
        return;
      }
      inner.innerHTML = `
        <article class="study-card">
          <div class="study-card-head">
            <div>
              <div class="study-card-title">${escapeHtml(t('asbabTitle'))}</div>
              <div class="study-card-sub">${escapeHtml(t('asbabAuthor'))}</div>
            </div>
            <span class="lang-badge">EN</span>
          </div>
          <div class="study-prose" dir="ltr" lang="en">${formatStudyTextToHtml(text)}</div>
        </article>
      `;
    } catch {
      if (token !== this.renderToken) return;
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('errorAsbab'))}</div>`;
    }
  }

  /**
   * Continuous-Scroll Tafsir Stack (Tarteel Style):
   * Stacks all enabled Arabic & English Tafsir books in user-configured order.
   */
  async populateTafsirStack(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="tafsir"] .sheet-panel-inner');
    if (!inner) return;
    const books = getEnabledTafsirBooks();
    if (!books.length) {
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('noTafsirEnabled'))}</div>`;
      return;
    }

    // Create skeleton cards in exact configured order immediately so layout stays rock-steady
    inner.innerHTML = books
      .map(
        (b) => `
        <article class="study-card" data-tafsir-card="${b.id}">
          <div class="study-card-head" dir="${b.dir}">
            <div>
              <div class="study-card-title">${escapeHtml(b.name)}</div>
              <div class="study-card-sub">${escapeHtml(b.author)}</div>
            </div>
            <span class="lang-badge ${b.lang === 'ar' ? 'ar' : ''}">${b.lang.toUpperCase()}</span>
          </div>
          <div class="tafsir-card-body">${this.loadingMarkup(t('loadingCommentary'))}</div>
        </article>
      `
      )
      .join('');

    // Fetch each commentary in parallel and slot straight into its ordered card
    await Promise.all(
      books.map(async (book) => {
        const card = inner.querySelector(`[data-tafsir-card="${book.id}"] .tafsir-card-body`);
        if (!card) return;
        try {
          const text = await fetchTafsirVerse(book.id, s, a);
          if (token !== this.renderToken) return;
          if (!text) {
            card.innerHTML = `<div class="empty-state" style="padding:12px 6px;">${escapeHtml(t('noTafsirEntry', { ref: `${s}:${a}` }))}</div>`;
          } else {
            card.innerHTML = `<div class="study-prose ${book.lang === 'ar' ? 'arabic' : ''}" dir="${book.dir}" lang="${book.lang}">${formatStudyTextToHtml(text)}</div>`;
          }
        } catch {
          if (token !== this.renderToken) return;
          card.innerHTML = `<div class="empty-state" style="padding:12px 6px;">${escapeHtml(t('errorTafsirBook', { name: book.shortName }))}</div>`;
        }
      })
    );
  }
}
