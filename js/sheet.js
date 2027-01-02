import { getSurahMeta, pageOfVerse } from './meta.js';
import { isQuranTextReady, loadQuranText, quranVerseHtml, quranWordHtml, verseNumberHtml } from './quran-text.js';
import {
  copyTextToClipboard,
  escapeHtml,
  fetchArabicDictionary,
  fetchAsbabAlNuzul,
  fetchTafsirVerse,
  fetchTranslations,
  fetchVerse,
  fetchWordByWord,
  formatArabicTafsirToHtml,
  formatCopyArabicVerse,
  formatStudyTextToHtml,
  getCachedVerse,
  normalizeForKfgqpc,
  stripLeadingBismillah,
} from './api.js';
import {
  getEnabledTafsirBooks,
  getEnabledTranslations,
  getSavedVerse,
  getState,
  getVisibleTabs,
  markWordHintSeen,
  restoreBookmark,
  saveVerse,
  setBookmark,
  setVisibleTabOrder,
  showsTajweed,
  unsaveVerse,
} from './store.js';
import { formatSurahName, formatTab, isRtl, shownSurahName, showsArabicSurahNames, t } from './i18n.js';
import { attachHorizontalDragReorder } from './drag.js';
import { findWordAt } from './word-peek.js';

export class VerseSheet {
  constructor({ onClose, onBookmarkChange, onSavedChange, onEditNote, onEditTabs, onReport, onOpenShare, onPlayFrom, onPlaySingle, onPlayRange, onPlayWord, onClickWord, onLeaveWord, onOpenAudioSettings, onToast }) {
    this.onClose = onClose;
    this.onBookmarkChange = onBookmarkChange;
    this.onSavedChange = onSavedChange;
    this.onEditNote = onEditNote;
    this.onEditTabs = onEditTabs;
    this.onReport = onReport;
    this.onOpenShare = onOpenShare;
    this.onPlayFrom = onPlayFrom;
    this.onPlaySingle = onPlaySingle;
    this.onPlayRange = onPlayRange;
    this.onPlayWord = onPlayWord;
    this.onClickWord = onClickWord;
    this.onLeaveWord = onLeaveWord;
    this.onOpenAudioSettings = onOpenAudioSettings;
    this.onToast = onToast;

    this.backdrop = document.getElementById('sheet-backdrop');
    this.sheet = document.getElementById('verse-sheet');
    this.scroller = document.getElementById('sheet-scroll');
    this.arabicEl = document.getElementById('sheet-arabic-text');
    this.verseClip = document.getElementById('sheet-verse-clip');
    this.btnVerseExpand = document.getElementById('btn-verse-expand');
    this.verseExpanded = false;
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
      const edit = e.target.closest('[data-edit-sources]');
      if (edit) this.onEditTabs(edit.dataset.editSources);
      const noteRef = e.target.closest('.tafsir-note-ref');
      if (noteRef) this.toggleTafsirNote(noteRef);
    });

    this.btnPlay = document.getElementById('btn-sheet-play');
    this.playLabel = document.getElementById('sheet-play-label');
    this.btnCopy = document.getElementById('btn-more-copy');
    this.btnBookmark = document.getElementById('btn-sheet-bookmark');
    this.btnSave = document.getElementById('btn-sheet-save');
    this.saveLabel = document.getElementById('sheet-save-label');
    this.btnMore = document.getElementById('btn-sheet-more');
    this.moreMenu = document.getElementById('sheet-more-menu');
    this.btnMorePlaySingle = document.getElementById('btn-more-play-single');
    this.btnMoreAudioSettings = document.getElementById('btn-more-audio-settings');
    this.btnShare = document.getElementById('btn-sheet-share');
    this.btnMoreEditTabs = document.getElementById('btn-more-edit-tabs');
    this.btnClose = document.getElementById('btn-sheet-close');
    this.btnEditTabs = document.getElementById('btn-sheet-edit-tabs');
    this.btnPrev = document.getElementById('btn-verse-prev');
    this.btnNext = document.getElementById('btn-verse-next');
    this.footerRef = document.getElementById('sheet-footer-ref');
    this.detachTabStripDrag = null;

    this.isOpen = false;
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

    // Scrolling: the tabs slide away on the way down and return on the way up
    this.lastScrollTop = 0;
    this.scrollTurn = 0; // where the current scrolling direction began
    this.panelScroll = new WeakMap(); // where each tab was left
    this.panelSizes = new ResizeObserver(() => this.fitActivePanel());

    this.bindEvents();
  }

  bindEvents() {
    this.backdrop.addEventListener('click', () => this.close());
    this.btnClose.addEventListener('click', () => this.close());
    this.scroller.addEventListener('scroll', () => this.handleScroll(), { passive: true });
    this.btnVerseExpand.addEventListener('click', () => {
      this.verseExpanded = !this.verseExpanded;
      this.syncVerseLength();
      if (!this.verseExpanded) this.scrollPageTo(0);
    });
    // The verse's words can be heard: by touch too, as a tap has no other use here
    this.arabicEl.addEventListener('click', (e) => {
      if (!window.getSelection().isCollapsed) return;
      const word = findWordAt(this.arabicEl, e.clientX, e.clientY);
      if (word) this.onClickWord(word);
    });
    // Follows the verse, its font, the text size and the screen's width
    new ResizeObserver(() => {
      this.syncVerseLength();
      // The width of the scrollbar, by which the bars above and below are kept in line
      this.sheet.style.setProperty('--sheet-gutter', `${this.scroller.offsetWidth - this.scroller.clientWidth}px`);
    }).observe(this.arabicEl);
    this.btnEditTabs?.addEventListener('click', () => {
      if (this.onEditTabs) this.onEditTabs();
    });

    this.btnBookmark.addEventListener('click', () => {
      setBookmark({ surah: this.surah, ayah: this.ayah, page: this.page });
      this.syncBookmarkButton();
      this.onBookmarkChange({ surah: this.surah, ayah: this.ayah, page: this.page });
      const meta = getSurahMeta(this.surah);
      this.onToast(t('toastBookmarkMoved', { surah: shownSurahName(meta), ref: `${this.surah}:${this.ayah}` }));
    });

    this.btnSave.addEventListener('click', () => this.saveOrEditNote());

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

    document.getElementById('btn-more-report').addEventListener('click', () => {
      this.closeMoreMenu();
      this.onReport({ surah: this.surah, ayah: this.ayah });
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

    // Horizontal swipe between enabled reference modules
    this.swipeViewport.addEventListener('touchstart', (e) => this.handleSwipeStart(e), { passive: true });

    this.sheet.addEventListener('touchstart', (e) => this.handlePullStart(e), { passive: true });
    // Letting go over a button after a pull does not press it
    this.sheet.addEventListener(
      'click',
      (e) => {
        if (!this.justPulled) return;
        e.preventDefault();
        e.stopPropagation();
      },
      true
    );
  }

  /**
   * Dragging down closes Study Mode: from the button bar at any time, or from the page
   * once it is at the top. A drag that scrolls up to the top carries on into closing, but has
   * to go further, so that scrolling up quickly does not close the page.
   */
  handlePullStart(e) {
    this.justPulled = false;
    this.endPull?.(false);
    if (!this.isOpen || e.touches.length !== 1) return;
    this.dragLocked = null;
    this.scroller.classList.remove('is-swiping');
    const fromBar = e.target.closest('.sheet-bar') && !e.target.closest('#sheet-more-menu');
    if (!fromBar && !e.target.closest('.sheet-scroll')) return;
    const beganAtTop = fromBar || this.scroller.scrollTop <= 0;

    // Followed on the touched element, so the drag survives its content being replaced
    const target = e.target;
    const { clientX: startX, clientY: startY } = e.touches[0];
    // The space for the status bar, not needed once the page is away from it
    const spareTop = Math.max(0, parseFloat(getComputedStyle(this.sheet).paddingTop) - 8);
    let isVertical = false;
    let pulling = false;
    let hasScrolled = !beganAtTop;
    let pullFrom = startY; // where the finger was when the page began to follow it
    let distance = 0;
    let speed = 0; // px per ms, downwards
    let lastY = startY;
    let lastTime = e.timeStamp;

    const move = (ev) => {
      if (ev.touches.length !== 1) {
        this.endPull(false);
        return;
      }
      if (this.dragLocked === 'h') {
        this.endPull(false); // a tab swipe never pulls the page down
        return;
      }
      const { clientX: x, clientY: y } = ev.touches[0];
      if (!isVertical) {
        const dx = x - startX;
        const dy = y - startY;
        if (!dx && !dy) return;
        const isBusy = this.tabsEl.classList.contains('is-reordering') || !window.getSelection().isCollapsed;
        // The first movement decides whether this is a tab swipe
        if (isBusy || Math.abs(dy) <= Math.abs(dx)) {
          this.endPull(false);
          return;
        }
        isVertical = true;
      }
      if (!pulling) {
        const isAtTop = fromBar || this.scroller.scrollTop <= 0;
        if (!isAtTop || y <= lastY) {
          hasScrolled ||= !fromBar;
          lastY = y;
          lastTime = ev.timeStamp;
          return;
        }
        pulling = true;
        pullFrom = lastY;
        this.dragActive = false;
        this.swipeTrack.classList.remove('dragging');
        this.closeMoreMenu();
        this.onLeaveWord();
        this.sheet.classList.add('is-pulled');
      }
      if (ev.cancelable) ev.preventDefault();
      const elapsed = ev.timeStamp - lastTime;
      if (elapsed > 0) speed = (y - lastY) / elapsed;
      lastY = y;
      lastTime = ev.timeStamp;
      distance = Math.max(0, y - pullFrom);
      this.sheet.style.transform = `translateY(${distance}px)`;
      this.shapePulledPage(Math.min(spareTop, distance), Math.min(24, distance));
      // Only the page moves, not what is in it
      if (!fromBar && this.scroller.scrollTop > 0) this.scroller.scrollTop = 0;
      // Pushed back up: the page is in place again, and scrolls as usual
      if (!distance && !fromBar) {
        pulling = false;
        hasScrolled = true;
        this.sheet.classList.remove('is-pulled');
        this.sheet.style.transform = '';
        this.shapePulledPage(0, 0);
      }
    };
    const end = (ev) => {
      const isHeld = ev.timeStamp - lastTime > 100;
      const isFlick = !hasScrolled && !isHeld && speed > 0.5 && distance > 30;
      const isMovingBack = !isHeld && speed < -0.2;
      this.endPull(isFlick || (distance > (hasScrolled ? 180 : 130) && !isMovingBack));
    };
    const cancel = () => this.endPull(false);

    this.endPull = (shouldClose) => {
      this.endPull = null;
      target.removeEventListener('touchmove', move);
      target.removeEventListener('touchend', end);
      target.removeEventListener('touchcancel', cancel);
      if (!pulling) return;
      this.justPulled = true;
      this.sheet.classList.remove('is-pulled');
      this.sheet.style.transform = '';
      // Closing keeps the shape until the page is out of view
      if (shouldClose) this.close();
      else this.shapePulledPage(0, 0);
    };
    target.addEventListener('touchmove', move, { passive: false });
    target.addEventListener('touchend', end);
    target.addEventListener('touchcancel', cancel);
  }

  /** Trims the top of the page and rounds its corners while it is dragged. */
  shapePulledPage(trim, radius) {
    this.sheet.style.setProperty('--pull-trim', `${trim}px`);
    this.sheet.style.setProperty('--pull-radius', `${radius}px`);
  }

  handleSwipeStart(e) {
    if (e.touches.length !== 1) return;
    this.dragActive = true;
    this.dragLocked = null;
    this.dragStartX = e.touches[0].clientX;
    this.dragStartY = e.touches[0].clientY;
    this.dragDeltaX = 0;
    this.swipeTrack.classList.add('dragging');

    // Followed on the touched element itself, which still hears the finger lift
    // when newly loaded text replaces it during the swipe
    this.swipeTouch?.abort();
    this.swipeTouch = new AbortController();
    const { signal } = this.swipeTouch;
    e.target.addEventListener('touchmove', (ev) => this.handleSwipeMove(ev), { passive: false, signal });
    e.target.addEventListener('touchend', () => this.handleSwipeEnd(), { signal });
    e.target.addEventListener('touchcancel', () => {
      this.dragDeltaX = 0; // the system took the touch: stay on this tab
      this.handleSwipeEnd();
    }, { signal });
  }

  handleSwipeMove(e) {
    if (!this.dragActive || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - this.dragStartX;
    const dy = e.touches[0].clientY - this.dragStartY;

    if (!this.dragLocked && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      this.dragLocked = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
      if (this.dragLocked === 'h') {
        this.alignPanels();
        this.scroller.classList.add('is-swiping');
      }
    }
    if (this.dragLocked === 'h') {
      if (e.cancelable) e.preventDefault();
      const tabs = getVisibleTabs();
      const rtl = isRtl();
      const atStart = this.activeTabIndex === 0;
      const atEnd = this.activeTabIndex === tabs.length - 1;
      const pullingPastStart = rtl ? dx < 0 : dx > 0;
      const pullingPastEnd = rtl ? dx > 0 : dx < 0;
      // Follows the finger at first, then slows to a stop at the limit: part of the way
      // to the next tab, or only a little where there is no tab to go to
      const isPastEdge = (atStart && pullingPastStart) || (atEnd && pullingPastEnd);
      const limit = this.swipeViewport.clientWidth * (isPastEdge ? 0.08 : 0.35);
      const effectiveDx = Math.sign(dx) * limit * (1 - Math.exp(-Math.abs(dx) / limit));
      this.dragDeltaX = dx;
      const sign = rtl ? 1 : -1;
      const basePct = sign * this.activeTabIndex * 100;
      this.swipeTrack.style.transform = `translateX(calc(${basePct}% + ${effectiveDx}px))`;
    }
  }

  handleSwipeEnd() {
    if (!this.dragActive) return;
    this.dragActive = false;
    this.swipeTouch?.abort();
    this.scroller.classList.remove('is-swiping');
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
    this.shapePulledPage(0, 0);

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
    this.audioSnapshot = snapshot;
    if (!this.btnPlay) return;
    const isCurrentPlaying =
      snapshot?.active &&
      snapshot.isPlaying &&
      snapshot.surah === this.surah &&
      snapshot.ayah === this.ayah;
    this.btnPlay.classList.toggle('is-playing', Boolean(isCurrentPlaying));
    this.playLabel.textContent = t(isCurrentPlaying ? 'sheetPause' : 'sheetPlay');
  }

  closeMoreMenu() {
    if (!this.moreMenu) return;
    this.moreMenu.classList.add('hidden');
    this.btnMore?.setAttribute('aria-expanded', 'false');
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.endPull?.(false);
    document.body.classList.remove('sheet-open');
    this.stopWord();
    this.onLeaveWord();
    this.hideWordHint();
    this.closeMoreMenu();
    const lastStudied = { surah: this.surah, ayah: this.ayah, page: this.page };
    this.backdrop.classList.remove('open');
    this.sheet.classList.remove('open');
    setTimeout(() => {
      if (!this.isOpen) {
        this.backdrop.classList.add('hidden');
        this.sheet.classList.add('hidden');
      }
    }, 280);
    this.onClose(lastStudied);
  }

  /**
   * Verses up to four lines show in full; longer ones fade out on the fourth, with a button
   * for the rest. On a phone in landscape it is two lines.
   */
  syncVerseLength() {
    const lineHeight = parseFloat(getComputedStyle(this.arabicEl).lineHeight);
    const fullLines = Number(getComputedStyle(this.verseClip).getPropertyValue('--verse-lines'));
    const isLong = this.arabicEl.offsetHeight > lineHeight * (fullLines + 1) + 6;
    this.verseClip.style.setProperty('--verse-line', `${lineHeight}px`);
    this.verseClip.classList.toggle('is-cut', isLong && !this.verseExpanded);
    this.btnVerseExpand.classList.toggle('hidden', !isLong);
    this.btnVerseExpand.textContent = t(this.verseExpanded ? 'verseShowLess' : 'verseShowFull');
    this.btnVerseExpand.setAttribute('aria-expanded', String(this.verseExpanded));
  }

  get activePanel() {
    return this.swipeTrack.children[this.activeTabIndex];
  }

  /** The page is as long as the tab being read, not the longest one. */
  fitActivePanel() {
    this.swipeViewport.style.height = this.activePanel ? `${this.activePanel.offsetHeight}px` : '';
  }

  handleScroll() {
    const top = this.scroller.scrollTop;
    const goingDown = top > this.lastScrollTop;
    const turned = goingDown !== this.scrollingDown;
    if (turned) {
      this.scrollingDown = goingDown;
      this.scrollTurn = this.lastScrollTop;
    }
    this.lastScrollTop = top;

    // Where the tabs reach the top of the page
    if (top <= this.tabsTop) {
      this.tabsEl.classList.remove('is-away');
      return;
    }
    // The bounce at the end of the page is not a scroll up
    if (top >= this.scroller.scrollHeight - this.scroller.clientHeight - 1) return;
    if (Math.abs(top - this.scrollTurn) > 8) this.tabsEl.classList.toggle('is-away', goingDown);
  }

  get tabsTop() {
    return this.tabsEl.previousElementSibling.offsetHeight;
  }

  scrollPageTo(top) {
    this.scroller.scrollTop = top;
    this.lastScrollTop = this.scroller.scrollTop;
    this.scrollTurn = this.lastScrollTop;
    this.tabsEl.classList.remove('is-away');
  }

  /** The scroll position a tab opens at: where it was left, once the verse is out of view. */
  scrollTopFor(panel) {
    const top = this.scroller.scrollTop;
    if (top < this.tabsTop) return top;
    const end = this.tabsTop + this.tabsEl.offsetHeight + panel.offsetHeight - this.scroller.clientHeight;
    return Math.max(0, Math.min(end, Math.max(this.tabsTop, this.panelScroll.get(panel) || 0)));
  }

  /** Shifts the other panels to where they will open, so they slide in at the right place. */
  alignPanels() {
    clearTimeout(this.alignTimer);
    const top = this.scroller.scrollTop;
    for (const panel of this.swipeTrack.children) {
      panel.style.transform = panel === this.activePanel ? '' : `translateY(${top - this.scrollTopFor(panel)}px)`;
    }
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

    this.panelSizes.disconnect();
    for (const panel of this.swipeTrack.children) this.panelSizes.observe(panel);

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

  /** Names the verse between Previous and Next. */
  syncFooterRef() {
    const name = document.createElement('bdi');
    const inArabic = showsArabicSurahNames();
    const meta = getSurahMeta(this.surah);
    name.textContent = inArabic ? meta.ar : formatSurahName(meta);
    if (inArabic) name.lang = 'ar';
    const ref = document.createElement('bdi');
    ref.textContent = `${this.surah}:${this.ayah}`;
    this.footerRef.replaceChildren(name, ' ', ref);
  }

  refreshLanguage() {
    if (!this.isOpen) return;
    this.syncFooterRef();
    this.syncSavedVerse();
    this.refreshTabsIfOrderChanged();
  }

  setActiveTab(idx) {
    const tabs = getVisibleTabs();
    const from = this.activePanel;
    const top = this.scroller.scrollTop;
    this.activeTabIndex = Math.max(0, Math.min(tabs.length - 1, idx));
    const to = this.activePanel;
    if (to !== from) {
      this.panelScroll.set(from, top);
      const target = this.scrollTopFor(to);
      this.fitActivePanel();
      this.scrollPageTo(target);
      // The tab being left stays where it was on screen until it has slid away
      clearTimeout(this.alignTimer);
      for (const panel of this.swipeTrack.children) panel.style.transform = '';
      from.style.transform = `translateY(${this.scroller.scrollTop - top}px)`;
      this.alignTimer = setTimeout(() => {
        from.style.transform = '';
      }, 300);
    }
    this.syncActiveTabUI();
  }

  syncActiveTabUI() {
    this.tabsEl.querySelectorAll('.sheet-tab').forEach((btn, i) => {
      const isAct = i === this.activeTabIndex;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
      if (isAct) {
        const strip = this.tabsEl.getBoundingClientRect();
        const tab = btn.getBoundingClientRect();
        this.tabsEl.scrollBy({ left: tab.left + tab.width / 2 - strip.left - strip.width / 2, behavior: 'smooth' });
      }
    });
    this.fitActivePanel();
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
    this.btnBookmark.title = isCurrent
      ? t('titleSheetBookmarkCurrent')
      : t('titleSheetBookmarkMove');
  }

  /** Kept with a saved verse, so the list shows how it begins, also offline. */
  getSavedText(surah, ayah) {
    const text = getCachedVerse(surah, ayah)?.text || '';
    return stripLeadingBismillah(text, surah, ayah);
  }

  /** Moves the bookmark to a double-tapped or previously bookmarked verse; there is only one, so its old place can be put back. */
  moveBookmark({ surah, ayah }) {
    const { bookmark, previousBookmarks } = getState();
    // Leaves an Undo that is still showing alone; a new reader's bookmark has no date yet
    if (bookmark.updatedAt && bookmark.surah === surah && bookmark.ayah === ayah) return;
    setBookmark({ surah, ayah, page: pageOfVerse(surah, ayah) });
    this.onBookmarkChange();
    this.onToast(t('toastBookmarkMoved', { surah: shownSurahName(getSurahMeta(surah)), ref: `${surah}:${ayah}` }), [
      {
        label: t('undo'),
        onClick: () => {
          restoreBookmark({ bookmark, previousBookmarks });
          if (this.isOpen) this.syncBookmarkButton();
          this.onBookmarkChange();
        },
      },
    ]);
  }

  /** The first time saves the verse and offers to undo that or add a note; after that, opens its note. */
  saveOrEditNote({ surah, ayah } = this) {
    const verse = { surah, ayah, text: this.getSavedText(surah, ayah) };
    if (getSavedVerse(verse.surah, verse.ayah)) {
      this.onEditNote(verse);
      return;
    }
    if (saveVerse(verse)) {
      this.onToast(t('toastVerseSaved'), [
        { label: t('undo'), onClick: () => this.removeSaved(verse) },
        { label: t('addNote'), onClick: () => this.onEditNote(verse) },
      ]);
    } else {
      this.onToast(t('toastSaveFailed'));
    }
    this.syncSavedVerse();
    this.onSavedChange();
  }

  removeSaved({ surah, ayah }) {
    this.onToast(t(unsaveVerse(surah, ayah) ? 'toastVerseUnsaved' : 'toastSaveFailed'));
    this.syncSavedVerse();
    this.onSavedChange();
  }

  /** The Save button: Save, Saved, Note or Question. */
  syncSavedVerse() {
    const saved = getSavedVerse(this.surah, this.ayah);
    const note = saved?.note;
    const label = t(!saved ? 'sheetSave' : !note ? 'sheetSaved' : saved.question ? 'question' : 'noteTitle');
    this.btnSave.classList.toggle('is-saved', Boolean(saved));
    this.btnSave.classList.toggle('has-note', Boolean(note));
    this.btnSave.classList.toggle('is-question', Boolean(note && saved.question));
    this.saveLabel.textContent = label;
    this.btnSave.setAttribute('aria-label', !saved ? t('saveVerse') : `${label}: ${note || t('addNote')}`);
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

  /** One source's text: its name in a small line above, and a line below to part it from the next. */
  studyBlock({ name, dir = 'ltr', body, id = '' }) {
    return `
      <article class="study-block"${id ? ` data-tafsir-block="${id}"` : ''}>
        <h3 class="study-source" dir="${dir}">${escapeHtml(name)}</h3>
        <div class="study-body">${body}</div>
      </article>
    `;
  }

  /** Below the last text, opens the Settings page where its sources are chosen. */
  editSourcesButton(page, label) {
    return `<button class="study-edit" type="button" data-edit-sources="${page}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
      <span>${escapeHtml(label)}</span>
    </button>`;
  }

  loadingMarkup(label) {
    return `<div class="loading-state"><div class="loading-dots"><span></span><span></span><span></span></div><div>${escapeHtml(label)}</div></div>`;
  }

  async loadVerseContent() {
    const token = ++this.renderToken;
    const s = this.surah;
    const a = this.ayah;
    const meta = getSurahMeta(s);

    // Update the buttons & footer immediately
    this.syncFooterRef();
    this.btnPrev.disabled = s === 1 && a === 1;
    this.btnNext.disabled = s === 114 && a === meta.v;
    this.syncBookmarkButton();
    this.syncSavedVerse();
    this.syncAudioState(this.audioSnapshot);

    // Show cached Arabic text right away if available (with Tajweed when enabled)
    const useTajweed = showsTajweed();
    this.onLeaveWord();
    Object.assign(this.arabicEl.dataset, { surah: s, ayah: a });
    const showVerse = () => {
      this.onLeaveWord(); // its place in the text is lost
      const verse = quranVerseHtml({ surah: s, ayah: a, isColored: useTajweed });
      this.arabicEl.innerHTML = `${verse} ${verseNumberHtml(s, a)}`;
    };

    const cached = getCachedVerse(s, a);
    if (cached && isQuranTextReady()) {
      this.page = cached.page;
      showVerse();
    } else {
      this.arabicEl.textContent = '…';
      Promise.all([fetchVerse(s, a), loadQuranText()])
        .then(([v, isReady]) => {
          if (token !== this.renderToken || !isReady) return;
          this.page = v.page;
          showVerse();
          this.syncBookmarkButton();
        })
        .catch(() => {});
    }

    // Every verse starts at the top
    this.panelScroll = new WeakMap();
    this.verseExpanded = false;
    this.syncVerseLength();
    this.scrollPageTo(0);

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
      inner.innerHTML =
        items
          .map((ed) => {
            const meta = byId.get(ed.id);
            const dir = meta?.dir || 'ltr';
            const lang = meta?.lang || 'en';
            return this.studyBlock({
              name: meta?.name || ed.name,
              dir,
              body: `<div class="study-prose${dir === 'rtl' ? ' arabic' : ''}" dir="${dir}" lang="${lang}">${formatStudyTextToHtml(ed.text)}</div>`,
            });
          })
          .join('') + this.editSourcesButton('translations', t('editTranslations'));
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
      const [words, isReady] = await Promise.all([fetchWordByWord(s, a), loadQuranText()]);
      if (token !== this.renderToken) return;
      if (!isReady) throw new Error('No Quran text to show');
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
                <span class="wbw-ar" lang="ar">${quranWordHtml({ surah: s, ayah: a, position: w.position })}</span>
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
        inner.innerHTML = this.studyBlock({
          name: 'السراج في بيان غريب القرآن',
          dir: 'rtl',
          body: `<div class="empty-state" style="padding:18px 8px;">${escapeHtml(t('arDictEmptyNote', { ref: `${s}:${a}` }))}</div>`,
        });
        return;
      }
      inner.innerHTML = this.studyBlock({
        name: 'السراج في بيان غريب القرآن',
        dir: 'rtl',
        body: `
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
          </div>`,
      });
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
      inner.innerHTML = this.studyBlock({
        name: `${t('asbabShortTitle')} · ${t('asbabAuthorShort')}`,
        dir: isRtl() ? 'rtl' : 'ltr',
        body: text
          ? `<div class="study-prose" dir="ltr" lang="en">${formatStudyTextToHtml(text)}</div>`
          : `<div class="empty-state" style="padding:18px 8px;">${escapeHtml(t('asbabEmpty', { ref: `${s}:${a}` }))}</div>`,
      });
    } catch {
      if (token !== this.renderToken) return;
      inner.innerHTML = `<div class="empty-state">${escapeHtml(t('errorAsbab'))}</div>`;
    }
  }

  /** Opens or closes an editor's note. One that opens out of sight is scrolled to, with its number still showing. */
  toggleTafsirNote(ref) {
    const note = ref.closest('p').querySelector(`.tafsir-note[data-note="${ref.dataset.noteRef}"]`);
    const opens = note.hidden;
    note.hidden = !opens;
    ref.setAttribute('aria-expanded', String(opens));
    if (!opens) return;
    const view = this.scroller.getBoundingClientRect();
    const hiddenBelow = note.getBoundingClientRect().bottom + 12 - view.bottom;
    const roomAbove = ref.getBoundingClientRect().top - view.top - 60;
    const by = Math.min(hiddenBelow, roomAbove);
    if (by > 0) this.scroller.scrollBy({ top: by, behavior: 'smooth' });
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

    // Every book's place first, in the chosen order, so nothing jumps as the texts arrive
    inner.innerHTML =
      books
        .map((b) => this.studyBlock({ id: b.id, name: b.name, dir: b.dir, body: this.loadingMarkup(t('loadingCommentary')) }))
        .join('') + this.editSourcesButton('tafsir', t('editTafsirBooks'));

    // Fetch each commentary in parallel and put it in its place
    await Promise.all(
      books.map(async (book) => {
        const body = inner.querySelector(`[data-tafsir-block="${book.id}"] .study-body`);
        if (!body) return;
        try {
          const text = await fetchTafsirVerse(book.id, s, a);
          if (token !== this.renderToken) return;
          if (!text) {
            body.innerHTML = `<div class="empty-state" style="padding:12px 6px;">${escapeHtml(t('noTafsirEntry', { ref: `${s}:${a}` }))}</div>`;
          } else {
            const html = book.lang === 'ar'
              ? formatArabicTafsirToHtml(text, (n) => t('tafsirNoteAria', { n }))
              : formatStudyTextToHtml(text);
            body.innerHTML = `<div class="study-prose ${book.lang === 'ar' ? 'arabic' : ''}" dir="${book.dir}" lang="${book.lang}">${html}</div>`;
          }
        } catch {
          if (token !== this.renderToken) return;
          body.innerHTML = `<div class="empty-state" style="padding:12px 6px;">${escapeHtml(t('errorTafsirBook', { name: book.shortName }))}</div>`;
        }
      })
    );
  }
}
