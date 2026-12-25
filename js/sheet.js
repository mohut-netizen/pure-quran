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
  getOrderedTabs,
  getState,
  setBookmark,
  setSelectedTranslation,
} from './store.js';

export class VerseSheet {
  constructor({ onClose, onBookmarkChange, onToast }) {
    this.onClose = onClose;
    this.onBookmarkChange = onBookmarkChange;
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
    this.btnPrev = document.getElementById('btn-verse-prev');
    this.btnNext = document.getElementById('btn-verse-next');
    this.footerRef = document.getElementById('sheet-footer-ref');
    this.footerTab = document.getElementById('sheet-footer-tab');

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

    this.btnBookmark.addEventListener('click', () => {
      setBookmark({ surah: this.surah, ayah: this.ayah, page: this.page });
      this.syncBookmarkButton();
      this.onBookmarkChange({ surah: this.surah, ayah: this.ayah, page: this.page });
      const meta = getSurahMeta(this.surah);
      this.onToast(`Bookmark moved to ${meta.en} ${this.surah}:${this.ayah}`);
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
      const tabs = getOrderedTabs();
      // Subtle edge resistance
      let effectiveDx = dx;
      if ((this.activeTabIndex === 0 && dx > 0) || (this.activeTabIndex === tabs.length - 1 && dx < 0)) {
        effectiveDx = dx * 0.25;
      }
      this.dragDeltaX = dx;
      const basePct = -this.activeTabIndex * 100;
      this.swipeTrack.style.transform = `translateX(calc(${basePct}% + ${effectiveDx}px))`;
    }
  }

  handleSwipeEnd() {
    if (!this.dragActive) return;
    this.dragActive = false;
    this.swipeTrack.classList.remove('dragging');
    const tabs = getOrderedTabs();

    if (this.dragLocked === 'h' && Math.abs(this.dragDeltaX) > 58) {
      if (this.dragDeltaX < 0 && this.activeTabIndex < tabs.length - 1) {
        this.setActiveTab(this.activeTabIndex + 1);
      } else if (this.dragDeltaX > 0 && this.activeTabIndex > 0) {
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
    this.btnExpand.title = this.isFullscreen ? 'Collapse to sheet' : 'Expand to full-screen Study Mode';
  }

  buildTabStructure() {
    const tabs = getOrderedTabs();
    this.tabsEl.innerHTML = tabs
      .map(
        (t, idx) =>
          `<button class="sheet-tab${idx === this.activeTabIndex ? ' active' : ''}" role="tab" type="button" data-tab-idx="${idx}" data-tab-id="${t.id}" aria-selected="${idx === this.activeTabIndex}">${escapeHtml(t.label)}</button>`
      )
      .join('');

    this.tabsEl.querySelectorAll('.sheet-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setActiveTab(Number(btn.dataset.tabIdx));
      });
    });

    this.swipeTrack.innerHTML = tabs
      .map(
        (t) =>
          `<section class="sheet-panel" data-panel-id="${t.id}" aria-label="${escapeHtml(t.label)}"><div class="sheet-panel-inner"></div></section>`
      )
      .join('');

    this.applyTrackTransform();
    this.syncTafsirJumpBar();
  }

  refreshTabsIfOrderChanged() {
    if (!this.isOpen) return;
    const tabs = getOrderedTabs();
    const activeId = this.tabsEl.querySelector('.sheet-tab.active')?.dataset.tabId;
    this.buildTabStructure();
    const newIdx = Math.max(0, tabs.findIndex((t) => t.id === activeId));
    this.activeTabIndex = newIdx;
    this.syncActiveTabUI();
    this.loadVerseContent();
  }

  setActiveTab(idx) {
    const tabs = getOrderedTabs();
    this.activeTabIndex = Math.max(0, Math.min(tabs.length - 1, idx));
    this.syncActiveTabUI();
  }

  syncActiveTabUI() {
    const tabs = getOrderedTabs();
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
    this.swipeTrack.style.transform = `translateX(-${this.activeTabIndex * 100}%)`;
  }

