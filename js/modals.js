import { JUZ_LIST, RECITERS, REVELATION_ORDER, SURAHS, TAFSIR_CATALOG, TRANSLATION_CATALOG, TOTAL_PAGES, getSurahMeta, hizbQuarterOnPage, pageOfVerse } from './meta.js';
import { copyTextToClipboard, escapeHtml, fetchPage, fetchSurah, fetchSurahInfo, fetchVerse, formatVersesForCopy, stripLeadingBismillah } from './api.js';
import { coloredLettersHtml } from './letter-colors.js';
import { isQuranTextReady, loadQuranFont, loadQuranText, quranVerseHtml } from './quran-text.js';
import { buildAudioFile, buildVerseLink, canShareAudioFiles, canShareText, downloadFile, isIosDevice, shareAudioFileOrDownload, shareTextOrCopy } from './share.js';
import {
  addRecentSearch,
  clearRecentSearches,
  deleteAllSavedVerses,
  eraseSavedData,
  exportSavedVerses,
  adaptToLanguageSwitch,
  getHiddenTabs,
  getSavedVerse,
  getReaderTranslation,
  getReadingMode,
  getState,
  getVisibleTabs,
  importSavedVerses,
  resetBottomBar,
  resetTabsToDefault,
  setArabicFont,
  setBottomBarItem,
  setDoubleTap,
  setLanguage,
  setShareLink,
  setShowWhatsNew,
  setOneSurah,
  setTranslationView,
  setTafsirOrder,
  setTabVisibility,
  setTajweedEnabled,
  setReaderTranslation,
  setTranslationOrder,
  setTypography,
  setVisibleTabOrder,
  showsTajweed,
  saveVerse,
  toggleReciterPin,
  toggleSurahPin,
  updateSavedVerse,
  updateThemePrefs,
} from './store.js';
import {
  applyTheme,
  clearThemeOverride,
  getPreferredLightTheme,
  getScheduleSummary,
  isAutoDark,
  resolveTheme,
} from './theme.js';
import { attachEdgeSwipeBack, attachSheetDrag, attachVerticalDragReorder } from './drag.js';
import { matchSurahs, matchVerses, normalizeArabic, searchVerses } from './search.js';
import { buildWhatsNewHtml } from './whatsnew.js';
import { FEEDBACK_FORM, detectDevice, isFeedbackConfigured, submitFeedback } from './feedback.js';
import {
  formatDay,
  applyLanguageToDocument,
  fitTopBarSurah,
  formatHizbStart,
  formatRevelationType,
  formatSurahName,
  formatTab,
  formatThemeName,
  isRtl,
  setTopBarPlace,
  setTopBarSurah,
  shownSurahName,
  surahNameHtml,
  t,
} from './i18n.js';

const BAR_PREVIEW_PAGE = 187; // a hizb quarter begins here, so the preview can show it
const BAR_PREVIEW_META = [9, 10]; // that page's surah and juz

const SEARCH_BATCH = 50;
const HISTORY_ICON = '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>';

const PIN_ICON = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6l-1 7 4 4H6l4-4z"/><path d="M12 14v7"/></svg>';

/** `ayah`: the verse being read, when it is in this surah. */
function surahRow(s, ayah = null) {
  const rtl = isRtl();
  const about = `${escapeHtml(formatRevelationType(s.type))} · ${escapeHtml(t('ayahsCount', { count: s.v }))}`;
  const page = `<div class="surah-row-page">${escapeHtml(t('pageAbbrev', { page: s.p }))}</div>`;
  const place = ayah && `<div class="surah-row-sub"><b>${escapeHtml(t('youAreAtVerse', { ayah }))}</b> ${escapeHtml(t('ofCount', { count: s.v }))}</div>`;
  // The page is always below the Arabic name
  return `
          <button type="button" class="surah-row" data-go="${s.n}:1"${ayah ? ' aria-current="true"' : ''}>
            <span class="surah-num-badge">${s.n}</span>
            <span class="surah-row-info">
              <div class="surah-row-name">${escapeHtml(rtl ? s.ar : s.en)}</div>
              ${rtl ? page : place || `<div class="surah-row-sub">${escapeHtml(s.tr)} · ${about}</div>`}
            </span>
            <span class="surah-row-right">
              ${rtl ? place || `<div class="surah-row-sub">${about}</div>` : `<div class="surah-row-ar" dir="rtl" lang="ar">${escapeHtml(s.ar)}</div>
              ${page}`}
            </span>
          </button>`;
}

/** A row of the Navigate window's list, with its pin. */
function pinnableSurahRow(s, place) {
  const isPinned = getState().pinnedSurahs.includes(s.n);
  return `
          <div class="surah-item">${surahRow(s, place?.surah === s.n ? place.ayah : null)}
            <button type="button" class="pin-btn" data-surah-pin="${s.n}" aria-pressed="${isPinned}" aria-label="${escapeHtml(t('pinReciter', { name: formatSurahName(s) }))}">${PIN_ICON}</button>
          </div>`;
}

/** `line`, below the surah's name, is HTML. */
function verseRow(surah, ayah, line) {
  return `
          <button type="button" class="surah-row" data-go="${surah}:${ayah}">
            <span class="surah-num-badge surah-num-badge-verse">${surah}:${ayah}</span>
            <span class="surah-row-info">
              <div class="surah-row-name">${surahNameHtml(getSurahMeta(surah))}</div>
              ${line}
            </span>
          </button>`;
}

function getPageSummary(pageNum) {
  const p = Math.max(1, Math.min(TOTAL_PAGES, Number(pageNum)));
  let surah = SURAHS[0];
  for (let i = 0; i < SURAHS.length; i++) {
    if (SURAHS[i].p <= p) surah = SURAHS[i];
    else break;
  }
  let juz = JUZ_LIST[0];
  for (let i = 0; i < JUZ_LIST.length; i++) {
    if (JUZ_LIST[i].p <= p) juz = JUZ_LIST[i];
    else break;
  }
  return t('pageSummary', { page: p, surah: formatSurahName(surah), juz: juz.j });
}

const questionLabel = () =>
  `<span class="question-label"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.2 9.2a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.5-2.8 4"/><path d="M12 17.3h.01"/></svg>${escapeHtml(t('question'))}</span>`;

/** A verse as feedback names it, such as Al-Baqara 2:125 */
function formatReportedVerse({ surah, ayah }) {
  return `${formatSurahName(getSurahMeta(surah))} ${surah}:${ayah}`;
}

/** A keyboard on the screen pushes a window up as it opens, so there it waits until a field is tapped. */
const hasTouchKeyboard = () => window.matchMedia('(pointer: coarse)').matches;

export class ModalsController {
  constructor({ onNavigate, onModeChange, onSettingsChange, onHoldPlace, onAudioMode, onAudioReciter, onAudioSpeed, onAudioRepeat, onAudioPlayRange, onSavedChange, onMoveBookmark, onUnsaveConfirmed, onToast }) {
    this.onNavigate = onNavigate;
    this.onModeChange = onModeChange;
    this.onSettingsChange = onSettingsChange;
    this.onHoldPlace = onHoldPlace;
    this.onAudioMode = onAudioMode;
    this.onAudioReciter = onAudioReciter;
    this.onAudioSpeed = onAudioSpeed;
    this.onAudioRepeat = onAudioRepeat;
    this.onAudioPlayRange = onAudioPlayRange;
    this.onSavedChange = onSavedChange;
    this.onUnsaveConfirmed = onUnsaveConfirmed;
    this.onMoveBookmark = onMoveBookmark;
    this.onToast = onToast;

    this.navModal = document.getElementById('nav-modal');
    this.bookmarksModal = document.getElementById('bookmarks-modal');
    this.settingsModal = document.getElementById('settings-modal');
    this.shareModal = document.getElementById('share-modal');
    this.audioSettingsModal = document.getElementById('audio-settings-modal');
    this.tajweedGuideModal = document.getElementById('tajweed-guide-modal');
    this.resetAppModal = document.getElementById('reset-app-modal');
    this.noteModal = document.getElementById('note-modal');
    this.noteInput = document.getElementById('note-input');
    this.noteQuestion = document.getElementById('note-question');
    this.savedFilter = 'all'; // 'all' | 'questions'
    this.unsaveModal = document.getElementById('unsave-modal');
    this.fontModal = document.getElementById('font-modal');
    this.feedbackModal = document.getElementById('feedback-modal');
    this.reportedVerses = []; // { surah, ayah } named in the feedback form
    this.translationModal = document.getElementById('translation-modal');
    this.deleteSavedModal = document.getElementById('delete-saved-modal');
    this.whatsNewModal = document.getElementById('whats-new-modal');
    this.surahInfoModal = document.getElementById('surah-info-modal');
    this.savedList = document.getElementById('saved-list');
    this.savedFilterBar = document.getElementById('saved-filter');

    this.searchModal = document.getElementById('search-modal');
    this.searchInput = document.getElementById('search-input');
    this.searchResults = document.getElementById('search-results');
    this.surahList = document.getElementById('surah-list');
    this.pinnedSurahs = document.getElementById('pinned-surahs');
    this.pinnedSurahsRow = document.getElementById('pinned-surahs-row');
    this.surahSearch = document.getElementById('surah-search-input');
    this.juzGrid = document.getElementById('juz-grid');
    this.pageJumpInput = document.getElementById('page-jump-input');
    this.verseJumpSurah = document.getElementById('verse-jump-surah');
    this.verseJumpAyah = document.getElementById('verse-jump-ayah');
    this.verseJumpMeta = document.getElementById('verse-jump-meta');
    this.btnVerseJumpGo = document.getElementById('btn-verse-jump-go');
    this.pageJumpPreview = document.getElementById('page-jump-preview');
    this.btnPageJumpGo = document.getElementById('btn-page-jump-go');
    this.solarStatusKey = 'solarLocal';
    this.currentSettingsPage = 'general';
    this.detachTabDrag = null;
    this.detachTransDrag = null;
    this.detachTafsirDrag = null;
    this.expandedTafsirInfoId = null;

    this.bindModalChrome();
    this.initNavigationModal();
    this.initSettingsModal();
    this.initShareModal();
    this.initAudioSettingsModal();
    this.initSavedVerseModals();
  }

