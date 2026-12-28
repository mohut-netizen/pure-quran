import { getSurahMeta, renderAyahOrb } from './meta.js';
import {
  copyTextToClipboard,
  escapeHtml,
  fetchArabicDictionary,
  fetchAsbabAlNuzul,
  fetchTafsirVerse,
  fetchTranslations,
  fetchVerse,
  fetchVerseTajweed,
  fetchWordByWord,
  formatCopyArabicVerse,
  formatStudyTextToHtml,
  getCachedVerse,
  getCachedVerseTajweed,
  normalizeForKfgqpc,
  renderTajweedHtml,
  stripLeadingBismillah,
} from './api.js';
import {
  getEnabledTafsirBooks,
  getEnabledTranslations,
  getSavedVerse,
  getState,
  getVisibleTabs,
  markWordHintSeen,
  saveVerse,
  setBookmark,
  setVisibleTabOrder,
  unsaveVerse,
} from './store.js';
import { formatSurahName, formatTab, isRtl, t } from './i18n.js';
import { attachHorizontalDragReorder } from './drag.js';

export class VerseSheet {
  constructor({ onClose, onBookmarkChange, onSavedChange, onEditNote, onConfirmUnsave, onEditTabs, onOpenShare, onPlayFrom, onPlaySingle, onPlayRange, onPlayWord, onOpenAudioSettings, onToast }) {
    this.onClose = onClose;
    this.onBookmarkChange = onBookmarkChange;
    this.onSavedChange = onSavedChange;
    this.onEditNote = onEditNote;
    this.onConfirmUnsave = onConfirmUnsave;
    this.onEditTabs = onEditTabs;
    this.onOpenShare = onOpenShare;
    this.onPlayFrom = onPlayFrom;
    this.onPlaySingle = onPlaySingle;
    this.onPlayRange = onPlayRange;
    this.onPlayWord = onPlayWord;
    this.onOpenAudioSettings = onOpenAudioSettings;
    this.onToast = onToast;

    this.backdrop = document.getElementById('sheet-backdrop');
    this.sheet = document.getElementById('verse-sheet');
    this.grabArea = document.getElementById('sheet-grab-area');
    this.refEl = document.getElementById('sheet-verse-ref');
    this.metaEl = document.getElementById('sheet-verse-meta');
    this.stickyVerseEl = document.getElementById('sheet-sticky-verse');
    this.arabicEl = document.getElementById('sheet-arabic-text');
    this.tabsEl = document.getElementById('sheet-tabs');
    this.swipeViewport = document.getElementById('sheet-swipe-viewport');
    this.swipeTrack = document.getElementById('sheet-swipe-track');
    this.wordHint = document.getElementById('word-hint');
    document.getElementById('btn-dismiss-word-hint').addEventListener('click', () => this.hideWordHint());
    this.wordAudio = new Audio();
    this.wordAudio.addEventListener('ended', () => this.stopWord());
    this.swipeTrack.addEventListener('click', (e) => {
      const chip = e.target.closest('.wbw-chip');
      if (chip) this.playWord(chip);
    });

    this.btnPlay = document.getElementById('btn-sheet-play');
    this.btnCopy = document.getElementById('btn-more-copy');
    this.btnBookmark = document.getElementById('btn-sheet-bookmark');
    this.btnSave = document.getElementById('btn-sheet-save');
    this.noteEl = document.getElementById('sheet-note');
    this.noteTextEl = document.getElementById('sheet-note-text');
    this.btnMore = document.getElementById('btn-sheet-more');
    this.moreMenu = document.getElementById('sheet-more-menu');
    this.btnMorePlaySingle = document.getElementById('btn-more-play-single');
    this.btnMoreAudioSettings = document.getElementById('btn-more-audio-settings');
    this.btnShare = document.getElementById('btn-sheet-share');
    this.btnMoreEditTabs = document.getElementById('btn-more-edit-tabs');
    this.btnExpand = document.getElementById('btn-more-fullscreen');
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

    // Sheet detent drag state (grab bar + verse banner)
    this.pullStartY = 0;
    this.pullDeltaY = 0;
    this.pulling = false;

    // The sheet rests in one of two sizes: Standard (76dvh) or full screen.
    // Full screen opened by scrolling closes again at the top; opened by hand, it stays.
    this.isAutoFullscreen = false;
    this.autoFullscreenPaused = false;
    this.lastPanelScrollTop = new WeakMap();
    this.scrollLockUntil = 0;

    this.bindEvents();
  }