  syncTafsirJumpBar() {
    const tabs = getOrderedTabs();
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
      label.textContent = isCurrent ? 'Bookmarked' : 'Bookmark';
    }
    this.btnBookmark.title = isCurrent
      ? 'This is your current reading bookmark'
      : 'Move Reading Bookmark Here';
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
    this.refEl.textContent = `${meta.en} ${s}:${a}`;
    this.footerRef.textContent = `${s}:${a}`;
    this.metaEl.textContent = `Page ${this.page}`;
    this.btnPrev.disabled = s === 1 && a === 1;
    this.btnNext.disabled = s === 114 && a === meta.v;
    this.syncBookmarkButton();
    this.footerTab.textContent = getOrderedTabs()[this.activeTabIndex]?.label || '';

    // Show cached Arabic text right away if available
    const cached = getCachedVerse(s, a);
    if (cached) {
      this.page = cached.page;
      this.metaEl.textContent = `Page ${cached.page} · Juz ${cached.juz}`;
      const clean = normalizeForKfgqpc(stripLeadingBismillah(cached.text, s, a));
      this.arabicEl.innerHTML = `${escapeHtml(clean)} ${renderAyahOrb(a)}`;
    } else {
      this.arabicEl.textContent = '…';
      fetchVerse(s, a)
        .then((v) => {
          if (token !== this.renderToken) return;
          this.page = v.page;
          this.metaEl.textContent = `Page ${v.page} · Juz ${v.juz}`;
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
    if (ed.id === 'en.sahih') return 'Saheeh Int.';
    if (ed.id === 'en.pickthall') return 'Pickthall';
    if (ed.id === 'en.yusufali') return 'Yusuf Ali';
    return ed.name;
  }

  async populateTranslation(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="translation"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup('Loading translations…');
    try {
      const items = await fetchTranslations(s, a);
      if (token !== this.renderToken) return;
      if (!items.length) {
        inner.innerHTML = `<div class="empty-state">No translation available for ${s}:${a}.</div>`;
        return;
      }

      const preferredId = getState().selectedTranslationId;
      let activeIdx = items.findIndex((ed) => ed.id === preferredId);
      if (activeIdx < 0) activeIdx = 0;

      const renderActive = () => {
        const active = items[activeIdx];
        inner.innerHTML = `
          <div class="trans-pills-row" role="tablist" aria-label="Select translation">
            ${items
              .map(
                (ed, i) =>
                  `<button class="tafsir-jump-pill${i === activeIdx ? ' active' : ''}" type="button" role="tab" aria-selected="${i === activeIdx}" data-trans-idx="${i}">${escapeHtml(this.shortTranslationLabel(ed))}</button>`
              )
              .join('')}
          </div>
          <article class="study-card">
            <div class="study-card-head">
              <div>
                <div class="study-card-title">${escapeHtml(active.name)}</div>
                <div class="study-card-sub">${escapeHtml(active.translator)}</div>
              </div>
              <span class="lang-badge">EN</span>
            </div>
            <div class="study-prose">${formatStudyTextToHtml(active.text)}</div>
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
      inner.innerHTML = `<div class="empty-state">Unable to load translations right now. Please check your connection.</div>`;
    }
  }

  async populateWordByWord(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="wbw"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup('Loading word-by-word dictionary…');
    try {
      const words = await fetchWordByWord(s, a);
      if (token !== this.renderToken) return;
      if (!words.length) {
        inner.innerHTML = `<div class="empty-state">Word breakdown not available for ${s}:${a}.</div>`;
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
      inner.innerHTML = `<div class="empty-state">Word-by-word dictionary could not be reached. Please check your connection.</div>`;
    }
  }

  async populateArabicDictionary(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="arabic_dict"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup('Loading Arabic word meanings…');
    try {
      const entries = await fetchArabicDictionary(s, a);
      if (token !== this.renderToken) return;
      if (!entries.length) {
        inner.innerHTML = `
          <div class="study-card">
            <div class="study-card-head">
              <div>
                <div class="study-card-title" dir="rtl">السراج في بيان غريب القرآن</div>
                <div class="study-card-sub">Al-Siraj · QuranEnc</div>
              </div>
              <span class="lang-badge ar">AR</span>
            </div>
            <div class="empty-state" style="padding:18px 8px;">All words in verse ${s}:${a} are clear in meaning with no separate vocabulary note in Al-Siraj.</div>
          </div>
        `;
        return;
      }
      inner.innerHTML = `
        <article class="study-card">
          <div class="study-card-head">
            <div>
              <div class="study-card-title" dir="rtl">معاني الكلمات — السراج في بيان غريب القرآن</div>
              <div class="study-card-sub">Al-Siraj Word Meanings · QuranEnc</div>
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
      inner.innerHTML = `<div class="empty-state">Unable to load Arabic Dictionary from QuranEnc right now.</div>`;
    }
  }

  async populateAsbab(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="asbab"] .sheet-panel-inner');
    if (!inner) return;
    inner.innerHTML = this.loadingMarkup('Checking Causes of Revelation…');
    try {
      const text = await fetchAsbabAlNuzul(s, a);
      if (token !== this.renderToken) return;
      if (!text) {
        inner.innerHTML = `
          <div class="study-card">
            <div class="study-card-head">
              <div>
                <div class="study-card-title">Asbab al-Nuzul</div>
                <div class="study-card-sub">Imam Al-Wahidi</div>
              </div>
              <span class="lang-badge">EN</span>
            </div>
            <div class="empty-state" style="padding:18px 8px;">No specific occasion of revelation is recorded for verse ${s}:${a} in Al-Wahidi's collection.</div>
          </div>
        `;
        return;
      }
      inner.innerHTML = `
        <article class="study-card">
          <div class="study-card-head">
            <div>
              <div class="study-card-title">Asbab al-Nuzul (Occasion of Revelation)</div>
              <div class="study-card-sub">Imam Ali ibn Ahmad al-Wahidi</div>
            </div>
            <span class="lang-badge">EN</span>
          </div>
          <div class="study-prose">${formatStudyTextToHtml(text)}</div>
        </article>
      `;
    } catch {
      if (token !== this.renderToken) return;
      inner.innerHTML = `<div class="empty-state">Could not load Asbab al-Nuzul right now. Please check your connection.</div>`;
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
      inner.innerHTML = `<div class="empty-state">No Tafsir books are enabled yet. Open Settings → Tafsir Stack Manager to pick your commentaries.</div>`;
      return;
    }

    // Create skeleton cards in exact configured order immediately so layout stays rock-steady
    inner.innerHTML = books
      .map(
        (b) => `
        <article class="study-card" data-tafsir-card="${b.id}">
          <div class="study-card-head">
            <div>
              <div class="study-card-title" dir="${b.dir}">${escapeHtml(b.name)}</div>
              <div class="study-card-sub" dir="${b.dir}">${escapeHtml(b.author)}</div>
            </div>
            <span class="lang-badge ${b.lang === 'ar' ? 'ar' : ''}">${b.lang.toUpperCase()}</span>
          </div>
          <div class="tafsir-card-body">${this.loadingMarkup('Loading commentary…')}</div>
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
            card.innerHTML = `<div class="empty-state" style="padding:12px 6px;">No separate commentary entry for ${s}:${a} in this edition (it may be grouped with a neighboring verse).</div>`;
          } else {
            card.innerHTML = `<div class="study-prose ${book.lang === 'ar' ? 'arabic' : ''}" dir="${book.dir}" lang="${book.lang}">${formatStudyTextToHtml(text)}</div>`;
          }
        } catch {
          if (token !== this.renderToken) return;
          card.innerHTML = `<div class="empty-state" style="padding:12px 6px;">Unable to load ${escapeHtml(book.shortName)} right now.</div>`;
        }
      })
    );
  }
}