  bindModalChrome() {
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.closeModal);
        if (el) this.closeOverlay(el);
      });
    });

    // Not the note: a stray tap beside it would lose what was typed
    [this.navModal, this.bookmarksModal, this.searchModal, this.settingsModal, this.shareModal, this.audioSettingsModal, this.tajweedGuideModal, this.fontModal, this.translationModal, this.feedbackModal, this.resetAppModal, this.unsaveModal, this.deleteSavedModal, this.whatsNewModal, this.surahInfoModal].forEach((overlay) => {
      if (!overlay) return;
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) this.closeOverlay(overlay);
      });
    });
    // Not the note or the questions before deleting: a drag would lose or skip something
    [this.navModal, this.bookmarksModal, this.settingsModal, this.shareModal, this.audioSettingsModal, this.tajweedGuideModal, this.fontModal, this.translationModal, this.feedbackModal, this.surahInfoModal].forEach((overlay) => {
      attachSheetDrag(overlay, () => this.closeOverlay(overlay));
    });
    attachSheetDrag(this.searchModal, () => {
      this.searchModal.classList.add('is-dropped');
      this.closeOverlay(this.searchModal);
    });
  }

  openOverlay(overlay) {
    if (!overlay) return;
    overlay.classList.remove('hidden', 'is-dropped');
    const card = overlay.querySelector('.modal-card');
    card.style.removeProperty('--pull-trim');
    card.style.removeProperty('--pull-radius');
    // Drawn out of view first, so that a sheet always slides in
    if (overlay.classList.contains('bottom-sheet')) overlay.getBoundingClientRect();
    requestAnimationFrame(() => {
      overlay.classList.add('open');
    });
  }

  /** Changes what a bottom sheet holds; it slides up to its new height instead of jumping. */
  resizeSheet(overlay, change) {
    const card = overlay.querySelector('.modal-card');
    const before = card.offsetHeight;
    change();
    const growth = card.offsetHeight - before;
    if (!growth || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    card.animate(
      [{ transform: `translateY(${growth}px)` }, { transform: 'translateY(0)' }],
      { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', composite: 'add' }
    );
  }

  closeOverlay(overlay) {
    if (!overlay) return;
    overlay.classList.remove('open');
    setTimeout(() => {
      if (!overlay.classList.contains('open')) {
        overlay.classList.add('hidden');
      }
    }, overlay.matches('.bottom-sheet, .is-dropped') ? 340 : 260);
  }

  openNav({ page: currentPage = 1, surah = 1, ayah = 1 } = {}) {
    this.pageJumpInput.value = String(currentPage);
    this.pageJumpPreview.textContent = getPageSummary(currentPage);
    this.verseJumpSurah.value = String(surah);
    this.verseJumpAyah.value = String(ayah);
    this.syncVerseJump();
    this.surahSearch.value = '';
    this.navPlace = { surah, ayah };
    this.renderSurahList();
    this.renderJuzGrid();
    this.openOverlay(this.navModal);
    this.scrollNavToPlace();
    this.pinnedSurahsRow.scrollLeft = 0;
  }

  /** Scrolls the list of surahs, or of juz, to the one being read, with a row above it in view. */
  scrollNavToPlace() {
    const body = document.getElementById('nav-modal-body');
    const row = [...body.querySelectorAll('[aria-current]')].find((el) => el.offsetParent);
    if (!row) {
      body.scrollTop = 0;
      return;
    }
    const target = row.closest('.surah-item')?.previousElementSibling || row;
    const above = row.matches('.juz-card') ? row.offsetHeight + 16 : 4;
    const head = document.getElementById('nav-surah-top');
    const isHeadFixed = head.offsetParent && getComputedStyle(head).position === 'sticky';
    // Twice: the search box and the pinned surahs reach their place above the list while it scrolls
    for (let i = 0; i < 2; i++) {
      const line = isHeadFixed ? head.getBoundingClientRect().bottom : body.getBoundingClientRect().top;
      body.scrollTop += target.getBoundingClientRect().top - line - above;
    }
  }

  /** Opens empty, with the recent searches below. */
  openSearch() {
    this.searchInput.value = '';
    this.renderSearch();
    this.searchResults.scrollTop = 0;
    this.openOverlay(this.searchModal);
    this.searchInput.focus({ preventScroll: true });
  }

  renderRecentSearches() {
    const { recentSearches } = getState();
    this.searchResults.innerHTML = `
      <div class="recent-heading">
        <h3 class="settings-heading">${escapeHtml(t('recentSearches'))}</h3>
        <button type="button" class="recent-clear">${escapeHtml(t('recentClear'))}</button>
      </div>
      ${recentSearches
        .map((query) => `
          <button type="button" class="surah-row" data-recent>
            <span class="surah-num-badge is-previous"><svg viewBox="0 0 24 24" aria-hidden="true">${HISTORY_ICON}</svg></span>
            <span class="surah-row-info"><div class="surah-row-name"><bdi>${escapeHtml(query)}</bdi></div></span>
          </button>`)
        .join('')}`;
    this.searchResults.querySelectorAll('[data-recent]').forEach((row, i) => {
      row.addEventListener('click', () => {
        this.searchInput.value = recentSearches[i];
        this.searchInput.blur(); // the results matter now, not the keyboard
        addRecentSearch(recentSearches[i]);
        this.renderSearch();
      });
    });
    this.searchResults.querySelector('.recent-clear').addEventListener('click', () => {
      clearRecentSearches();
      this.renderSearch();
    });
  }

  /** Only once a result is opened or Search is pressed, so half-typed words aren't kept. */
  rememberSearch() {
    const query = this.searchInput.value.trim();
    if (query) addRecentSearch(query);
  }

  openBookmarks() {
    this.renderBookmarks();
    this.renderSavedList();
    this.bookmarksModal.querySelector('.modal-body').scrollTop = 0;
    this.openOverlay(this.bookmarksModal);
  }

  initSavedVerseModals() {
    this.savedFilterBar.querySelectorAll('[data-saved-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.savedFilter = btn.dataset.savedFilter;
        this.renderSavedList();
      });
    });
    document.getElementById('btn-note-save').addEventListener('click', () => {
      const { surah, ayah, text } = this.noteVerse;
      const note = this.noteInput.value.trim();
      const isNew = !getSavedVerse(surah, ayah);
      if (isNew && !note) {
        this.noteInput.focus({ preventScroll: true });
        return;
      }
      const question = this.noteQuestion.checked && Boolean(note);
      const stored = isNew
        ? saveVerse({ surah, ayah, text, note, question })
        : updateSavedVerse(surah, ayah, { note, question });
      if (!stored) {
        this.onToast(t('toastSaveFailed'));
        return;
      }
      if (isNew) this.onToast(t('toastVerseSaved'));
      this.noteInput.blur();
      this.closeOverlay(this.noteModal);
      this.renderSavedList();
      this.onSavedChange();
    });
    document.getElementById('btn-note-remove').addEventListener('click', () => {
      this.noteInput.blur();
      if (this.noteInput.value.trim()) this.openUnsaveConfirm(this.noteVerse);
      else this.removeSaved(this.noteVerse);
    });
    this.noteQuestion.addEventListener('change', () => this.syncNotePlaceholder());
    document.getElementById('btn-unsave-confirm').addEventListener('click', () => {
      this.closeOverlay(this.unsaveModal);
      this.removeSaved(this.unsaveTarget);
    });
  }

  removeSaved(verse) {
    if (!this.noteModal.classList.contains('hidden')) this.closeOverlay(this.noteModal);
    this.onUnsaveConfirmed(verse);
    this.renderSavedList();
  }

  syncNotePlaceholder() {
    this.noteInput.placeholder = t(this.noteQuestion.checked ? 'questionPlaceholder' : 'notePlaceholder');
  }

  /** A verse that isn't saved yet is saved with its note. */
  openNote({ surah, ayah, text = '' }) {
    this.noteVerse = { surah, ayah, text };
    const saved = getSavedVerse(surah, ayah);
    this.noteInput.value = saved?.note || '';
    this.noteQuestion.checked = Boolean(saved?.question);
    this.syncNotePlaceholder();
    document.getElementById('note-modal-ref').innerHTML = `${surahNameHtml(getSurahMeta(surah))} ${surah}:${ayah}`;
    document.getElementById('toast').classList.add('hidden'); // its Undo would delete the note too
    this.openOverlay(this.noteModal);
    this.noteInput.focus({ preventScroll: true });
  }

  openUnsaveConfirm(verse) {
    this.unsaveTarget = verse;
    this.openOverlay(this.unsaveModal);
    document.getElementById('btn-unsave-cancel').focus({ preventScroll: true });
  }

  /** Opened by holding a surah's header. The facts show at once, and offline; the introduction is fetched. */
  async openSurahInfo(surah) {
    const meta = getSurahMeta(surah);
    const lang = getState().language === 'ar' ? 'ar' : 'en';
    const facts = [
      ['surahInfoRevealed', formatRevelationType(meta.type)],
      ['surahInfoVerses', meta.v],
      ['surahInfoOrder', REVELATION_ORDER[surah - 1]],
    ];
    document.getElementById('surah-info-title').innerHTML = surahNameHtml(meta);
    document.getElementById('surah-info-meaning').textContent = lang === 'ar' ? '' : meta.tr;
    document.getElementById('surah-info-facts').innerHTML = facts
      .map(([label, value]) => `<div><dt>${escapeHtml(t(label))}</dt><dd>${escapeHtml(value)}</dd></div>`)
      .join('');
    const text = document.getElementById('surah-info-text');
    const source = document.getElementById('surah-info-source');
    text.className = `study-prose surah-info-text${lang === 'ar' ? ' arabic' : ''}`;
    text.innerHTML = `<p class="surah-info-status">${escapeHtml(t('surahInfoLoading'))}</p>`;
    source.classList.add('hidden');
    this.surahInfoModal.classList.remove('is-raised');
    this.surahInfoModal.querySelector('.modal-body').scrollTop = 0;
    this.openOverlay(this.surahInfoModal);

    const request = (this.surahInfoRequest = {});
    let info;
    try {
      info = await fetchSurahInfo(surah, lang);
    } catch {
      info = null;
    }
    if (request !== this.surahInfoRequest) return; // another surah was opened since
    this.resizeSheet(this.surahInfoModal, () => {
      text.innerHTML = info || `<p class="surah-info-status">${escapeHtml(t('surahInfoOffline'))}</p>`;
      source.classList.toggle('hidden', !info);
    });
  }

  /** The highlights of the releases after `seen`, or the latest ones. */
  openWhatsNew(seen = 0) {
    document.getElementById('whats-new-list').innerHTML = buildWhatsNewHtml(seen);
    this.openOverlay(this.whatsNewModal);
    document.getElementById('btn-whats-new-close').focus({ preventScroll: true });
  }

  openSettings(page = 'general') {
    const isOtherPage = page !== this.currentSettingsPage;
    this.syncSettingsUI();
    this.showSettingsPage(page);
    this.openOverlay(this.settingsModal);
    // It cannot be scrolled before it is on screen
    if (isOtherPage) document.getElementById('settings-modal-body').scrollTop = 0;
  }

  /** The feedback form. A `verse` being reported gets a tag above the message. */
  openFeedback(verse) {
    const messageEl = document.getElementById('feedback-message');
    // Verses reported earlier with nothing written about them give way; a draft keeps its verses
    if (!messageEl.value.trim()) this.reportedVerses = [];
    if (verse && !this.reportedVerses.some((v) => v.surah === verse.surah && v.ayah === verse.ayah)) {
      this.reportedVerses.push(verse);
    }
    this.renderReportedVerses();
    this.renderFeedbackDevice();
    this.openOverlay(this.feedbackModal);
    document.getElementById('feedback-status').classList.add('hidden');
    this.feedbackModal.querySelector('.modal-body').scrollTop = 0;
    if (hasTouchKeyboard()) return;
    messageEl.focus({ preventScroll: true });
    messageEl.setSelectionRange(messageEl.value.length, messageEl.value.length);
  }

  /** Lists what the device told about itself, and shows a box for each thing it didn't. */
  renderFeedbackDevice() {
    const device = this.feedbackDevice;
    if (!device) return;
    const examples = {
      version: { iOS: '26.1', iPadOS: '26.1', Android: '16', macOS: '26.1', Windows: '11' }[device.os] || 'Linux',
      model: { iOS: 'iPhone 15 Pro', iPadOS: 'iPad Air', Android: 'Samsung Galaxy S23', macOS: 'MacBook Air' }[device.os] || 'Surface Laptop',
      browser: 'Safari',
    };
    const fields = Object.keys(examples).map((key) => {
      const input = document.getElementById(`feedback-${key}`);
      input.placeholder = t('feedbackExample').replace('{example}', examples[key]);
      input.parentElement.classList.toggle('hidden', Boolean(device[key]));
      return input.parentElement;
    });
    document.querySelector('label[for="feedback-version"]').textContent =
      t('feedbackVersionLabel').replace('{os}', device.os || t('feedbackSystem'));
    document.querySelector('.feedback-device').classList.toggle('hidden', fields.every((el) => el.classList.contains('hidden')));

    const names = { 'iPhone or iPad': t('feedbackPlatformIos'), Other: t('feedbackCatOther') };
    const browser = device.browser
      .replace('Home Screen app', t('feedbackHomeScreenApp'))
      .replace('Android app', t('feedbackAndroidApp'));
    // Android and Windows are already named by their version
    const isNamed = device.version.startsWith(device.platform) || (device.platform === 'Other' && device.version);
    document.getElementById('feedback-detected').innerHTML = [
      isNamed ? '' : names[device.platform] || device.platform, device.model, device.version, browser,
    ].filter(Boolean).map((detail) => `<bdi>${escapeHtml(detail)}</bdi>`).join(' · ');
  }

  /** The tags of the verses being reported, each with a button to remove it. */
  renderReportedVerses() {
    const el = document.getElementById('feedback-verses');
    el.classList.toggle('hidden', this.reportedVerses.length === 0);
    el.innerHTML = this.reportedVerses
      .map((verse, i) => {
        const name = escapeHtml(formatReportedVerse(verse));
        return `
        <span class="feedback-verse"><bdi>${name}</bdi>
          <button type="button" data-remove-verse="${i}" aria-label="${t('feedbackRemoveVerse')} ${name}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </span>`;
      })
      .join('');
  }

  showSettingsPage(pageId = 'general') {
    const valid = ['general', 'study-tabs', 'about', 'translations', 'tafsir', 'customize'];
    const target = valid.includes(pageId) ? pageId : 'general';
    this.currentSettingsPage = target;
    document.querySelectorAll('[data-settings-page]').forEach((el) => {
      el.classList.toggle('hidden', el.dataset.settingsPage !== target);
    });
    if (target === 'customize') this.syncCustomizePage();
    const activePill = target === 'general' || target === 'customize' ? 'general' : target === 'about' ? 'about' : 'study-tabs';
    document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
      const isAct = btn.dataset.settingsTab === activePill;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    const body = document.getElementById('settings-modal-body');
    if (body) body.scrollTop = 0;
  }

  /** Fills the switches and draws copies of the real bars, on a page where a hizb quarter begins. */
  syncCustomizePage() {
    const { bottomBar } = getState();
    document.querySelectorAll('[data-bar-toggle]').forEach((el) => {
      el.checked = bottomBar[el.dataset.barToggle];
    });

    const copy = document.querySelector('#bottom-chrome .bottom-quick-row').cloneNode(true);
    copy.querySelector('[data-bar-text="page"]').textContent = t('pageOfTotal', { page: BAR_PREVIEW_PAGE, total: TOTAL_PAGES });
    copy.querySelector('[data-bar-text="hizb"]').textContent = formatHizbStart(hizbQuarterOnPage(BAR_PREVIEW_PAGE));
    const top = document.querySelector('.chrome-top-inner').cloneNode(true);
    const [surah, juz] = BAR_PREVIEW_META;
    setTopBarSurah(top.querySelector('.nav-pill-surah'), getSurahMeta(surah));
    setTopBarPlace(top.querySelector('.nav-pill-meta'), { juz, page: BAR_PREVIEW_PAGE });
    const preview = document.getElementById('bar-preview');
    preview.replaceChildren(top, copy);
    fitTopBarSurah(top.querySelector('.nav-pill')); // again, as its width is known only once it is on the page
    preview.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  }

  updateSettingsMenuSummaries() {
    const state = getState();
    const transCount = state.translationOrder.filter((b) => b.enabled).length;
    const tafsirCount = state.tafsirOrder.filter((b) => b.enabled).length;

    const subTrans = document.getElementById('ref-sub-translations');
    if (subTrans) {
      subTrans.textContent = transCount > 0 ? t('enabledCount', { count: transCount }) : t('noneEnabledTranslation');
    }
    const subTafsir = document.getElementById('ref-sub-tafsir');
    if (subTafsir) {
      subTafsir.textContent = tafsirCount > 0 ? t('enabledCount', { count: tafsirCount }) : t('noneEnabledTafsir');
    }

    // Show inline toggle switch ONLY when tab is hidden AND 1+ books are enabled
    const transSwitch = document.getElementById('ref-toggle-translations');
    if (transSwitch) {
      const showSwitch = state.hiddenTabs.includes('translation') && transCount > 0;
      transSwitch.classList.toggle('hidden', !showSwitch);
      transSwitch.checked = false;
    }
    const tafsirSwitch = document.getElementById('ref-toggle-tafsir');
    if (tafsirSwitch) {
      const showSwitch = state.hiddenTabs.includes('tafsir') && tafsirCount > 0;
      tafsirSwitch.classList.toggle('hidden', !showSwitch);
      tafsirSwitch.checked = false;
    }
  }

  initNavigationModal() {
    // Modal tab switching
    document.querySelectorAll('[data-nav-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.navTab;
        document.querySelectorAll('[data-nav-tab]').forEach((t) => t.classList.toggle('active', t === tab));
        document.getElementById('nav-panel-surah').classList.toggle('hidden', target !== 'surah');
        document.getElementById('nav-panel-verse').classList.toggle('hidden', target !== 'verse');
        document.getElementById('nav-panel-juz').classList.toggle('hidden', target !== 'juz');
        document.getElementById('nav-panel-page').classList.toggle('hidden', target !== 'page');
        this.scrollNavToPlace();
      });
    });

    // Surah list + live filter
    this.renderSurahList();
    this.surahSearch.addEventListener('input', () => {
      this.renderSurahList();
      if (this.surahSearch.value.trim()) document.getElementById('nav-modal-body').scrollTop = 0;
      else this.scrollNavToPlace();
    });
    this.surahSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.surahSearch.blur();
    });
    // Scrolling the list puts the keyboard away
    this.surahList.addEventListener('touchmove', () => this.surahSearch.blur(), { passive: true });
    this.searchInput.addEventListener('input', () => {
      this.searchResults.scrollTop = 0;
      this.renderSearch();
    });
    this.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeOverlay(this.searchModal);
    });
    document.getElementById('search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.rememberSearch();
      this.searchInput.blur();
    });
    // Scrolling the results puts the keyboard away
    this.searchResults.addEventListener('touchmove', () => this.searchInput.blur(), { passive: true });

    // Juz grid
    this.renderJuzGrid();

    // Verse jump (surah + verse number)
    this.renderVerseJumpSurahs();
    this.verseJumpSurah.addEventListener('change', () => {
      this.verseJumpAyah.value = '1';
      this.syncVerseJump();
    });
    this.verseJumpAyah.addEventListener('input', () => this.syncVerseJump());
    this.verseJumpAyah.addEventListener('focus', () => this.verseJumpAyah.select());
    document.getElementById('verse-jump-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.syncVerseJump()) return;
      this.goToVerse(Number(this.verseJumpSurah.value), Number(this.verseJumpAyah.value));
    });

    // Page jump input
    this.pageJumpInput.addEventListener('input', () => {
      const p = Number(this.pageJumpInput.value);
      if (p >= 1 && p <= TOTAL_PAGES) {
        this.pageJumpPreview.textContent = getPageSummary(p);
      }
    });
    this.pageJumpInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.btnPageJumpGo.click();
    });

    this.btnPageJumpGo.addEventListener('click', () => {
      const p = Math.max(1, Math.min(TOTAL_PAGES, Number(this.pageJumpInput.value) || 1));
      this.closeOverlay(this.navModal);
      this.onNavigate({ page: p });
    });

    document.querySelectorAll('[data-jump-page]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const p = Number(chip.dataset.jumpPage);
        this.closeOverlay(this.navModal);
        this.onNavigate({ page: p });
      });
    });
  }

  renderVerseJumpSurahs() {
    const current = this.verseJumpSurah.value || '1';
    this.verseJumpSurah.innerHTML = SURAHS.map(
      (s) => `<option value="${s.n}">${s.n}. ${escapeHtml(formatSurahName(s))}</option>`
    ).join('');
    this.verseJumpSurah.value = current;
    this.syncVerseJump();
  }

  /** Updates the verse limit and hint for the chosen surah; returns whether the verse exists. */
  syncVerseJump() {
    const { v: count } = getSurahMeta(Number(this.verseJumpSurah.value) || 1);
    const ayah = Number(this.verseJumpAyah.value);
    const valid = Number.isInteger(ayah) && ayah >= 1 && ayah <= count;
    this.verseJumpAyah.max = String(count);
    this.verseJumpMeta.textContent = t(valid ? 'verseJumpRange' : 'verseJumpInvalid', { count });
    this.verseJumpMeta.classList.toggle('is-error', !valid);
    this.btnVerseJumpGo.disabled = !valid;
    return valid;
  }

  goToVerse(surah, ayah) {
    [this.navModal, this.bookmarksModal, this.searchModal].forEach((modal) => {
      if (modal.classList.contains('open')) this.closeOverlay(modal);
    });
    this.onNavigate({ page: pageOfVerse(surah, ayah), surah, ayah });
  }

  renderJuzGrid() {
    const { surah, ayah } = this.navPlace || {};
    const current = surah && JUZ_LIST.filter((j) => j.s < surah || (j.s === surah && j.a <= ayah)).pop();
    this.juzGrid.innerHTML = JUZ_LIST.map((j) => {
      const meta = getSurahMeta(j.s);
      return `
      <button type="button" class="juz-card" data-juz-page="${j.p}" data-juz-surah="${j.s}" data-juz-ayah="${j.a}"${j === current ? ' aria-current="true"' : ''}>
        <div class="juz-card-num">${escapeHtml(t('juzLabel', { juz: j.j }))}</div>
        <div class="juz-card-sub">${escapeHtml(formatSurahName(meta))} ${j.s}:${j.a}</div>
        <div class="juz-card-page">${escapeHtml(t('pageLabel', { page: j.p }))}</div>
      </button>
    `;
    }).join('');
    this.juzGrid.querySelectorAll('.juz-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.closeOverlay(this.navModal);
        this.onNavigate({
          page: Number(card.dataset.juzPage),
          surah: Number(card.dataset.juzSurah),
          ayah: Number(card.dataset.juzAyah),
        });
      });
    });
  }

  /** The one bookmark, then where it was before, in case it was moved by mistake; tapping one of those puts it back there. */
  renderBookmarks() {
    const { bookmark, previousBookmarks } = getState();
    const row = ({ surah, ayah, updatedAt }, badgeClass, icon) => `
          <button type="button" class="surah-row">
            <span class="surah-num-badge ${badgeClass}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></span>
            <span class="surah-row-info">
              <div class="surah-row-name">${surahNameHtml(getSurahMeta(surah))} <bdi>${surah}:${ayah}</bdi></div>
              <div class="surah-row-sub">${escapeHtml(formatDay(updatedAt))}</div>
            </span>
          </button>`;
    const bindRows = (list, places, onPick) => list.querySelectorAll('button').forEach((btn, i) => {
      btn.addEventListener('click', () => onPick(places[i]));
    });

    const current = document.getElementById('bookmark-current');
    // A new reader's bookmark has no date: it was never placed
    current.innerHTML = bookmark.updatedAt
      ? row(bookmark, 'is-bookmark', '<path d="M6 3a2 2 0 0 0-2 2v16l8-4 8 4V5a2 2 0 0 0-2-2H6z" fill="currentColor"/>')
      : `<div class="empty-state">${escapeHtml(t('bookmarksEmpty'))}</div>`;
    bindRows(current, [bookmark], ({ surah, ayah }) => this.goToVerse(surah, ayah));

    document.getElementById('bookmark-previous').classList.toggle('hidden', !previousBookmarks.length);
    const previous = document.getElementById('bookmark-previous-list');
    previous.innerHTML = previousBookmarks
      .map((place) => row(place, 'is-previous', HISTORY_ICON))
      .join('');
    bindRows(previous, previousBookmarks, ({ surah, ayah }) => {
      this.onMoveBookmark({ surah, ayah });
      this.goToVerse(surah, ayah);
    });
  }

  renderSavedList() {
    const allSaved = getState().savedVerses;
    const hasQuestions = allSaved.some((v) => v.question);
    if (!hasQuestions) this.savedFilter = 'all';
    const savedVerses = this.savedFilter === 'questions' ? allSaved.filter((v) => v.question) : allSaved;
    this.savedFilterBar.classList.toggle('hidden', !hasQuestions);
    this.savedFilterBar.querySelectorAll('[data-saved-filter]').forEach((btn) => {
      const isActive = btn.dataset.savedFilter === this.savedFilter;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
    if (!isQuranTextReady()) {
      this.savedList.innerHTML = '';
      loadQuranText().then((isReady) => {
        if (isReady) this.renderSavedList();
        else this.savedList.innerHTML = `<div class="empty-state">${escapeHtml(t('toastFontError'))}</div>`;
      });
      return;
    }
    this.savedList.innerHTML = savedVerses.length
      ? savedVerses
          .map(
            ({ surah, ayah, note, question }) => `
          <div class="saved-item">
          <button type="button" class="surah-row saved-row" data-saved="${surah}:${ayah}">
            <span class="surah-num-badge surah-num-badge-verse">${surah}:${ayah}</span>
            <span class="surah-row-info">
              <div class="surah-row-name"><span>${surahNameHtml(getSurahMeta(surah))}</span>${question ? questionLabel() : ''}</div>
              <div class="saved-row-text" dir="rtl" lang="ar">${quranVerseHtml({ surah, ayah })}</div>
              ${note ? `<div class="saved-row-note" dir="auto">${escapeHtml(note)}</div>` : ''}
            </span>
          </button>
          <div class="saved-actions">
          <button type="button" class="saved-action" data-saved-edit aria-label="${escapeHtml(`${t(note ? 'editNote' : 'addNote')}: ${surah}:${ayah}`)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 4.5l3 3L8 19l-4 1 1-4z"/><path d="M14 7l3 3"/></svg>
          </button>
          <button type="button" class="saved-action" data-saved-delete aria-label="${escapeHtml(`${t('unsaveVerse')}: ${surah}:${ayah}`)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5"/><path d="M14 11v5"/></svg>
          </button>
          </div>
          </div>`
          )
          .join('')
      : `<div class="empty-state">${escapeHtml(t('savedEmpty'))}</div>`;

    this.savedList.querySelectorAll('[data-saved-edit]').forEach((btn, i) => {
      btn.addEventListener('click', () => this.openNote(savedVerses[i]));
    });
    this.savedList.querySelectorAll('[data-saved-delete]').forEach((btn, i) => {
      btn.addEventListener('click', () => {
        const { surah, ayah, note } = savedVerses[i];
        if (note) this.openUnsaveConfirm({ surah, ayah });
        else this.removeSaved({ surah, ayah });
      });
    });
    this.savedList.querySelectorAll('[data-saved]').forEach((row, i) => {
      const { surah, ayah, text } = savedVerses[i];
      row.addEventListener('click', () => this.goToVerse(surah, ayah));
      if (text) return;
      // Saved before its text had loaded
      fetchVerse(surah, ayah)
        .then((verse) => {
          const loaded = stripLeadingBismillah(verse.text, surah, ayah);
          updateSavedVerse(surah, ayah, { text: loaded });
        })
        .catch(() => {});
    });
  }

  /** Every surah, or those matching the box above the list; "2:255" finds a verse. */
  renderSurahList() {
    const query = this.surahSearch.value.trim();
    const rows = query
      ? matchVerses(query).map(({ surah, ayah }) => verseRow(surah.n, ayah, `<div class="surah-row-sub">${escapeHtml(t('verseJumpRow', { ayah }))}</div>`)).join('')
        || matchSurahs(query).map((s) => pinnableSurahRow(s, this.navPlace)).join('')
      : SURAHS.map((s) => pinnableSurahRow(s, this.navPlace)).join('');
    this.surahList.innerHTML = rows || `<div class="empty-state" role="status">${escapeHtml(t('noSurahMatch', { query }))}</div>`;
    this.bindResultRows(this.surahList);
    this.surahList.querySelectorAll('[data-surah-pin]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleSurahPin(btn));
    });
    this.renderPinnedSurahs();
  }

  /** Buttons for the pinned surahs, above the list. While searching, only the results show. */
  renderPinnedSurahs() {
    const { pinnedSurahs } = getState();
    this.pinnedSurahs.classList.toggle('hidden', !pinnedSurahs.length || Boolean(this.surahSearch.value.trim()));
    this.pinnedSurahsRow.innerHTML = pinnedSurahs
      .map((n) => `<button type="button" class="quick-page-chip" data-go="${n}:1">${escapeHtml(formatSurahName(getSurahMeta(n)))}</button>`)
      .join('');
    this.pinnedSurahsRow.querySelectorAll('[data-go]').forEach((btn) => {
      btn.addEventListener('click', () => this.goToVerse(Number(btn.dataset.go.split(':')[0]), 1));
    });
  }

  toggleSurahPin(btn) {
    const scroller = this.surahList.closest('.modal-body');
    const before = btn.getBoundingClientRect().top;
    const isPinned = toggleSurahPin(Number(btn.dataset.surahPin));
    btn.setAttribute('aria-pressed', String(isPinned));
    this.renderPinnedSurahs();
    // The first pin adds the buttons above the list; the rows on screen stay where they are
    if (scroller.scrollTop > 0) scroller.scrollTop += btn.getBoundingClientRect().top - before;
    if (isPinned) {
      this.pinnedSurahsRow.scrollLeft = this.pinnedSurahsRow.scrollWidth * (isRtl() ? -1 : 1); // the new one is last
      this.onToast(t('toastReciterPinned'));
    }
  }

  /** Surahs and verses found by name or number, then verses containing the Arabic words. */
  async renderSearch() {
    const query = this.searchInput.value.trim();
    const request = (this.searchRequest = {});
    const status = (key, params) => `<div class="empty-state" role="status">${escapeHtml(t(key, params))}</div>`;
    if (!query) {
      if (getState().recentSearches.length) this.renderRecentSearches();
      else this.searchResults.innerHTML = status('searchHint');
      return;
    }
    const isArabic = /[\u0621-\u064A\u0671]/.test(query);
    const refs = matchVerses(query);
    const surahs = matchSurahs(query).slice(0, isArabic ? 5 : undefined);
    const named = refs.map(({ surah, ayah }) => verseRow(surah.n, ayah, `<div class="surah-row-sub">${escapeHtml(t('verseJumpRow', { ayah }))}</div>`)).join('')
      + surahs.map(surahRow).join('');
    const show = (html) => {
      this.searchResults.innerHTML = html;
      this.bindResultRows(this.searchResults);
    };
    if (!isArabic) {
      show(named || status('searchArabicOnly'));
      return;
    }
    // One letter would match nearly every verse
    if (refs.length || normalizeArabic(query).length < 2) {
      show(named || status('searchHint'));
      return;
    }

    const loading = setTimeout(() => show(named + status('searchLoading')), 150);
    let verses;
    try {
      verses = await searchVerses(query);
    } catch {
      verses = null;
    }
    clearTimeout(loading);
    if (request !== this.searchRequest) return; // something else was typed since
    if (!verses) {
      show(named + status('searchOffline'));
      return;
    }
    if (!verses.length) {
      show(named || status('searchNone', { query }));
      return;
    }
    show(`${named}<h3 class="settings-heading search-count" role="status">${escapeHtml(t(verses.length === 1 ? 'searchCountOne' : 'searchCount', { count: verses.length }))}</h3>`);
    this.appendSearchVerses(verses, 0);
  }

  /** A part at a time: a common word is in thousands of verses. */
  appendSearchVerses(verses, from) {
    const batch = document.createElement('div');
    batch.innerHTML = verses
      .slice(from, from + SEARCH_BATCH)
      .map(({ surah, ayah, words, hits }) => {
        const start = Math.max(0, Math.min(...hits) - 2);
        const text = words
          .map((word, i) => (hits.has(i) ? `<mark class="search-hit">${escapeHtml(word)}</mark>` : escapeHtml(word)))
          .slice(start)
          .join(' ');
        return verseRow(surah, ayah, `<div class="saved-row-text" dir="rtl" lang="ar">${start ? '… ' : ''}${text}</div>`);
      })
      .join('');
    this.bindResultRows(batch);
    this.searchResults.append(batch);
    if (from + SEARCH_BATCH >= verses.length) return;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'secondary-btn search-more';
    more.textContent = t('searchMore');
    more.addEventListener('click', () => {
      more.remove();
      this.appendSearchVerses(verses, from + SEARCH_BATCH);
    });
    this.searchResults.append(more);
  }

  bindResultRows(root) {
    root.querySelectorAll('[data-go]').forEach((row) => {
      const [surah, ayah] = row.dataset.go.split(':').map(Number);
      row.addEventListener('click', () => {
        if (root !== this.surahList) this.rememberSearch();
        this.goToVerse(surah, ayah);
      });
    });
  }

  initSettingsModal() {
    // Pill-based tab navigation inside Settings
    document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.showSettingsPage(btn.dataset.settingsTab);
      });
    });

    // Sub-view navigation inside Study Tabs -> Add a Reference Card
    const settingsBody = document.getElementById('settings-modal-body');
    let leftAt = 0; // going back returns to where the sub-view was opened from
    document.querySelectorAll('[data-settings-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        leftAt = settingsBody.scrollTop;
        this.showSettingsPage(btn.dataset.settingsSub);
      });
    });
    document.querySelectorAll('[data-settings-back]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.showSettingsPage(btn.dataset.settingsBack || 'study-tabs');
        settingsBody.scrollTop = leftAt;
      });
    });
    const backButton = () => document.querySelector('.settings-page:not(.hidden) [data-settings-back]');
    // Android has its own back gesture there (initBack in android.js)
    if (!document.documentElement.classList.contains('is-android')) {
      attachEdgeSwipeBack(
        document.querySelector('#settings-modal .modal-card'),
        () => backButton()?.closest('.settings-page'),
        () => backButton()?.click()
      );
    }

    document.querySelectorAll('[data-bar-toggle]').forEach((el) => {
      el.addEventListener('change', () => {
        setBottomBarItem(el.dataset.barToggle, el.checked);
        this.onSettingsChange('bottomBar');
        this.syncCustomizePage();
      });
    });
    document.getElementById('btn-reset-bar')?.addEventListener('click', () => {
      resetBottomBar();
      this.syncCustomizePage();
      this.onSettingsChange('bottomBar');
      this.onToast(t('toastBarReset'));
    });

    // Inline restore switches for hidden Translations / Tafsir Books (only visible when 1+ books enabled)
    document.getElementById('ref-toggle-translations')?.addEventListener('change', (e) => {
      if (!e.target.checked) return;
      if (setTabVisibility('translation', true)) {
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tabOrder');
      } else {
        e.target.checked = false;
      }
    });
    document.getElementById('ref-toggle-tafsir')?.addEventListener('change', (e) => {
      if (!e.target.checked) return;
      if (setTabVisibility('tafsir', true)) {
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tabOrder');
      } else {
        e.target.checked = false;
      }
    });

    // Reset study tabs to default order (all visible)
    document.getElementById('btn-reset-tabs')?.addEventListener('click', () => {
      resetTabsToDefault();
      this.renderTabOrderList();
      this.updateSettingsMenuSummaries();
      this.onSettingsChange('tabOrder');
      this.onToast(t('toastTabsReset'));
    });

    // Language toggle (English / Arabic)
    document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.langChoice;
        if (nextLang === getState().language) return;
        setLanguage(nextLang);
        adaptToLanguageSwitch(nextLang);
        applyLanguageToDocument();
        applyTheme();
        const fbStatus = document.getElementById('feedback-status');
        if (fbStatus) {
          fbStatus.classList.add('hidden');
          fbStatus.textContent = '';
        }
        this.renderSurahList();
        this.renderVerseJumpSurahs();
        this.renderJuzGrid();
        this.populateShareRangeSurahs();
        this.populateAudioRangeSurahs();
        this.renderAudioReciterList();
        if (this.bookmarksModal.classList.contains('open')) {
          this.renderBookmarks();
          this.renderSavedList();
        }
        this.pageJumpPreview.textContent = getPageSummary(Number(this.pageJumpInput.value) || 1);
        this.syncSettingsUI();
        this.onSettingsChange('language');
      });
    });

    // Advanced: saved verses and notes as a file
    document.getElementById('btn-export-saved').addEventListener('click', () => this.exportSaved());
    document.getElementById('btn-reset-app-export').addEventListener('click', () => this.exportSaved());
    const importInput = document.getElementById('import-saved-file');
    document.getElementById('btn-import-saved').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files[0];
      if (!file) return;
      const result = importSavedVerses(await file.text().catch(() => ''));
      importInput.value = ''; // so the same file can be chosen again
      if (result.error) {
        this.onToast(t(result.error === 'full' ? 'toastSaveFailed' : 'toastImportInvalid'));
        return;
      }
      this.syncSavedTransfer();
      this.onSavedChange();
      this.onToast(t('toastImported', { count: result.added }));
    });

    const understood = document.getElementById('delete-saved-understood');
    const confirmDeleteBtn = document.getElementById('btn-delete-saved-confirm');
    understood.addEventListener('change', () => {
      confirmDeleteBtn.disabled = !understood.checked;
    });
    document.getElementById('btn-delete-saved').addEventListener('click', () => {
      understood.checked = false;
      confirmDeleteBtn.disabled = true;
      this.openOverlay(this.deleteSavedModal);
      document.getElementById('btn-delete-saved-cancel').focus({ preventScroll: true });
    });
    confirmDeleteBtn.addEventListener('click', () => {
      const deleted = deleteAllSavedVerses();
      this.closeOverlay(this.deleteSavedModal);
      this.syncSavedTransfer();
      this.onSavedChange();
      this.onToast(t(deleted ? 'toastSavedDeleted' : 'toastSaveFailed'));
    });

    // Advanced: erase everything after a warning
    document.getElementById('btn-reset-app').addEventListener('click', () => {
      this.openOverlay(this.resetAppModal);
      document.getElementById('btn-reset-app-cancel').focus({ preventScroll: true });
    });
    const confirmResetBtn = document.getElementById('btn-reset-app-confirm');
    confirmResetBtn.addEventListener('click', async () => {
      confirmResetBtn.disabled = true;
      await eraseSavedData();
      window.location.reload();
    });

    // About -> Feedback form (submits to Google Forms /formResponse)
    this.initFeedbackForm();

    document.querySelectorAll('[data-open-fonts]').forEach((btn) => {
      btn.addEventListener('click', () => this.openOverlay(this.fontModal));
    });
    document.getElementById('btn-reader-translation').addEventListener('click', () => {
      this.renderReaderTranslations();
      this.openOverlay(this.translationModal);
      this.translationModal.querySelector('.active').scrollIntoView({ block: 'nearest' });
    });
    document.getElementById('reader-translation-list').addEventListener('click', (e) => {
      const id = e.target.closest('[data-reader-translation]')?.dataset.readerTranslation;
      if (!id) return;
      this.closeOverlay(this.translationModal);
      if (id === getReaderTranslation().id) return;
      setReaderTranslation(id);
      this.syncSettingsUI();
      this.onSettingsChange('translationOrder');
    });
    document.querySelectorAll('[data-arabic-font]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const font = (this.pickedFont = btn.dataset.arabicFont);
        const hasLoaded = await loadQuranFont(font);
        if (this.pickedFont !== font) return; // another was picked meanwhile
        if (!hasLoaded) {
          this.onToast(t('toastFontError'));
          return;
        }
        this.closeOverlay(this.fontModal);
        if (font === getState().arabicFont) return;
        setArabicFont(font);
        this.syncSettingsUI();
        this.onSettingsChange('arabicFont');
      });
    });

    // Tajweed Color Coding toggle & Reference Sheet trigger
    document.querySelectorAll('[data-tajweed-toggle]').forEach((input) => {
      input.addEventListener('change', () => {
        setTajweedEnabled(input.checked);
        this.syncSettingsUI();
        this.onSettingsChange('tajweed');
      });
    });
    document.getElementById('btn-open-tajweed-guide')?.addEventListener('click', () => {
      this.openTajweedGuide();
    });

    // Reading Mode buttons
    document.querySelectorAll('[data-setting-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.settingMode;
        this.onModeChange(mode);
        this.syncSettingsUI();
      });
    });

    document.querySelectorAll('[data-double-tap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setDoubleTap(btn.dataset.doubleTap);
        this.syncSettingsUI();
      });
    });
    document.getElementById('toggle-whats-new').addEventListener('change', (e) => setShowWhatsNew(e.target.checked));
    document.getElementById('btn-whats-new').addEventListener('click', () => this.openWhatsNew());

    // Continuous Scroll's option, in Settings and the layout menu
    document.querySelectorAll('[data-one-surah]').forEach((toggle) => {
      toggle.addEventListener('change', () => {
        setOneSurah(toggle.checked);
        this.syncSettingsUI();
        this.onSettingsChange('oneSurah');
      });
    });

    // Translation Mode options, in Settings and the layout menu
    document.querySelectorAll('[data-translation-part]').forEach((toggle) => {
      toggle.addEventListener('change', () => {
        setTranslationView({ [toggle.dataset.translationPart]: toggle.checked });
        this.syncSettingsUI();
        this.onSettingsChange('translationView');
      });
    });

    // Typography sliders
    this.bindTextSize('quran', 'quranFontSize');
    this.bindTextSize('study', 'studyFontSize');

    // Theme. While dark mode is automatic, Light and Sepia choose the daytime look; Dark turns automatic off
    const chooseTheme = (prefs) => {
      updateThemePrefs({ ...prefs, overrideTheme: null, overrideUntil: null });
      applyTheme();
      this.syncSettingsUI();
    };
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.themeChoice;
        const isDaytime = isAutoDark() && choice !== 'dark';
        chooseTheme(isDaytime ? { preferredLightTheme: choice } : { mode: choice });
      });
    });
    document.querySelectorAll('[data-auto-dark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.autoDark;
        // Turned off, it keeps the look on screen
        if (choice !== 'off') chooseTheme({ mode: choice });
        else if (isAutoDark()) chooseTheme({ mode: resolveTheme() });
      });
    });

    document.getElementById('btn-clear-override').addEventListener('click', () => {
      clearThemeOverride();
      this.syncSettingsUI();
      this.onToast(t('toastResumedSchedule'));
    });

    // Auto schedule controls
    document.querySelectorAll('[data-auto-method]').forEach((btn) => {
      btn.addEventListener('click', () => {
        updateThemePrefs({ autoMethod: btn.dataset.autoMethod, overrideTheme: null, overrideUntil: null });
        applyTheme();
        this.syncSettingsUI();
      });
    });

    document.getElementById('input-dark-start').addEventListener('change', (e) => {
      updateThemePrefs({ darkStart: e.target.value, overrideTheme: null, overrideUntil: null });
      applyTheme();
      this.syncSettingsUI();
    });
    document.getElementById('input-light-start').addEventListener('change', (e) => {
      updateThemePrefs({ lightStart: e.target.value, overrideTheme: null, overrideUntil: null });
      applyTheme();
      this.syncSettingsUI();
    });

    const latIn = document.getElementById('input-lat');
    const lngIn = document.getElementById('input-lng');
    const onCoordChange = () => {
      const lat = latIn.value === '' ? null : Number(latIn.value);
      const lng = lngIn.value === '' ? null : Number(lngIn.value);
      updateThemePrefs({ lat, lng, overrideTheme: null, overrideUntil: null });
      applyTheme();
      this.syncSettingsUI();
    };
    latIn.addEventListener('change', onCoordChange);
    lngIn.addEventListener('change', onCoordChange);

    document.getElementById('btn-use-location').addEventListener('click', () => {
      const status = document.getElementById('solar-status');
      if (!navigator.geolocation) {
        this.solarStatusKey = 'solarUnavailable';
        status.textContent = t(this.solarStatusKey);
        return;
      }
      this.solarStatusKey = 'solarDetecting';
      status.textContent = t(this.solarStatusKey);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(2));
          const lng = Number(pos.coords.longitude.toFixed(2));
          updateThemePrefs({ lat, lng, overrideTheme: null, overrideUntil: null });
          latIn.value = String(lat);
          lngIn.value = String(lng);
          this.solarStatusKey = 'solarSaved';
          status.textContent = t(this.solarStatusKey);
          applyTheme();
          this.syncSettingsUI();
        },
        () => {
          this.solarStatusKey = 'solarDenied';
          status.textContent = t(this.solarStatusKey);
        },
        { timeout: 8000 }
      );
    });
  }

  /** On iPhone the file goes to the share menu; elsewhere it downloads. */
  async exportSaved() {
    const now = new Date();
    const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    const file = new File([exportSavedVerses()], `safa-quran-notes-${date}.json`, { type: 'application/json' });
    if (!isIosDevice()) {
      downloadFile(file);
    } else {
      const result = await shareAudioFileOrDownload({ file, allowDownloadFallback: false });
      if (result === 'cancelled') return;
      if (result === 'needs-tap') {
        this.onToast(t('toastExportFailed'));
        return;
      }
    }
    this.onToast(t('toastExported'));
  }

  /** Nothing to export or delete until a verse is saved. */
  syncSavedTransfer() {
    const isEmpty = !getState().savedVerses.length;
    document.getElementById('btn-export-saved').disabled = isEmpty;
    document.getElementById('btn-delete-saved').disabled = isEmpty;
    document.getElementById('btn-reset-app-export').classList.toggle('hidden', isEmpty);
  }

  /** A text size has a slider in Settings and one in the layout menu, where the text resizes in view. */
  bindTextSize(name, setting) {
    const inSettings = document.getElementById(`slider-${name}-size`);
    const inMenu = document.getElementById(`menu-slider-${name}-size`);
    let keepPlace = null;
    const setSize = (val) => {
      setTypography({ [setting]: val });
      document.documentElement.style.setProperty(`--${name}-font-size`, `${val}px`);
      document.getElementById(`val-${name}-size`).textContent = t('sizePx', { size: val });
      for (const slider of [inSettings, inMenu]) slider.value = String(val);
    };
    for (const slider of [inSettings, inMenu]) {
      slider.addEventListener('input', () => {
        if (slider === inMenu) keepPlace ??= this.onHoldPlace();
        setSize(Number(slider.value));
        keepPlace?.();
      });
      slider.addEventListener('change', () => { keepPlace = null; });
    }
    // Study Mode's menu has − and + for the study text
    const steps = document.querySelectorAll(`[data-${name}-size-step]`);
    const syncSteps = () => {
      const size = getState()[setting];
      steps.forEach((btn) => {
        btn.disabled = size === Number(Number(btn.getAttribute(`data-${name}-size-step`)) < 0 ? inMenu.min : inMenu.max);
      });
    };
    steps.forEach((btn) => btn.addEventListener('click', () => {
      const keep = this.onHoldPlace();
      setSize(getState()[setting] + Number(btn.getAttribute(`data-${name}-size-step`)));
      keep();
      syncSteps();
    }));
    if (steps.length) document.getElementById('btn-sheet-more').addEventListener('click', syncSteps);
  }

  syncSettingsUI() {
    const state = getState();
    this.syncSavedTransfer();
    document.querySelectorAll('[data-lang-choice]').forEach((b) => {
      b.classList.toggle('active', b.dataset.langChoice === state.language);
    });
    document.querySelectorAll('[data-double-tap]').forEach((b) => {
      const isActive = b.dataset.doubleTap === state.doubleTap;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', String(isActive));
    });
    document.querySelectorAll('[data-setting-mode]').forEach((b) => {
      const isActive = b.dataset.settingMode === getReadingMode();
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', String(isActive));
    });
    document.getElementById('toggle-whats-new').checked = state.showWhatsNew;
    document.querySelectorAll('[data-one-surah]').forEach((toggle) => {
      toggle.checked = state.oneSurah;
    });
    document.querySelectorAll('[data-translation-part]').forEach((toggle) => {
      toggle.checked = state.translationView[toggle.dataset.translationPart];
    });

    document.getElementById('slider-quran-size').value = String(state.quranFontSize);
    document.getElementById('val-quran-size').textContent = t('sizePx', { size: state.quranFontSize });
    // One-screen Mushaf View sizes its own text, so the slider would do nothing there
    const isPageView = getReadingMode() === 'page';
    for (const id of ['val-quran-size', 'quran-size-row', 'preview-arabic']) {
      document.getElementById(id).classList.toggle('hidden', isPageView);
    }
    document.getElementById('quran-size-note').classList.toggle('hidden', !isPageView);
    document.getElementById('slider-study-size').value = String(state.studyFontSize);
    document.getElementById('val-study-size').textContent = t('sizePx', { size: state.studyFontSize });

    // The layout menu shows only the options for text on screen
    const isTranslation = getReadingMode() === 'translation';
    document.getElementById('menu-slider-quran-size').value = String(state.quranFontSize);
    document.getElementById('menu-slider-study-size').value = String(state.studyFontSize);
    const isArabicShown = !isTranslation || state.translationView.arabic;
    document.getElementById('menu-more-arabic').classList.toggle('hidden', !isArabicShown);
    document.getElementById('menu-tajweed').classList.toggle('hidden', !isArabicShown);
    document.getElementById('btn-reader-translation').classList.toggle('hidden', !isTranslation);
    document.getElementById('val-reader-translation').textContent = getReaderTranslation().name;
    document.getElementById('menu-quran-size').classList.toggle('hidden', !isArabicShown);
    document.getElementById('menu-study-size').classList.toggle('hidden', !isTranslation);

    // Tajweed colors toggle and the color key above the bottom bar
    const tjEnabled = showsTajweed();
    const hasTajweed = state.arabicFont !== 'indopak';
    document.querySelectorAll('[data-tajweed-toggle]').forEach((input) => {
      input.checked = tjEnabled;
      input.disabled = !hasTajweed;
    });
    document.querySelectorAll('[data-tajweed-unavailable]').forEach((el) => el.classList.toggle('hidden', hasTajweed));
    document.getElementById('tajweed-desc').classList.toggle('hidden', !hasTajweed);
    document.querySelectorAll('[data-arabic-font]').forEach((b) => {
      const isActive = b.dataset.arabicFont === state.arabicFont;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-checked', String(isActive));
    });
    const fontName = t({ madinah: 'fontMadinah', bold: 'fontMadinahBold', indopak: 'fontIndopak' }[state.arabicFont]);
    document.querySelectorAll('[data-arabic-font-name]').forEach((el) => { el.textContent = fontName; });
    loadQuranText().then((isReady) => {
      if (isReady) document.getElementById('preview-arabic').innerHTML = quranVerseHtml({ surah: 1, ayah: 1 });
    });
    document.body.classList.toggle('tajweed-enabled', tjEnabled);
    document.getElementById('tajweed-mini-legend')?.classList.toggle('hidden', !tjEnabled);
    this.renderTajweedLegend();

    // Theme controls
    const isAuto = isAutoDark();
    const { mode } = state.theme;
    document.querySelectorAll('[data-theme-choice]').forEach((b) => {
      const isActive = b.dataset.themeChoice === (isAuto ? getPreferredLightTheme() : mode);
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', String(isActive));
    });
    document.querySelectorAll('[data-auto-dark]').forEach((b) => {
      const isActive = b.dataset.autoDark === (isAuto ? mode : 'off');
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', String(isActive));
    });
    // With custom times, the summary under them says the same
    const showsHint = isAuto && !(mode === 'auto' && state.theme.autoMethod === 'custom');
    const autoHint = document.getElementById('auto-dark-hint');
    autoHint.classList.toggle('hidden', !showsHint);
    autoHint.textContent = showsHint
      ? t(mode === 'system' ? 'autoDarkSystemHint' : 'autoDarkTimeHint', { theme: formatThemeName(getPreferredLightTheme()) })
      : '';
    const ovBanner = document.getElementById('theme-override-banner');
    ovBanner.classList.toggle('hidden', !state.theme.overrideTheme);
    if (state.theme.overrideTheme) {
      const ovThemeName = formatThemeName(state.theme.overrideTheme);
      document.getElementById('theme-override-text').textContent =
        state.theme.mode === 'auto'
          ? t('overrideAutoText', { theme: ovThemeName })
          : t('overrideManualText', { theme: ovThemeName });
    }

    const autoPanel = document.getElementById('auto-schedule-panel');
    autoPanel.classList.toggle('hidden', state.theme.mode !== 'auto');
    document.querySelectorAll('[data-auto-method]').forEach((b) => {
      b.classList.toggle('active', b.dataset.autoMethod === state.theme.autoMethod);
    });
    document.getElementById('auto-custom-fields').classList.toggle('hidden', state.theme.autoMethod !== 'custom');
    document.getElementById('auto-solar-fields').classList.toggle('hidden', state.theme.autoMethod !== 'solar');
    document.getElementById('input-dark-start').value = state.theme.darkStart || '19:00';
    document.getElementById('input-light-start').value = state.theme.lightStart || '06:30';
    document.getElementById('input-lat').value = state.theme.lat ?? '';
    document.getElementById('input-lng').value = state.theme.lng ?? '';
    document.getElementById('solar-status').textContent = t(this.solarStatusKey || 'solarLocal');
    document.getElementById('schedule-summary').textContent = getScheduleSummary();
    if (this.currentSettingsPage === 'customize') this.syncCustomizePage();
    this.updateSettingsMenuSummaries();

    this.renderTabOrderList();
    this.renderTranslationsList();
    this.renderTafsirStackList();
  }

  dragHandleMarkup() {
    return `<button type="button" class="drag-handle" aria-label="${escapeHtml(t('ariaDragHandle'))}" title="${escapeHtml(t('ariaDragHandle'))}">
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <circle cx="5.5" cy="3.5" r="1.3"/><circle cx="10.5" cy="3.5" r="1.3"/>
        <circle cx="5.5" cy="8" r="1.3"/><circle cx="10.5" cy="8" r="1.3"/>
        <circle cx="5.5" cy="12.5" r="1.3"/><circle cx="10.5" cy="12.5" r="1.3"/>
      </svg>
    </button>`;
  }

  renderTabOrderList() {
    const container = document.getElementById('tab-order-list');
    const hiddenList = document.getElementById('hidden-tabs-list');

    const visible = getVisibleTabs().map(formatTab);
    const hidden = getHiddenTabs().map(formatTab);
    const isOnlyOne = visible.length <= 1;

    // Active (visible) tabs: [ ⋮⋮ ] drag handle on left, Title/Desc middle, [ switch ] on right
    container.innerHTML = visible
      .map(
        (tItem, idx) => `
        <div class="reorder-item" data-drag-id="${tItem.id}">
          ${this.dragHandleMarkup()}
          <div class="reorder-info">
            <div class="reorder-title">${escapeHtml(tItem.label)}${idx === 0 ? ` <span class="lang-badge">${escapeHtml(t('defaultBadge'))}</span>` : ''}</div>
            <div class="reorder-sub">${escapeHtml(tItem.description)}</div>
          </div>
          <input type="checkbox" class="ios-switch" data-tab-toggle="${tItem.id}" checked ${isOnlyOne ? 'disabled' : ''} aria-label="${escapeHtml(t('ariaHideTab', { name: tItem.label }))}" />
        </div>
      `
      )
      .join('');

    container.querySelectorAll('[data-tab-toggle]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const ok = setTabVisibility(cb.dataset.tabToggle, cb.checked);
        if (!ok) {
          cb.checked = true;
          this.onToast(t('toastMinOneTab'));
          return;
        }
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tabOrder');
      });
    });

    if (this.detachTabDrag) this.detachTabDrag();
    this.detachTabDrag = attachVerticalDragReorder(container, {
      onReorder: (newIds) => {
        setVisibleTabOrder(newIds);
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tabOrder');
      },
    });

    // Hidden standalone tabs appear inside "Add a Reference"
    // (Translation & Tafsir Books never duplicate here; they use their single category row below)
    const standaloneHidden = hidden.filter((tItem) => tItem.id !== 'translation' && tItem.id !== 'tafsir');
    if (hiddenList) {
      hiddenList.classList.toggle('hidden', standaloneHidden.length === 0);
      hiddenList.innerHTML = standaloneHidden
        .map(
          (tItem) => `
          <div class="reorder-item disabled-item">
            <div class="reorder-info">
              <div class="reorder-title">${escapeHtml(tItem.label)}</div>
              <div class="reorder-sub">${escapeHtml(tItem.description)}</div>
            </div>
            <input type="checkbox" class="ios-switch" data-tab-show="${tItem.id}" aria-label="${escapeHtml(t('ariaShowTab', { name: tItem.label }))}" />
          </div>
        `
        )
        .join('');

      hiddenList.querySelectorAll('[data-tab-show]').forEach((cb) => {
        cb.addEventListener('change', () => {
          if (!cb.checked) return;
          setTabVisibility(cb.dataset.tabShow, true);
          this.renderTabOrderList();
          this.updateSettingsMenuSummaries();
          this.onSettingsChange('tabOrder');
        });
      });
    }
  }

  /** The books Translation Mode can show, by language. */
  renderReaderTranslations() {
    const current = getReaderTranslation().id;
    const isInStudy = getState().translationOrder.some((b) => b.enabled);
    document.getElementById('translation-modal-hint').classList.toggle('hidden', !isInStudy);
    const languages = [...new Set(TRANSLATION_CATALOG.map((b) => b.langName))];
    document.getElementById('reader-translation-list').innerHTML = languages
      .map((language) => {
        const rows = TRANSLATION_CATALOG.filter((b) => b.langName === language).map((b) => `
          <button type="button" class="audio-reciter-row font-row${b.id === current ? ' active' : ''}" role="radio" aria-checked="${b.id === current}" data-reader-translation="${b.id}">
            <span class="font-row-name" lang="${b.lang}"><bdi>${escapeHtml(b.name)}</bdi></span>
            <svg class="audio-reciter-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
          </button>`);
        return `<div class="lang-group-label"><bdi>${escapeHtml(language)}</bdi></div>${rows.join('')}`;
      })
      .join('');
  }

  renderTranslationsList() {
    const enabledSection = document.getElementById('enabled-trans-section');
    const enabledList = document.getElementById('translation-enabled-list');
    const groupsEl = document.getElementById('translation-catalog-groups');
    if (!enabledList || !groupsEl) return;

    const byId = new Map(TRANSLATION_CATALOG.map((b) => [b.id, b]));
    const order = getState().translationOrder;
    const enabledEntries = order.filter((e) => e.enabled && byId.has(e.id));

    enabledSection?.classList.toggle('hidden', enabledEntries.length === 0);
    enabledList.innerHTML = enabledEntries
      .map((entry) => {
        const book = byId.get(entry.id);
        return `
          <div class="reorder-item" data-drag-id="${book.id}">
            ${this.dragHandleMarkup()}
            <div class="reorder-info">
              <div class="reorder-title">
                <bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.name)}</bdi>
                <span class="lang-badge${book.dir === 'rtl' ? ' ar' : ''}">${book.lang.toUpperCase()}</span>
              </div>
              <div class="reorder-sub">${escapeHtml(book.author)}</div>
            </div>
            <input type="checkbox" class="ios-switch" data-trans-toggle="${book.id}" checked aria-label="${escapeHtml(t('ariaEnableBook', { name: book.name }))}" />
          </div>
        `;
      })
      .join('');

    enabledList.querySelectorAll('[data-trans-toggle]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.transToggle;
        const prevHidden = getState().hiddenTabs.includes('translation');
        const next = getState().translationOrder.map((item) =>
          item.id === id ? { ...item, enabled: cb.checked } : { ...item }
        );
        setTranslationOrder(next);
        const nowHidden = getState().hiddenTabs.includes('translation');
        this.renderTranslationsList();
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('translationOrder');
        if (!prevHidden && nowHidden) {
          this.onSettingsChange('tabOrder');
          this.onToast(t('toastNoEnabledAutoHide', { tab: t('tab_translation_label') }));
        }
      });
    });

    if (this.detachTransDrag) this.detachTransDrag();
    this.detachTransDrag = attachVerticalDragReorder(enabledList, {
      onReorder: (newEnabledIds) => {
        const enabledSet = new Set(newEnabledIds);
        const disabled = getState().translationOrder.filter((item) => !enabledSet.has(item.id));
        const next = [
          ...newEnabledIds.map((id) => ({ id, enabled: true })),
          ...disabled.map((item) => ({ ...item, enabled: false })),
        ];
        setTranslationOrder(next);
        this.renderTranslationsList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('translationOrder');
      },
    });

    // Group remaining (disabled) translations cleanly by language
    const enabledSet = new Set(enabledEntries.map((e) => e.id));
    const groups = new Map();
    for (const book of TRANSLATION_CATALOG) {
      if (enabledSet.has(book.id)) continue;
      if (!groups.has(book.langName)) groups.set(book.langName, []);
      groups.get(book.langName).push(book);
    }

    groupsEl.innerHTML = Array.from(groups.entries())
      .map(
        ([langName, books]) => `
        <div class="lang-group">
          <div class="lang-group-label">${escapeHtml(langName)}</div>
          <div class="reorder-list">
            ${books
              .map(
                (book) => `
              <div class="reorder-item disabled-item">
                <div class="reorder-info">
                  <div class="reorder-title">
                    <bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.name)}</bdi>
                    <span class="lang-badge${book.dir === 'rtl' ? ' ar' : ''}">${book.lang.toUpperCase()}</span>
                  </div>
                  <div class="reorder-sub">${escapeHtml(book.author)}</div>
                </div>
                <input type="checkbox" class="ios-switch" data-trans-add="${book.id}" aria-label="${escapeHtml(t('ariaEnableBook', { name: book.name }))}" />
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
      )
      .join('');

    groupsEl.querySelectorAll('[data-trans-add]').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (!cb.checked) return;
        const id = cb.dataset.transAdd;
        const prevHidden = getState().hiddenTabs.includes('translation');
        const next = getState().translationOrder.map((item) =>
          item.id === id ? { ...item, enabled: true } : { ...item }
        );
        setTranslationOrder(next);
        const nowHidden = getState().hiddenTabs.includes('translation');
        this.renderTranslationsList();
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('translationOrder');
        if (prevHidden && !nowHidden) {
          this.onSettingsChange('tabOrder');
        }
      });
    });
  }

  renderTafsirStackList() {
    const enabledSection = document.getElementById('enabled-tafsir-section');
    const enabledList = document.getElementById('tafsir-enabled-list');
    const disabledSection = document.getElementById('disabled-tafsir-section');
    const disabledList = document.getElementById('tafsir-disabled-list');
    if (!enabledList || !disabledList) return;

    const byId = new Map(TAFSIR_CATALOG.map((b) => [b.id, b]));
    const order = getState().tafsirOrder;
    const currentLang = getState().language === 'ar' ? 'ar' : 'en';

    const enabledEntries = order.filter((item) => item.enabled && byId.has(item.id));
    const disabledEntries = order
      .filter((item) => !item.enabled && byId.has(item.id))
      .sort((a, b) => {
        const aMatch = byId.get(a.id).lang === currentLang ? 0 : 1;
        const bMatch = byId.get(b.id).lang === currentLang ? 0 : 1;
        return aMatch - bMatch;
      });

    if (enabledSection) {
      enabledSection.classList.toggle('hidden', enabledEntries.length === 0);
    }
    if (disabledSection) {
      disabledSection.classList.toggle('hidden', disabledEntries.length === 0);
    }

    const renderBookCard = (book, { enabled }) => {
      const isOpen = this.expandedTafsirInfoId === book.id;
      const info = book.info?.[currentLang] || book.info?.en;
      const infoBtn = info
        ? `<button type="button" class="tafsir-info-btn${isOpen ? ' active' : ''}" data-tafsir-info="${book.id}" aria-expanded="${isOpen}" aria-label="${escapeHtml(t('tafsirInfoAria', { name: book.name }))}" title="${escapeHtml(t('tafsirInfoAria', { name: book.name }))}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5"/>
              <line x1="12" y1="11" x2="12" y2="16"/>
              <circle cx="12" cy="7.5" r="0.7" fill="currentColor" stroke="none"/>
            </svg>
          </button>`
        : '';
      const drawer = info
        ? `<div class="tafsir-info-drawer${isOpen ? ' open' : ''}" data-tafsir-drawer="${book.id}" aria-hidden="${!isOpen}">
            <div class="tafsir-info-inner">
              <p class="tafsir-info-overview">${escapeHtml(info.overview)}</p>
              <div class="tafsir-info-meta">
                <div class="tafsir-info-row">
                  <span class="tafsir-info-key">${escapeHtml(t('tafsirStyleLabel'))}</span>
                  <span class="tafsir-info-val">${escapeHtml(info.style)}</span>
                </div>
                <div class="tafsir-info-row">
                  <span class="tafsir-info-key">${escapeHtml(t('tafsirBestForLabel'))}</span>
                  <span class="tafsir-info-val">${escapeHtml(info.bestFor)}</span>
                </div>
              </div>
            </div>
          </div>`
        : '';

      return `
        <div class="tafsir-entry"${enabled ? ` data-drag-id="${book.id}"` : ''}>
          <div class="reorder-item${enabled ? '' : ' disabled-item'}">
            ${enabled ? this.dragHandleMarkup() : ''}
            <div class="reorder-info">
              <div class="reorder-title">
                <bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.name)}</bdi>
                <span class="lang-badge ${book.lang === 'ar' ? 'ar' : ''}">${book.lang.toUpperCase()}</span>
              </div>
              <div class="reorder-sub"><bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.author)}</bdi></div>
            </div>
            ${infoBtn}
            <input type="checkbox" class="ios-switch" data-tafsir-toggle="${book.id}" ${enabled ? 'checked' : ''} aria-label="${escapeHtml(t('ariaEnableBook', { name: book.name }))}" />
          </div>
          ${drawer}
        </div>
      `;
    };

    // Enabled books at top: [ ⋮⋮ ] drag handle on left, Book/Author middle, [ ⓘ ] [ switch checked ] on right
    enabledList.innerHTML = enabledEntries
      .map((entry) => renderBookCard(byId.get(entry.id), { enabled: true }))
      .join('');

    // Disabled books cleanly below (same-language books shown first)
    disabledList.innerHTML = disabledEntries
      .map((entry) => renderBookCard(byId.get(entry.id), { enabled: false }))
      .join('');

    const bindInfoToggle = (btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.tafsirInfo;
        const willOpen = this.expandedTafsirInfoId !== id;
        this.expandedTafsirInfoId = willOpen ? id : null;
        document.querySelectorAll('[data-tafsir-info]').forEach((b) => {
          const act = b.dataset.tafsirInfo === this.expandedTafsirInfoId;
          b.classList.toggle('active', act);
          b.setAttribute('aria-expanded', String(act));
        });
        document.querySelectorAll('[data-tafsir-drawer]').forEach((d) => {
          const act = d.dataset.tafsirDrawer === this.expandedTafsirInfoId;
          d.classList.toggle('open', act);
          d.setAttribute('aria-hidden', String(!act));
        });
      });
    };

    const bindToggle = (cb) => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.tafsirToggle;
        const prevHidden = getState().hiddenTabs.includes('tafsir');
        const next = getState().tafsirOrder.map((item) =>
          item.id === id ? { ...item, enabled: cb.checked } : { ...item }
        );
        setTafsirOrder(next);
        const nowHidden = getState().hiddenTabs.includes('tafsir');
        this.renderTafsirStackList();
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tafsirOrder');
        if (!prevHidden && nowHidden) {
          this.onSettingsChange('tabOrder');
          this.onToast(t('toastNoEnabledAutoHide', { tab: t('tab_tafsir_label') }));
        } else if (prevHidden && !nowHidden) {
          this.onSettingsChange('tabOrder');
        }
      });
    };

    enabledList.querySelectorAll('[data-tafsir-info]').forEach(bindInfoToggle);
    disabledList.querySelectorAll('[data-tafsir-info]').forEach(bindInfoToggle);
    enabledList.querySelectorAll('[data-tafsir-toggle]').forEach(bindToggle);
    disabledList.querySelectorAll('[data-tafsir-toggle]').forEach(bindToggle);

    if (this.detachTafsirDrag) this.detachTafsirDrag();
    this.detachTafsirDrag = attachVerticalDragReorder(enabledList, {
      itemSelector: '.tafsir-entry',
      onReorder: (newEnabledIds) => {
        const enabledSet = new Set(newEnabledIds);
        const disabled = getState().tafsirOrder.filter((item) => !enabledSet.has(item.id));
        const next = [
          ...newEnabledIds.map((id) => ({ id, enabled: true })),
          ...disabled.map((item) => ({ ...item, enabled: false })),
        ];
        setTafsirOrder(next);
        this.renderTafsirStackList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tafsirOrder');
      },
    });
  }

  initFeedbackForm() {
    const form = document.getElementById('feedback-form');
    if (!form) return;

    const messageEl = document.getElementById('feedback-message');
    const emailEl = document.getElementById('feedback-email');
    const statusEl = document.getElementById('feedback-status');
    const submitBtn = document.getElementById('btn-submit-feedback');
    const fallbackLink = document.getElementById('feedback-fallback-link');
    const catBtns = Array.from(form.querySelectorAll('[data-feedback-cat]'));

    let selectedCategory = 'Bug';

    if (fallbackLink && FEEDBACK_FORM.viewUrl) {
      fallbackLink.href = FEEDBACK_FORM.viewUrl;
      fallbackLink.classList.remove('hidden');
    }

    const showStatus = (text, kind = '') => {
      if (!statusEl) return;
      statusEl.textContent = text;
      statusEl.className = 'feedback-status';
      if (kind) statusEl.classList.add(kind);
    };

    const hideStatus = () => {
      if (!statusEl) return;
      statusEl.classList.add('hidden');
      statusEl.textContent = '';
    };

    catBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCategory = btn.dataset.feedbackCat;
        catBtns.forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-checked', String(isAct));
        });
        hideStatus();
      });
    });

    detectDevice().then((device) => {
      this.feedbackDevice = device;
      this.renderFeedbackDevice();
    });

    messageEl?.addEventListener('input', hideStatus);
    emailEl?.addEventListener('input', hideStatus);

    document.getElementById('btn-open-feedback').addEventListener('click', () => this.openFeedback());
    document.getElementById('feedback-verses').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-verse]');
      if (!btn) return;
      this.reportedVerses.splice(Number(btn.dataset.removeVerse), 1);
      this.renderReportedVerses();
      if (!hasTouchKeyboard()) messageEl.focus({ preventScroll: true });
    });

    // The box is already clear of the keyboard, but a phone would still move the whole window to center it
    let tapStart = null;
    messageEl.addEventListener('touchstart', (e) => {
      tapStart = e.touches.length === 1 ? e.touches[0] : null;
    }, { passive: true });
    messageEl.addEventListener('touchend', (e) => {
      const end = e.changedTouches[0];
      const isTap = tapStart && Math.hypot(end.clientX - tapStart.clientX, end.clientY - tapStart.clientY) < 10;
      if (!isTap || !hasTouchKeyboard() || !e.cancelable || document.activeElement === messageEl) return;
      e.preventDefault();
      messageEl.focus({ preventScroll: true });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideStatus();

      const message = (messageEl?.value || '').trim();
      const email = (emailEl?.value || '').trim();

      if (!message) {
        showStatus(t('feedbackErrorMessage'), 'is-error');
        messageEl?.focus();
        return;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showStatus(t('feedbackErrorEmail'), 'is-error');
        emailEl?.focus();
        return;
      }
      if (!isFeedbackConfigured()) {
        showStatus(t('feedbackNotConfigured'), 'is-error');
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = t('feedbackSending');
      }

      try {
        const device = { ...this.feedbackDevice };
        for (const key of ['version', 'model', 'browser']) {
          device[key] ||= document.getElementById(`feedback-${key}`).value.trim();
        }
        // With links to the verses, so that whoever reads the report can open them
        const verses = this.reportedVerses;
        const links = verses.map((v) => buildVerseLink(v.surah, v.ayah)).join('\n');
        const report = verses.length ? `${verses.map(formatReportedVerse).join(', ')}: ${message}\n\n${links}` : message;
        await submitFeedback({ category: selectedCategory, message: report, ...device, email });
        if (messageEl) messageEl.value = '';
        this.reportedVerses = [];
        this.renderReportedVerses();
        if (emailEl) emailEl.value = '';
        showStatus(t('feedbackSuccess'), 'is-success');
        this.onToast(t('feedbackSuccess'));
      } catch {
        showStatus(t('feedbackErrorNetwork'), 'is-error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = t('feedbackSubmit');
        }
      }
    });
  }

  initShareModal() {
    if (!this.shareModal) return;
    this.shareScope = 'verse'; // 'verse' | 'range' | 'page'
    this.shareContext = { surah: 1, ayah: 1, page: 1 };
    this.preparedShare = null; // { key, sel, items, refLine, payload }
    this.preparedAudio = null; // { key, file, title }
    this.sharePrepSeq = 0;
    this.audioNeedsTapKey = null;
    this.textNeedsTapKey = null;
    this.shareRangeSection = document.getElementById('share-range-section');
    this.shareRangeSurah = document.getElementById('share-range-surah');
    this.btnShareFullSurah = document.getElementById('btn-share-full-surah');
    this.shareFromAyah = document.getElementById('share-from-ayah');
    this.shareToAyah = document.getElementById('share-to-ayah');
    this.shareSummary = document.getElementById('share-summary');
    this.shareStatus = document.getElementById('share-status');
    this.btnShareText = document.getElementById('btn-share-text');
    this.btnShareCopy = document.getElementById('btn-share-copy');
    this.btnShareAudio = document.getElementById('btn-share-audio');
    this.btnShareAudioLabel = document.getElementById('btn-share-audio-label');

    this.populateShareRangeSurahs();

    const setStatus = (text, kind = '') => {
      if (!this.shareStatus) return;
      if (!text) {
        this.shareStatus.className = 'feedback-status hidden';
        this.shareStatus.textContent = '';
        return;
      }
      this.shareStatus.textContent = text;
      this.shareStatus.className = 'feedback-status';
      if (kind) this.shareStatus.classList.add(kind);
    };
    this.setShareStatus = setStatus;

    const setBusy = (busy) => {
      [this.btnShareText, this.btnShareCopy, this.btnShareAudio].forEach((b) => {
        if (b) b.disabled = busy;
      });
    };

    const getSelectionKey = (sel) => {
      if (!sel || sel.error) return null;
      const activeId = getState().audio?.reciter || 'ar.alafasy';
      if (sel.scope === 'verse') return `v:${sel.surah}:${sel.ayah}:${activeId}`;
      if (sel.scope === 'page') return `p:${sel.page}:${activeId}`;
      return `r:${sel.surah}:${sel.a1}-${sel.a2}:${activeId}`;
    };
    this.getShareSelectionKey = getSelectionKey;

    const getTextKey = (sel) => {
      if (!sel || sel.error) return null;
      if (sel.scope === 'verse') return `v:${sel.surah}:${sel.ayah}`;
      if (sel.scope === 'page') return `p:${sel.page}`;
      return `r:${sel.surah}:${sel.a1}-${sel.a2}`;
    };
    this.getShareTextKey = getTextKey;

    const invalidatePrepared = () => {
      this.preparedShare = null;
      this.preparedAudio = null;
      this.audioNeedsTapKey = null;
      this.textNeedsTapKey = null;
    };
    this.invalidateSharePrepared = invalidatePrepared;

    const resolveItems = async () => {
      const sel = this.getShareSelection();
      if (sel.error) throw new Error(sel.error);

      if (sel.scope === 'verse') {
        const v = await fetchVerse(sel.surah, sel.ayah);
        return {
          sel,
          items: [{ text: v.text, surahNum: sel.surah, ayahNum: sel.ayah }],
        };
      }
      if (sel.scope === 'range') {
        const ayahs = await fetchSurah(sel.surah);
        const items = ayahs
          .filter((v) => v.numberInSurah >= sel.a1 && v.numberInSurah <= sel.a2)
          .map((v) => ({ text: v.text, surahNum: sel.surah, ayahNum: v.numberInSurah }));
        return { sel, items };
      }
      const ayahs = await fetchPage(sel.page);
      const items = ayahs.map((a) => ({
        text: a.text,
        surahNum: a.surah.number,
        ayahNum: a.numberInSurah,
      }));
      return { sel, items };
    };

    const formatRefLine = (sel) => {
      if (sel.scope === 'page') return t('pageLabel', { page: sel.page });
      const meta = getSurahMeta(sel.surah);
      if (sel.scope === 'range' && sel.a1 !== sel.a2) {
        return isRtl()
          ? `سورة ${meta.ar}: ${sel.a1}–${sel.a2}`
          : `${meta.en} ${sel.surah}:${sel.a1}–${sel.a2}`;
      }
      const a = sel.scope === 'range' ? sel.a1 : sel.ayah;
      return isRtl() ? `سورة ${meta.ar}: ${a}` : `${meta.en} ${sel.surah}:${a}`;
    };

    // A range or a page opens at its first verse
    const withLink = (text, items) =>
      getState().shareLink ? `${text}\n\n${buildVerseLink(items[0].surahNum, items[0].ayahNum)}` : text;

    this.shareLinkToggle = document.getElementById('toggle-share-link');
    this.shareLinkToggle.addEventListener('change', () => setShareLink(this.shareLinkToggle.checked));

    const buildFileName = (sel) => {
      if (sel.scope === 'page') return `safa-quran-page-${sel.page}.mp3`;
      if (sel.scope === 'range' && sel.a1 !== sel.a2) return `safa-quran-${sel.surah}-${sel.a1}-${sel.a2}.mp3`;
      const a = sel.scope === 'range' ? sel.a1 : sel.ayah;
      return `safa-quran-${sel.surah}-${a}.mp3`;
    };

    const preloadShareText = () => {
      const sel = this.getShareSelection();
      const key = getTextKey(sel);
      if (!key) return;
      if (this.preparedShare?.key === key) return;
      const seq = ++this.sharePrepSeq;
      resolveItems()
        .then(({ sel: resolvedSel, items }) => {
          if (seq !== this.sharePrepSeq) return;
          const pureArabic = formatVersesForCopy(items);
          const refLine = formatRefLine(resolvedSel);
          this.preparedShare = {
            key: getTextKey(resolvedSel),
            sel: resolvedSel,
            items,
            pureArabic,
            refLine,
            payload: `${pureArabic}\n\n— ${refLine}`,
          };
        })
        .catch(() => {
          // Will retry on button click
        });
    };
    this.preloadShareText = preloadShareText;

    const onSelectionChanged = () => {
      invalidatePrepared();
      setStatus('');
      this.updateShareSummary();
      preloadShareText();
    };

    this.shareModal.querySelectorAll('[data-share-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.shareScope = btn.dataset.shareScope;
        this.shareModal.querySelectorAll('[data-share-scope]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        onSelectionChanged();
      });
    });

    const syncBounds = () => {
      const meta = getSurahMeta(Number(this.shareRangeSurah.value) || 1);
      this.shareFromAyah.max = String(meta.v);
      this.shareToAyah.max = String(meta.v);
      this.shareFromAyah.value = String(Math.max(1, Math.min(meta.v, Number(this.shareFromAyah.value) || 1)));
      this.shareToAyah.value = String(Math.max(1, Math.min(meta.v, Number(this.shareToAyah.value) || 1)));
    };

    this.shareRangeSurah?.addEventListener('change', () => {
      syncBounds();
      onSelectionChanged();
    });
    this.btnShareFullSurah?.addEventListener('click', () => {
      const meta = getSurahMeta(Number(this.shareRangeSurah?.value) || 1);
      this.shareFromAyah.max = String(meta.v);
      this.shareToAyah.max = String(meta.v);
      this.shareFromAyah.value = '1';
      this.shareToAyah.value = String(meta.v);
      onSelectionChanged();
    });
    this.shareFromAyah?.addEventListener('input', onSelectionChanged);
    this.shareToAyah?.addEventListener('input', onSelectionChanged);

    this.btnShareText?.addEventListener('click', async () => {
      const check = this.getShareSelection();
      if (check.error) {
        this.updateShareSummary();
        return;
      }
      const textKey = getTextKey(check);
      const cached = this.preparedShare?.key === textKey ? this.preparedShare : null;

      // Fast path: invoke navigator.share synchronously before any await so iOS Safari
      // keeps transient user gesture activation and opens the native Share Sheet.
      if (cached) {
        const outcome = await shareTextOrCopy({
          title: cached.refLine,
          text: withLink(cached.payload, cached.items),
          allowCopyFallback: !isIosDevice(),
        });
        if (outcome === 'needs-tap') {
          this.textNeedsTapKey = textKey;
          setStatus(t('shareTextReadyTap'));
          return;
        }
        this.textNeedsTapKey = null;
        if (outcome === 'copied') {
          this.closeOverlay(this.shareModal);
          this.onToast(t('toastShareTextCopied'));
        } else if (outcome === 'shared') {
          this.closeOverlay(this.shareModal);
        }
        return;
      }

      // Fallback when tapped before preload finished: fetch & cache first, then share.
      setBusy(true);
      setStatus('');
      try {
        const { sel, items } = await resolveItems();
        const pureArabic = formatVersesForCopy(items);
        const refLine = formatRefLine(sel);
        const payload = `${pureArabic}\n\n— ${refLine}`;
        this.preparedShare = {
          key: getTextKey(sel),
          sel,
          items,
          pureArabic,
          refLine,
          payload,
        };
        const outcome = await shareTextOrCopy({
          title: refLine,
          text: withLink(payload, items),
          allowCopyFallback: false,
        });
        if (outcome === 'needs-tap') {
          this.textNeedsTapKey = getTextKey(sel);
          setStatus(t('shareTextReadyTap'));
        } else if (outcome === 'copied') {
          this.textNeedsTapKey = null;
          this.closeOverlay(this.shareModal);
          this.onToast(t('toastShareTextCopied'));
        } else if (outcome === 'shared') {
          this.textNeedsTapKey = null;
          this.closeOverlay(this.shareModal);
        }
      } catch {
        setStatus(t('toastCopyError'), 'is-error');
      } finally {
        setBusy(false);
        this.updateShareSummary();
      }
    });

    this.btnShareCopy?.addEventListener('click', async () => {
      const check = this.getShareSelection();
      if (check.error) {
        this.updateShareSummary();
        return;
      }
      setBusy(true);
      setStatus('');
      try {
        const textKey = getTextKey(check);
        let sel = check;
        let items = null;
        let pureArabic = '';
        if (this.preparedShare?.key === textKey) {
          ({ sel, items, pureArabic } = this.preparedShare);
        } else {
          ({ sel, items } = await resolveItems());
          pureArabic = formatVersesForCopy(items);
        }
        await copyTextToClipboard(withLink(pureArabic, items));
        this.closeOverlay(this.shareModal);
        if (sel.scope === 'page') {
          this.onToast(t('toastPageCopied', { page: sel.page }));
        } else if (items.length === 1) {
          this.onToast(t('toastVerseCopied'));
        } else {
          this.onToast(t('toastRangeCopied', { count: items.length }));
        }
      } catch {
        setStatus(t('toastCopyError'), 'is-error');
      } finally {
        setBusy(false);
        this.updateShareSummary();
      }
    });

    this.btnShareAudio?.addEventListener('click', async () => {
      const check = this.getShareSelection();
      if (check.error) {
        this.updateShareSummary();
        return;
      }
      if (check.scope === 'range' && check.count > 40) {
        setStatus(t('shareAudioMaxError'), 'is-error');
        return;
      }

      const audioKey = getSelectionKey(check);
      const nativeAudio = canShareAudioFiles();

      // Fast path: audio already built — call navigator.share synchronously inside this tap!
      if (this.preparedAudio?.key === audioKey) {
        const outcome = await shareAudioFileOrDownload({
          file: this.preparedAudio.file,
          title: this.preparedAudio.title,
          allowDownloadFallback: !nativeAudio,
        });
        if (outcome === 'downloaded') {
          this.audioNeedsTapKey = null;
          setStatus('');
          this.closeOverlay(this.shareModal);
          this.onToast(t('toastAudioDownloaded'));
        } else if (outcome === 'shared') {
          this.audioNeedsTapKey = null;
          setStatus('');
          this.closeOverlay(this.shareModal);
        } else if (outcome === 'needs-tap') {
          this.audioNeedsTapKey = audioKey;
          setStatus(t('shareAudioReadyTap'));
        } else {
          this.audioNeedsTapKey = null;
          setStatus('');
        }
        this.updateShareSummary();
        return;
      }

      setBusy(true);
      try {
        const { sel, items } = await resolveItems();
        if (items.length > 40) {
          setStatus(t('shareAudioMaxError'), 'is-error');
          return;
        }
        const activeId = getState().audio?.reciter || 'ar.alafasy';
        const reciter = RECITERS.find((r) => r.id === activeId) || RECITERS[0];
        setStatus(t('shareAudioPreparing', { done: 0, total: items.length }));
        const file = await buildAudioFile({
          reciter,
          items,
          fileName: buildFileName(sel),
          onProgress: (done, total) => {
            setStatus(t('shareAudioPreparing', { done, total }));
          },
        });
        const title = formatRefLine(sel);
        this.preparedAudio = { key: audioKey, file, title };
        const outcome = await shareAudioFileOrDownload({
          file,
          title,
          allowDownloadFallback: !nativeAudio,
        });
        if (outcome === 'needs-tap') {
          this.audioNeedsTapKey = audioKey;
          setStatus(t('shareAudioReadyTap'));
        } else if (outcome === 'downloaded') {
          this.audioNeedsTapKey = null;
          setStatus('');
          this.closeOverlay(this.shareModal);
          this.onToast(t('toastAudioDownloaded'));
        } else if (outcome === 'shared') {
          this.audioNeedsTapKey = null;
          setStatus('');
          this.closeOverlay(this.shareModal);
        } else {
          this.audioNeedsTapKey = null;
          setStatus('');
        }
      } catch {
        setStatus(t('shareAudioError'), 'is-error');
      } finally {
        setBusy(false);
        this.updateShareSummary();
      }
    });
  }

  populateShareRangeSurahs() {
    if (!this.shareRangeSurah) return;
    const prev = this.shareRangeSurah.value || '1';
    this.shareRangeSurah.innerHTML = SURAHS.map(
      (s) => `<option value="${s.n}">${s.n}. ${escapeHtml(formatSurahName(s))}</option>`
    ).join('');
    this.shareRangeSurah.value = prev;
  }

  getShareSelection() {
    const scope = this.shareScope || 'verse';
    if (scope === 'verse') {
      return {
        scope,
        surah: this.shareContext.surah,
        ayah: this.shareContext.ayah,
        count: 1,
        error: null,
      };
    }
    if (scope === 'page') {
      return {
        scope,
        page: this.shareContext.page,
        count: null,
        error: null,
      };
    }
    const surah = Math.max(1, Math.min(114, Number(this.shareRangeSurah?.value) || 1));
    const meta = getSurahMeta(surah);
    const a1 = Math.max(1, Math.min(meta.v, Number(this.shareFromAyah?.value) || 1));
    const a2 = Math.max(1, Math.min(meta.v, Number(this.shareToAyah?.value) || 1));
    if (a1 > a2) {
      return { scope, surah, a1, a2, count: 0, error: t('copyRangeErrorOrder') };
    }
    return { scope, surah, a1, a2, count: a2 - a1 + 1, error: null };
  }

  updateShareSummary() {
    if (!this.shareSummary) return;
    const sel = this.getShareSelection();
    this.shareRangeSection?.classList.toggle('hidden', sel.scope !== 'range');

    if (this.btnShareFullSurah) {
      const surahNum = Number(this.shareRangeSurah?.value) || 1;
      const meta = getSurahMeta(surahNum);
      this.btnShareFullSurah.textContent = t('shareFullSurahRange', { count: meta.v });
      const isFull = sel.scope === 'range' && !sel.error && sel.a1 === 1 && sel.a2 === meta.v;
      this.btnShareFullSurah.classList.toggle('active', isFull);
      this.btnShareFullSurah.setAttribute('aria-pressed', String(isFull));
    }

    const supportsNativeTextShare = canShareText();
    if (this.btnShareText) {
      this.btnShareText.classList.toggle('hidden', !supportsNativeTextShare);
    }
    if (this.btnShareCopy) {
      this.btnShareCopy.classList.toggle('primary-btn', !supportsNativeTextShare);
      this.btnShareCopy.classList.toggle('secondary-btn', supportsNativeTextShare);
    }

    const supportsNativeAudioShare = canShareAudioFiles();
    const selKey = this.getShareSelectionKey ? this.getShareSelectionKey(sel) : null;
    const isAudioReadyToTap = Boolean(
      supportsNativeAudioShare && selKey && this.audioNeedsTapKey === selKey && this.preparedAudio?.key === selKey
    );
    if (this.btnShareAudio) {
      this.btnShareAudio.classList.toggle('is-download-mode', !supportsNativeAudioShare);
      this.btnShareAudio.classList.toggle('primary-btn', isAudioReadyToTap);
      this.btnShareAudio.classList.toggle('secondary-btn', !isAudioReadyToTap);
    }
    if (this.btnShareAudioLabel) {
      if (isAudioReadyToTap) {
        this.btnShareAudioLabel.textContent = t('btnTapToShareAudio');
      } else {
        this.btnShareAudioLabel.textContent = supportsNativeAudioShare
          ? t('btnShareAudio')
          : t('btnDownloadAudio');
      }
    }

    const activeId = getState().audio?.reciter || 'ar.alafasy';
    const reciter = RECITERS.find((r) => r.id === activeId) || RECITERS[0];
    const reciterName = isRtl() ? reciter.shortAr : reciter.shortEn;

    if (sel.error) {
      this.shareSummary.textContent = sel.error;
      this.shareSummary.classList.add('is-error');
      if (this.btnShareText) this.btnShareText.disabled = true;
      if (this.btnShareCopy) this.btnShareCopy.disabled = true;
      if (this.btnShareAudio) this.btnShareAudio.disabled = true;
      return;
    }

    this.shareSummary.classList.remove('is-error');
    if (this.btnShareText) this.btnShareText.disabled = false;
    if (this.btnShareCopy) this.btnShareCopy.disabled = false;
    if (this.btnShareAudio) this.btnShareAudio.disabled = false;

    if (sel.scope === 'verse') {
      const meta = getSurahMeta(sel.surah);
      this.shareSummary.textContent = `${shownSurahName(meta)} ${sel.surah}:${sel.ayah} · ${reciterName}`;
    } else if (sel.scope === 'range') {
      const countTxt = sel.count === 1 ? t('copyRangeCountOne') : t('copyRangeCount', { count: sel.count });
      this.shareSummary.textContent = `${countTxt} · ${reciterName}`;
    } else {
      this.shareSummary.textContent = `${t('pageLabel', { page: sel.page })} · ${reciterName}`;
    }
  }

  openShare({ surah, ayah, page }) {
    if (!this.shareModal) return;
    const s = Math.max(1, Math.min(114, Number(surah) || 1));
    const m = getSurahMeta(s);
    const a = Math.max(1, Math.min(m.v, Number(ayah) || 1));
    const p = Math.max(1, Math.min(TOTAL_PAGES, Number(page) || 1));
    this.shareContext = { surah: s, ayah: a, page: p };
    this.shareScope = 'verse';
    this.shareLinkToggle.checked = getState().shareLink;
    this.shareModal.querySelectorAll('[data-share-scope]').forEach((b) => {
      b.classList.toggle('active', b.dataset.shareScope === 'verse');
    });
    this.populateShareRangeSurahs();
    this.shareRangeSurah.value = String(s);
    this.shareFromAyah.max = String(m.v);
    this.shareToAyah.max = String(m.v);
    this.shareFromAyah.value = String(a);
    this.shareToAyah.value = String(a);
    if (this.invalidateSharePrepared) this.invalidateSharePrepared();
    if (this.setShareStatus) this.setShareStatus('');
    this.updateShareSummary();
    if (this.preloadShareText) this.preloadShareText();
    this.openOverlay(this.shareModal);
  }

  initAudioSettingsModal() {
    if (!this.audioSettingsModal) return;
    this.audioRangeSection = document.getElementById('audio-range-section');
    this.audioRangeSurah = document.getElementById('audio-range-surah');
    this.audioFromAyah = document.getElementById('audio-from-ayah');
    this.audioToAyah = document.getElementById('audio-to-ayah');
    this.audioRangeMeta = document.getElementById('audio-range-meta');
    this.btnAudioPlayRange = document.getElementById('btn-audio-play-range');
    this.audioReciterList = document.getElementById('audio-reciter-list');

    this.populateAudioRangeSurahs();
    this.renderAudioReciterList();

    this.audioSettingsModal.querySelectorAll('[data-audio-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.audioMode;
        this.isChoosingRange = mode === 'range';
        this.showAudioMode(mode);
        if (mode !== 'range' && this.onAudioMode) {
          if (mode !== getState().audio.mode) this.onToast(t('toastPreferenceSaved'));
          this.onAudioMode(mode);
        }
      });
    });

    this.audioSettingsModal.querySelectorAll('[data-audio-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const speed = Number(btn.dataset.audioSpeed) || 1;
        if (this.onAudioSpeed) this.onAudioSpeed(speed);
        this.audioSettingsModal.querySelectorAll('[data-audio-speed]').forEach((b) => {
          const act = Number(b.dataset.audioSpeed) === speed;
          b.classList.toggle('active', act);
          b.setAttribute('aria-checked', String(act));
        });
      });
    });

    // The player reports the new choice back, which updates the buttons
    this.audioSettingsModal.querySelectorAll('[data-audio-repeat]').forEach((btn) => {
      btn.addEventListener('click', () => this.onAudioRepeat(Number(btn.dataset.audioRepeat)));
    });

    const syncRangeBounds = () => {
      const meta = getSurahMeta(Number(this.audioRangeSurah.value) || 1);
      this.audioFromAyah.max = String(meta.v);
      this.audioToAyah.max = String(meta.v);
      const a1 = Math.max(1, Math.min(meta.v, Number(this.audioFromAyah.value) || 1));
      const a2 = Math.max(1, Math.min(meta.v, Number(this.audioToAyah.value) || meta.v));
      this.audioFromAyah.value = String(a1);
      this.audioToAyah.value = String(a2);
    };

    this.audioRangeSurah?.addEventListener('change', () => {
      const meta = getSurahMeta(Number(this.audioRangeSurah.value) || 1);
      this.audioFromAyah.value = '1';
      this.audioToAyah.value = String(meta.v);
      syncRangeBounds();
      this.updateAudioRangeMeta();
    });
    this.audioFromAyah?.addEventListener('input', () => this.updateAudioRangeMeta());
    this.audioToAyah?.addEventListener('input', () => this.updateAudioRangeMeta());

    this.btnAudioPlayRange?.addEventListener('click', () => {
      const { surah, a1, a2, error } = this.getAudioRangeSelection();
      if (error) {
        this.updateAudioRangeMeta();
        return;
      }
      if (this.onAudioPlayRange) {
        this.onAudioPlayRange({ surah, fromAyah: a1, toAyah: a2 });
      }
      this.closeOverlay(this.audioSettingsModal);
    });
  }

  populateAudioRangeSurahs() {
    if (!this.audioRangeSurah) return;
    const prev = this.audioRangeSurah.value || '1';
    this.audioRangeSurah.innerHTML = SURAHS.map(
      (s) => `<option value="${s.n}">${s.n}. ${escapeHtml(formatSurahName(s))}</option>`
    ).join('');
    this.audioRangeSurah.value = prev;
  }

  renderAudioReciterList() {
    if (!this.audioReciterList) return;
    const activeId = getState().audio?.reciter || 'ar.alafasy';
    const rtl = isRtl();
    this.audioReciterList.innerHTML = RECITERS.map((r) => {
      const isAct = r.id === activeId;
      const name = rtl ? r.ar : r.en;
      return `
        <div class="audio-reciter-item" data-reciter-item="${r.id}">
        <button type="button" class="audio-reciter-row${isAct ? ' active' : ''}" data-reciter-id="${r.id}" role="radio" aria-checked="${isAct}">
          <span class="audio-reciter-portrait" aria-hidden="true">${escapeHtml(name[0])}${r.photo ? `<img src="./icons/reciters/${r.photo}.jpg" alt="" width="44" height="44" loading="lazy">` : ''}</span>
          <span class="audio-reciter-info">
            <span class="audio-reciter-name">${escapeHtml(name)}</span>
            ${rtl ? '' : `<span class="audio-reciter-sub" dir="rtl" lang="ar">${escapeHtml(r.ar)}</span>`}
          </span>
          <svg class="audio-reciter-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
        </button>
        <button type="button" class="pin-btn" data-reciter-pin="${r.id}" aria-label="${escapeHtml(t('pinReciter', { name }))}">
          ${PIN_ICON}
        </button>
        </div>
      `;
    }).join('');

    this.audioReciterList.querySelectorAll('[data-reciter-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.reciterId;
        if (this.onAudioReciter) this.onAudioReciter(id);
      });
    });
    this.audioReciterList.querySelectorAll('[data-reciter-pin]').forEach((btn) => {
      btn.addEventListener('click', () => this.togglePin(btn));
    });
    this.syncReciterPins();
  }

  togglePin(btn) {
    const list = this.audioReciterList;
    const scroller = list.closest('.modal-body');
    const item = btn.closest('.audio-reciter-item');
    const neighbour = item.nextElementSibling || item.previousElementSibling;
    // Once the top of the list is out of view, the rows on screen stay where they are
    const holdsPlace = list.getBoundingClientRect().top < scroller.getBoundingClientRect().top;
    const before = neighbour.getBoundingClientRect().top;
    const isPinned = toggleReciterPin(btn.dataset.reciterPin);
    this.syncReciterPins();
    if (holdsPlace) scroller.scrollTop += neighbour.getBoundingClientRect().top - before;
    btn.focus({ preventScroll: true });
    if (isPinned) this.onToast(t('toastReciterPinned'));
  }

  /** Moves the existing rows into order: pinned first, then the usual order. */
  syncReciterPins() {
    const { pinned } = getState().audio;
    const ids = [...pinned, ...RECITERS.map((r) => r.id).filter((id) => !pinned.includes(id))];
    this.audioReciterList.append(...ids.map((id) => {
      const item = this.audioReciterList.querySelector(`[data-reciter-item="${id}"]`);
      item.querySelector('.pin-btn').setAttribute('aria-pressed', String(pinned.includes(id)));
      return item;
    }));
  }

  /** Moves the selection without rebuilding the rows, which would make the portraits flash. */
  syncAudioReciter() {
    const activeId = getState().audio?.reciter || 'ar.alafasy';
    this.audioReciterList?.querySelectorAll('[data-reciter-id]').forEach((btn) => {
      const isAct = btn.dataset.reciterId === activeId;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-checked', String(isAct));
    });
  }

  getAudioRangeSelection() {
    const surah = Math.max(1, Math.min(114, Number(this.audioRangeSurah?.value) || 1));
    const meta = getSurahMeta(surah);
    const a1 = Math.max(1, Math.min(meta.v, Number(this.audioFromAyah?.value) || 1));
    const a2 = Math.max(1, Math.min(meta.v, Number(this.audioToAyah?.value) || 1));
    if (a1 > a2) {
      return { surah, a1, a2, count: 0, error: t('copyRangeErrorOrder') };
    }
    return { surah, a1, a2, count: a2 - a1 + 1, error: null };
  }

  updateAudioRangeMeta() {
    if (!this.audioRangeMeta) return;
    const { count, error } = this.getAudioRangeSelection();
    if (error) {
      this.audioRangeMeta.textContent = error;
      this.audioRangeMeta.classList.add('is-error');
    } else {
      this.audioRangeMeta.textContent =
        count === 1 ? t('copyRangeCountOne') : t('copyRangeCount', { count });
      this.audioRangeMeta.classList.remove('is-error');
    }
    this.btnAudioPlayRange.disabled = Boolean(error);
  }

  /** Marks the mode and shows the range form with it. */
  showAudioMode(mode) {
    this.audioRangeSection.classList.toggle('hidden', mode !== 'range');
    this.audioSettingsModal.querySelectorAll('[data-audio-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.audioMode === mode);
      b.setAttribute('aria-pressed', String(b.dataset.audioMode === mode));
    });
  }

  syncAudioSettingsUI(snapshot) {
    if (!this.audioSettingsModal) return;
    // A verse change or new speed must not close the range while it is being filled in
    const mode = this.isChoosingRange ? 'range' : snapshot?.mode || 'continuous';
    const speed = snapshot?.speed || getState().audio?.speed || 1;
    this.showAudioMode(mode);
    this.audioSettingsModal.querySelectorAll('[data-audio-speed]').forEach((b) => {
      const act = Number(b.dataset.audioSpeed) === speed;
      b.classList.toggle('active', act);
      b.setAttribute('aria-checked', String(act));
    });
    this.audioSettingsModal.querySelectorAll('[data-audio-repeat]').forEach((b) => {
      const act = Number(b.dataset.audioRepeat) === (snapshot?.repeat || 1);
      b.classList.toggle('active', act);
      b.setAttribute('aria-checked', String(act));
    });
    this.syncAudioReciter();
  }

  /** With newRange, opens straight on the range form, starting from the given verse. */
  openAudioSettings({ snapshot, defaultSurah, defaultAyah, newRange = false }) {
    if (!this.audioSettingsModal) return;
    this.populateAudioRangeSurahs();
    this.isChoosingRange = newRange;
    const playingRange = !newRange && snapshot?.mode === 'range' ? snapshot.range : null;
    const s = Math.max(1, Math.min(114, Number(playingRange?.surah || defaultSurah || 1)));
    const m = getSurahMeta(s);
    const a1 =
      playingRange?.fromAyah
        ? playingRange.fromAyah
        : Math.max(1, Math.min(m.v, Number(defaultAyah || 1)));
    const a2 =
      playingRange?.toAyah
        ? playingRange.toAyah
        : m.v;
    this.audioRangeSurah.value = String(s);
    this.audioFromAyah.max = String(m.v);
    this.audioToAyah.max = String(m.v);
    this.audioFromAyah.value = String(a1);
    this.audioToAyah.value = String(a2);
    this.updateAudioRangeMeta();
    this.syncAudioSettingsUI(snapshot);
    this.openOverlay(this.audioSettingsModal);
  }

  renderTajweedLegend() {
    const list = document.getElementById('tajweed-legend-list');
    if (!list) return;
    const rules = [
      {
        varName: '--tj-silent',
        titleKey: 'tjRuleSilentTitle',
        badgeKey: 'tjRuleSilentBadge',
        descKey: 'tjRuleSilentDesc',
        exampleHtml: '<span class="tj-silent">ٱل</span>رَّحۡمَٰنِ',
      },
      {
        varName: '--tj-ghunnah',
        titleKey: 'tjRuleGhunnahTitle',
        badgeKey: 'tjRuleGhunnahBadge',
        descKey: 'tjRuleGhunnahDesc',
        exampleHtml: 'إِ<span class="tj-ghunnah">نَّ</span>',
      },
      {
        varName: '--tj-qalqalah',
        titleKey: 'tjRuleQalqalahTitle',
        badgeKey: 'tjRuleQalqalahBadge',
        descKey: 'tjRuleQalqalahDesc',
        exampleHtml: 'أَحَ<span class="tj-qalqalah">د</span>ٌ',
      },
      {
        varName: '--tj-madd-normal',
        titleKey: 'tjRuleMaddNormalTitle',
        badgeKey: 'tjRuleMaddNormalBadge',
        descKey: 'tjRuleMaddNormalDesc',
        exampleHtml: 'ٱلۡعَ<span class="tj-madd-normal">ٰ</span>لَمِ<span class="tj-madd-normal">ي</span>نَ',
      },
      {
        varName: '--tj-madd-obligatory',
        titleKey: 'tjRuleMaddObligatoryTitle',
        badgeKey: 'tjRuleMaddObligatoryBadge',
        descKey: 'tjRuleMaddObligatoryDesc',
        exampleHtml: 'جَ<span class="tj-madd-obligatory">آ</span>ءَ',
      },
      {
        varName: '--tj-madd-necessary',
        titleKey: 'tjRuleMaddNecessaryTitle',
        badgeKey: 'tjRuleMaddNecessaryBadge',
        descKey: 'tjRuleMaddNecessaryDesc',
        exampleHtml: 'ٱلضَّ<span class="tj-madd-necessary">آ</span>لِّينَ',
      },
    ];
    list.innerHTML = rules
      .map(
        (r) => `
      <div class="tajweed-legend-card">
        <span class="tajweed-swatch" style="background: var(${r.varName})" aria-hidden="true"></span>
        <div class="tajweed-legend-body">
          <div class="tajweed-legend-head">
            <span class="tajweed-legend-title">${escapeHtml(t(r.titleKey))}</span>
            <span class="tajweed-badge">${escapeHtml(t(r.badgeKey))}</span>
          </div>
          <p class="tajweed-legend-desc">${escapeHtml(t(r.descKey))}</p>
        </div>
        <span class="tajweed-example-ar" dir="rtl" lang="ar">${coloredLettersHtml(r.exampleHtml)}</span>
      </div>`
      )
      .join('');

    // The signs as the Quran font draws them, each on a word from the Quran. The font sets them at
    // different heights, so each has its own drop (em) to sit in the middle of its box.
    const signs = [
      ['Must', '\u06D8', 0.2, 'ٱللَّهُۘ'],
      ['No', '\u06D9', 0.23, 'ٱلۡعِلۡمِۙ'],
      ['Either', '\u06DA', 0.4, 'ٱلۡأَرۡضِۚ'],
      ['Go', '\u06D6', 0.35, 'قَبۡلُۖ'],
      ['Stop', '\u06D7', 0.37, 'ٱلۡحَقِّۗ'],
      ['Pair', '\u06DB\u00A0\u00A0\u06DB', 0.18, 'رَيۡبَۛ فِيهِۛ'],
    ];
    document.getElementById('tajweed-signs-list').innerHTML = signs
      .map(
        ([key, sign, drop, example]) => `
      <div class="tajweed-legend-card">
        <span class="waqf-sign" dir="rtl" lang="ar" aria-hidden="true" style="top: ${drop}em">\u00A0${sign}</span>
        <div class="tajweed-legend-body">
          <span class="tajweed-legend-title">${escapeHtml(t(`waqf${key}Title`))}</span>
          <p class="tajweed-legend-desc">${escapeHtml(t(`waqf${key}Desc`))}</p>
        </div>
        <span class="tajweed-example-ar" dir="rtl" lang="ar">${example}</span>
      </div>`
      )
      .join('');
  }

  openTajweedGuide() {
    if (!this.tajweedGuideModal) return;
    this.renderTajweedLegend();
    this.openOverlay(this.tajweedGuideModal);
  }
}