  bindEvents() {
    this.backdrop.addEventListener('click', () => this.close());
    this.btnClose.addEventListener('click', () => this.close());
    this.btnExpand.addEventListener('click', () => {
      this.closeMoreMenu();
      this.setFullscreen(!this.isFullscreen);
    });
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

    this.btnSave.addEventListener('click', () => this.toggleSaved());
    this.noteEl.addEventListener('click', () => {
      this.onEditNote({ surah: this.surah, ayah: this.ayah, text: this.getSavedText() });
    });

    // 1-tap Play from this verse (continuous)
    this.btnPlay?.addEventListener('click', () => {
      this.closeMoreMenu();
      if (this.onPlayFrom) {
        this.onPlayFrom({ surah: this.surah, ayah: this.ayah });
      }
    });

    this.btnMorePlaySingle?.addEventListener('click', () => {
      this.closeMoreMenu();
      if (this.onPlaySingle) {
        this.onPlaySingle({ surah: this.surah, ayah: this.ayah });
      }
    });

    document.getElementById('btn-more-play-range').addEventListener('click', () => {
      this.closeMoreMenu();
      this.onPlayRange({ surah: this.surah, ayah: this.ayah });
    });

    this.btnMoreAudioSettings?.addEventListener('click', () => {
      this.closeMoreMenu();
      if (this.onOpenAudioSettings) {
        this.onOpenAudioSettings({ surah: this.surah, ayah: this.ayah });
      }
    });

    // Copy Verse (pure Arabic text only)
    this.btnCopy?.addEventListener('click', async () => {
      this.closeMoreMenu();
      try {
        const v = getCachedVerse(this.surah, this.ayah) || (await fetchVerse(this.surah, this.ayah));
        const pure = formatCopyArabicVerse(v.text, this.surah, this.ayah);
        await copyTextToClipboard(pure);
        this.onToast(t('toastVerseCopied'));
      } catch {
        this.onToast(t('toastCopyError'));
      }
    });

    // More (⋯) overflow menu
    this.btnMore?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.moreMenu) return;
      const open = this.moreMenu.classList.toggle('hidden');
      this.btnMore.setAttribute('aria-expanded', String(!open));
    });

    this.btnShare?.addEventListener('click', () => {
      this.closeMoreMenu();
      if (this.onOpenShare) {
        this.onOpenShare({ surah: this.surah, ayah: this.ayah, page: this.page });
      }
    });

    this.btnMoreEditTabs?.addEventListener('click', () => {
      this.closeMoreMenu();
      if (this.onEditTabs) this.onEditTabs();
    });

    document.addEventListener('click', (e) => {
      if (this.moreMenu && !this.moreMenu.classList.contains('hidden')) {
        if (!e.target.closest('.sheet-more-wrap')) {
          this.closeMoreMenu();
        }
      }
    });

    // Previous / Next Verse buttons — LOCKED to active tab!
    this.btnPrev.addEventListener('click', () => this.stepVerse(-1));
    this.btnNext.addEventListener('click', () => this.stepVerse(1));

    // The reader stays still while the sheet is open, including under a finger that opened
    // the sheet by holding a verse and then kept moving
    const holdReaderStill = (e) => {
      if (!this.isOpen || !e.cancelable) return;
      const scroller = e.target.closest?.('.sheet-panel, .sheet-sticky-verse, .sheet-tabs');
      if (
        scroller &&
        (scroller.scrollHeight > scroller.clientHeight + 1 || scroller.scrollWidth > scroller.clientWidth + 1)
      ) {
        return;
      }
      if (e.target.closest?.('#verse-sheet, #sheet-backdrop, #reader-root, .chrome')) e.preventDefault();
    };
    document.addEventListener('touchmove', holdReaderStill, { passive: false });
    document.addEventListener('wheel', holdReaderStill, { passive: false });

    // Horizontal swipe between enabled reference modules
    this.swipeViewport.addEventListener('touchstart', (e) => this.handleSwipeStart(e), { passive: true });
    this.swipeViewport.addEventListener('touchmove', (e) => this.handleSwipeMove(e), { passive: true });
    this.swipeViewport.addEventListener('touchend', () => this.handleSwipeEnd());

    // Drag the header up to snap to full screen, down to leave full screen or close.
    // Unified Pointer Events work on both mobile touch and desktop mouse/trackpad.
    let activePointerId = null;
    let activeDragTarget = null;
    let startHeight = 0;
    const startSheetDrag = (e, target) => {
      if (!e.isPrimary || e.target.closest('button, #sheet-more-menu')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.pulling = true;
      activePointerId = e.pointerId;
      activeDragTarget = target;
      this.pullStartY = e.clientY;
      this.pullDeltaY = 0;
      startHeight = this.sheet.getBoundingClientRect().height;
      this.sheet.classList.add('is-dragging-sheet');
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported for this event
      }
    };
    const moveSheetDrag = (e) => {
      if (!this.pulling || e.pointerId !== activePointerId) return;
      const dy = e.clientY - this.pullStartY;
      this.pullDeltaY = dy;
      const vh = window.innerHeight || 700;
      const restH = Math.round(vh * 0.76);
      const nextH = startHeight - dy;

      if (nextH >= restH) {
        const clampedH = Math.min(vh, nextH);
        const progress = vh > restH ? (clampedH - restH) / (vh - restH) : 1;
        this.sheet.style.height = `${clampedH.toFixed(1)}px`;
        this.sheet.style.transform = 'translateY(0)';
        // Makes room for the status bar gradually, so the header never slides under it
        this.sheet.style.setProperty('--sheet-progress', progress.toFixed(3));
        this.sheet.style.borderRadius = `${(24 * (1 - progress)).toFixed(1)}px ${(24 * (1 - progress)).toFixed(1)}px 0 0`;
      } else {
        const pullDown = restH - nextH;
        this.sheet.style.height = `${restH}px`;
        this.sheet.style.transform = `translateY(${pullDown.toFixed(1)}px)`;
        this.sheet.style.setProperty('--sheet-progress', '0');
        this.sheet.style.borderRadius = '24px 24px 0 0';
      }
    };
    const endSheetDrag = (e) => {
      if (!this.pulling || (e && e.pointerId !== activePointerId)) return;
      this.pulling = false;
      if (activeDragTarget && activePointerId !== null) {
        try {
          activeDragTarget.releasePointerCapture(activePointerId);
        } catch {
          // Ignore if already released
        }
      }
      activePointerId = null;
      activeDragTarget = null;
      this.clearDragStyles();

      // An interrupted drag returns to the size it started from
      const dy = e?.type === 'pointercancel' ? 0 : this.pullDeltaY;
      this.pullDeltaY = 0;

      if (!this.isFullscreen) {
        if (dy < -55) {
          this.setFullscreen(true);
        } else if (dy > 110) {
          this.close();
        }
      } else if (dy > 80) {
        this.setFullscreen(false);
      }
    };

    this.grabArea.addEventListener('pointerdown', (e) => startSheetDrag(e, this.grabArea));
    this.grabArea.addEventListener('pointermove', moveSheetDrag);
    this.grabArea.addEventListener('pointerup', endSheetDrag);
    this.grabArea.addEventListener('pointercancel', endSheetDrag);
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
    document.body.classList.add('sheet-open');
    this.clearDragStyles();
    this.applyFullscreen(false);
    this.autoFullscreenPaused = false;

    // ALWAYS opens to tab #1 from Settings -> Tab Order!
    this.activeTabIndex = 0;
    this.buildTabStructure();
    this.tabsEl.scrollLeft = 0;

    this.backdrop.classList.remove('hidden');
    this.sheet.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.backdrop.classList.add('open');
      this.sheet.classList.add('open');
      this.tabsEl.scrollLeft = 0;
    });

    this.loadVerseContent();
  }

  syncAudioState(snapshot) {
    if (!this.btnPlay) return;
    const isCurrentPlaying =
      snapshot?.active &&
      snapshot.isPlaying &&
      snapshot.surah === this.surah &&
      snapshot.ayah === this.ayah;
    this.btnPlay.classList.toggle('is-playing', Boolean(isCurrentPlaying));
  }

  syncFullscreenLabel() {
    document.getElementById('more-fullscreen-label').textContent = t(this.isFullscreen ? 'menuExitFullscreen' : 'menuFullscreen');
  }

  closeMoreMenu() {
    if (!this.moreMenu) return;
    this.moreMenu.classList.add('hidden');
    this.btnMore?.setAttribute('aria-expanded', 'false');
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    document.body.classList.remove('sheet-open');
    this.stopWord();
    this.hideWordHint();
    this.closeMoreMenu();
    this.clearDragStyles();
    const lastStudied = { surah: this.surah, ayah: this.ayah, page: this.page };
    this.backdrop.classList.remove('open');
    this.sheet.classList.remove('open');
    setTimeout(() => {
      if (!this.isOpen) {
        this.backdrop.classList.add('hidden');
        this.sheet.classList.add('hidden');
        this.applyFullscreen(false);
      }
    }, 280);
    this.onClose(lastStudied);
  }

  clearDragStyles() {
    this.sheet.classList.remove('is-dragging-sheet');
    this.sheet.style.height = '';
    this.sheet.style.transform = '';
    this.sheet.style.borderRadius = '';
    this.sheet.style.removeProperty('--sheet-progress');
  }

  applyFullscreen(full, auto = false) {
    this.isFullscreen = full;
    this.isAutoFullscreen = full && auto;
    this.scrollLockUntil = Date.now() + 320;
    this.sheet.classList.toggle('fullscreen', full);
    this.sheet.classList.toggle('is-auto', this.isAutoFullscreen);
    this.syncFullscreenLabel();
  }

  /** The reader's own choice, by dragging or with the button. */
  setFullscreen(full) {
    // After leaving full screen by hand, scrolling on does not reopen it straight away
    this.autoFullscreenPaused = !full;
    this.applyFullscreen(full);
  }

  /** Follows scrolling, and never overrides full screen the reader chose. */
  setAutoFullscreen(full) {
    if (this.isFullscreen === full) return;
    if (full ? this.autoFullscreenPaused : !this.isAutoFullscreen) return;
    this.applyFullscreen(full, true);
  }

  attachPanelScrollListener(panel) {
    this.lastPanelScrollTop.set(panel, panel.scrollTop || 0);
    panel.addEventListener(
      'scroll',
      () => {
        if (!this.isOpen) return;
        const activePanel = this.swipeTrack.querySelectorAll('.sheet-panel')[this.activeTabIndex];
        if (panel !== activePanel) return;

        const top = panel.scrollTop;
        const prev = this.lastPanelScrollTop.get(panel) || 0;
        this.lastPanelScrollTop.set(panel, top);

        if (Date.now() < this.scrollLockUntil) return;

        const delta = top - prev;
        const maxScroll = panel.scrollHeight - panel.clientHeight;
        // Back near top -> return to the standard height
        if (top <= 6) {
          this.autoFullscreenPaused = false;
          this.setAutoFullscreen(false);
          return;
        }

        // Go full screen when reading genuinely scrollable content
        if (delta > 6 && top > 20 && maxScroll > 40) {
          this.setAutoFullscreen(true);
        }
      },
      { passive: true }
    );
  }

  buildTabStructure() {
    const tabs = getVisibleTabs().map(formatTab);
    this.tabsEl.innerHTML = tabs
      .map(
        (tItem, idx) =>
          `<button class="sheet-tab${idx === this.activeTabIndex ? ' active' : ''}" role="tab" type="button" data-tab-idx="${idx}" data-tab-id="${tItem.id}" aria-selected="${idx === this.activeTabIndex}">${escapeHtml(tItem.label)}</button>`
      )
      .join('');
    if (this.btnEditTabs) {
      this.tabsEl.appendChild(this.btnEditTabs);
    }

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

    this.swipeTrack.querySelectorAll('.sheet-panel').forEach((panel) => {
      this.attachPanelScrollListener(panel);
    });

    this.applyTrackTransform();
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
    this.syncFullscreenLabel();
    this.syncSavedVerse();
    this.refreshTabsIfOrderChanged();
  }

  setActiveTab(idx) {
    const tabs = getVisibleTabs();
    this.activeTabIndex = Math.max(0, Math.min(tabs.length - 1, idx));
    this.syncActiveTabUI();
    const activePanel = this.swipeTrack.querySelectorAll('.sheet-panel')[this.activeTabIndex];
    const top = activePanel ? activePanel.scrollTop : 0;
    this.setAutoFullscreen(top > 20);
  }

  syncActiveTabUI() {
    const tabs = getVisibleTabs().map(formatTab);
    const activeTab = tabs[this.activeTabIndex];
    this.tabsEl.querySelectorAll('.sheet-tab').forEach((btn, i) => {
      const isAct = i === this.activeTabIndex;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
      if (isAct) {
        if (i === 0) {
          this.tabsEl.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }
    });
    this.footerTab.textContent = activeTab?.label || '';
    this.applyTrackTransform();
    this.syncWordHint();
  }

  applyTrackTransform() {
    const sign = isRtl() ? 1 : -1;
    this.swipeTrack.style.transform = `translateX(${sign * this.activeTabIndex * 100}%)`;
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

  /** Kept with a saved verse, so the list shows how it begins, also offline. */
  getSavedText() {
    const text = getCachedVerse(this.surah, this.ayah)?.text || '';
    return stripLeadingBismillah(text, this.surah, this.ayah);
  }

  toggleSaved() {
    const { surah, ayah } = this;
    const saved = getSavedVerse(surah, ayah);
    if (!saved) {
      const stored = saveVerse({ surah, ayah, text: this.getSavedText() });
      this.onToast(t(stored ? 'toastVerseSaved' : 'toastSaveFailed'));
      this.onSavedChange();
    } else if (saved.note) {
      this.onConfirmUnsave({ surah, ayah });
    } else {
      this.removeSaved({ surah, ayah });
    }
    this.syncSavedVerse();
  }

  removeSaved({ surah, ayah }) {
    this.onToast(t(unsaveVerse(surah, ayah) ? 'toastVerseUnsaved' : 'toastSaveFailed'));
    this.syncSavedVerse();
    this.onSavedChange();
  }

  /** The heart button, and the verse's note or a way to add one. */
  syncSavedVerse() {
    const saved = getSavedVerse(this.surah, this.ayah);
    const label = t(saved ? 'unsaveVerse' : 'saveVerse');
    this.btnSave.classList.toggle('is-saved', Boolean(saved));
    this.btnSave.setAttribute('aria-pressed', String(Boolean(saved)));
    this.btnSave.setAttribute('aria-label', label);
    this.btnSave.title = label;
    this.noteEl.classList.toggle('has-note', Boolean(saved?.note));
    this.noteEl.classList.toggle('is-question', Boolean(saved?.question));
    this.noteEl.setAttribute('aria-label', saved?.question ? `${t('question')}: ${saved.note}` : saved?.note || t('addNote'));
    this.noteTextEl.textContent = saved?.note || t('addNote');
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
    this.autoFullscreenPaused = false;
    this.setAutoFullscreen(false);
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
    this.syncSavedVerse();
    const activeTab = formatTab(getVisibleTabs()[this.activeTabIndex]);
    this.footerTab.textContent = activeTab?.label || '';

    // Show cached Arabic text right away if available (with Tajweed when enabled)
    const useTajweed = getState().tajweedEnabled;
    const renderVersePanelHtml = (plainText, rawTajweed) => {
      const displayTxt = normalizeForKfgqpc(stripLeadingBismillah(plainText, s, a));
      return `${renderTajweedHtml(displayTxt, useTajweed ? rawTajweed : null)} ${renderAyahOrb(a)}`;
    };

    const cached = getCachedVerse(s, a);
    const cachedTj = useTajweed ? getCachedVerseTajweed(s, a) : null;
    if (cached) {
      this.page = cached.page;
      this.metaEl.textContent = `${t('pageLabel', { page: cached.page })} · ${t('juzLabel', { juz: cached.juz })}`;
      this.arabicEl.innerHTML = renderVersePanelHtml(cached.text, cachedTj);
      if (useTajweed && !cachedTj) {
        fetchVerseTajweed(s, a)
          .then((raw) => {
            if (token !== this.renderToken || !raw) return;
            this.arabicEl.innerHTML = renderVersePanelHtml(cached.text, raw);
          })
          .catch(() => {});
      }
    } else {
      this.arabicEl.textContent = '…';
      Promise.all([
        fetchVerse(s, a),
        useTajweed ? fetchVerseTajweed(s, a).catch(() => null) : Promise.resolve(null),
      ])
        .then(([v, rawTj]) => {
          if (token !== this.renderToken) return;
          this.page = v.page;
          this.metaEl.textContent = `${t('pageLabel', { page: v.page })} · ${t('juzLabel', { juz: v.juz })}`;
          this.arabicEl.innerHTML = renderVersePanelHtml(v.text, rawTj);
          this.syncBookmarkButton();
        })
        .catch(() => {});
    }

    // Reset panel and Verse Panel scroll positions smoothly for the newly selected verse
    this.swipeTrack.querySelectorAll('.sheet-panel').forEach((p) => {
      p.scrollTop = 0;
      this.lastPanelScrollTop.set(p, 0);
    });
    if (this.stickyVerseEl) this.stickyVerseEl.scrollTop = 0;

    // Hydrate all 5 modules in parallel so horizontal swiping feels instantaneous
    this.populateTranslation(s, a, token);
    this.populateWordByWord(s, a, token);
    this.populateArabicDictionary(s, a, token);
    this.populateAsbab(s, a, token);
    this.populateTafsirStack(s, a, token);
  }

  async populateTranslation(s, a, token) {
    const inner = this.swipeTrack.querySelector('.sheet-panel[data-panel-id="translation"] .sheet-panel-inner');
    if (!inner) return;
    const enabled = getEnabledTranslations();
    if (!enabled.length) {
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('noTranslationsEnabled'))}</div>`;
      return;
    }
    inner.innerHTML = this.loadingMarkup(t('loadingTranslations'));
    try {
      const items = await fetchTranslations(s, a, enabled.map((e) => e.id));
      if (token !== this.renderToken) return;
      if (!items.length) {
        inner.innerHTML = `<div class="empty-state">${escapeHtml(t('noTranslation', { ref: `${s}:${a}` }))}</div>`;
        return;
      }

      const byId = new Map(enabled.map((e) => [e.id, e]));
      inner.innerHTML = items
        .map((ed) => {
          const meta = byId.get(ed.id);
          const dir = meta?.dir || 'ltr';
          const lang = meta?.lang || 'en';
          const title = meta?.name || ed.name;
          const author = meta?.author || ed.translator;
          return `
          <article class="study-card">
            <div class="study-card-head" dir="${dir}">
              <div>
                <div class="study-card-title">${escapeHtml(title)}</div>
                <div class="study-card-sub">${escapeHtml(author)}</div>
              </div>
              <span class="lang-badge${dir === 'rtl' ? ' ar' : ''}">${lang.toUpperCase()}</span>
            </div>
            <div class="study-prose${dir === 'rtl' ? ' arabic' : ''}" dir="${dir}" lang="${lang}">${formatStudyTextToHtml(ed.text)}</div>
          </article>
        `;
        })
        .join('');
    } catch {
      if (token !== this.renderToken) return;
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('errorTranslations'))}</div>`;
    }
  }

  /** Shown once, the first time the reader is on Word-by-Word with its words loaded. */
  syncWordHint() {
    if (!this.isOpen || getVisibleTabs()[this.activeTabIndex]?.id !== 'wbw') {
      this.hideWordHint();
      return;
    }
    if (getState().wordHintSeen || !this.swipeTrack.querySelector('.wbw-chip')) return;
    markWordHintSeen();
    this.wordHint.classList.remove('hidden');
    this.wordHintTimer = setTimeout(() => this.hideWordHint(), 10000);
  }

  hideWordHint() {
    clearTimeout(this.wordHintTimer);
    this.wordHint.classList.add('hidden');
  }

  /** Pronounces one word; tapping it again repeats it. */
  playWord(chip) {
    this.stopWord();
    this.hideWordHint();
    if (!chip.dataset.wordAudio) return;
    this.onPlayWord();
    chip.classList.add('is-playing');
    this.wordAudio.src = chip.dataset.wordAudio;
    this.wordAudio.play().catch((err) => {
      if (err?.name === 'AbortError') return; // another word was tapped
      this.stopWord();
      this.onToast(t('toastAudioError'));
    });
  }

  stopWord() {
    this.wordAudio.pause();
    this.swipeTrack.querySelector('.wbw-chip.is-playing')?.classList.remove('is-playing');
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
              <button type="button" class="wbw-chip" data-word-audio="${escapeHtml(w.audioUrl)}">
                <span class="wbw-ar" lang="ar">${escapeHtml(normalizeForKfgqpc(w.arabic))}</span>
                <span class="wbw-en">${escapeHtml(w.translation || '—')}</span>
              </button>
            `
            )
            .join('')}
        </div>
      `;
      this.syncWordHint();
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
