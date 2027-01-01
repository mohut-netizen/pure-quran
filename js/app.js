import { getSurahMeta, hizbQuarterOnPage, TOTAL_PAGES } from './meta.js';
import { desktopQuery, getReadingMode, getState, setWhatsNewSeen, showsTajweed } from './store.js';
import { initTheme, toggleLightDarkOverride } from './theme.js';
import { refreshPrintColors } from './print-font.js';
import { applyLanguageToDocument, fitTopBarSurah, formatHizbStart, formatSurahName, isRtl, setTopBarPlace, setTopBarSurah, t } from './i18n.js';
import { QuranReader } from './reader.js';
import { VerseSheet } from './sheet.js';
import { ModalsController } from './modals.js';
import { OnboardingController } from './onboarding.js';
import { AudioPlayer } from './audio.js';
import { takeLinkedVerse } from './share.js';
import { LATEST_RELEASE } from './whatsnew.js';
import { initScrollLock } from './scroll-lock.js';
import { initDebugMode } from './debug.js';

// Same choices as Playback Speed in Playback Settings
const AUDIO_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

let toastTimer = null;
/** `actions`: optional buttons, { label, onClick }; the message then stays longer. */
function showToast(message, actions = []) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('has-action', actions.length > 0);
  actions.forEach((action) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      el.classList.add('hidden');
      action.onClick();
    });
    el.append(btn);
  });
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, actions.length ? 6000 : 2200);
}

function applyTypographyVars() {
  const { quranFontSize, studyFontSize } = getState();
  document.documentElement.style.setProperty('--quran-font-size', `${quranFontSize}px`);
  document.documentElement.style.setProperty('--study-font-size', `${studyFontSize}px`);
}

function updateBookmarkPill() {
  const bm = getState().bookmark;
  const label = document.getElementById('hud-bookmark-label');
  if (label) {
    label.textContent = `${bm.surah}:${bm.ayah}`;
  }
}

/** Shows or hides the optional bottom bar items, both in the bar and in its preview in Settings. */
function applyBottomBar() {
  const { bottomBar } = getState();
  document.querySelectorAll('[data-bar-item]').forEach((el) => {
    el.classList.toggle('hidden', !bottomBar[el.dataset.barItem]);
  });
}

function updateHud({ surah, page, juz }) {
  const meta = getSurahMeta(surah);
  setTopBarSurah(document.getElementById('hud-surah'), meta);
  setTopBarPlace(document.getElementById('hud-meta'), { juz, page });

  document.getElementById('bottom-page-label').textContent = t('pageOfTotal', { page, total: TOTAL_PAGES });

  // Named only on the pages where a new hizb or quarter begins
  const hizb = formatHizbStart(hizbQuarterOnPage(page));
  document.getElementById('bottom-hizb-label').textContent = hizb;
  // Page view keeps these on screen while the bars are hidden
  document.getElementById('page-info-surah').textContent = formatSurahName(meta);
  document.getElementById('page-info-juz').textContent = t('juzOnly', { juz });
  document.getElementById('page-info-page').textContent = page;
  document.getElementById('page-info-hizb').textContent = getReadingMode() === 'page' ? hizb : '';
}

async function boot() {
  applyLanguageToDocument();
  applyTypographyVars();
  initTheme(refreshPrintColors);
  updateBookmarkPill();

  let reader;
  let sheet;
  let modals;
  let onboarding;
  let audio;

  const miniBar = document.getElementById('audio-mini-bar');
  const btnAudioSpeed = document.getElementById('btn-audio-speed');
  const btnAudioRepeat = document.getElementById('btn-audio-repeat');
  const audioRepeatMenu = document.getElementById('audio-repeat-menu');
  const audioRepeatBackdrop = document.getElementById('audio-repeat-backdrop');
  const btnAudioQuick = document.getElementById('btn-audio-quick');
  const btnAudioToggle = document.getElementById('btn-audio-toggle');
  const btnAudioRestart = document.getElementById('btn-audio-restart');
  const btnAudioPrev = document.getElementById('btn-audio-prev');
  const btnAudioNext = document.getElementById('btn-audio-next');
  const btnAudioSettings = document.getElementById('btn-audio-settings');
  const btnAudioClose = document.getElementById('btn-audio-close');

  const toggleRepeatMenu = (open) => {
    audioRepeatMenu.classList.toggle('hidden', !open);
    audioRepeatBackdrop.classList.toggle('hidden', !open);
    btnAudioRepeat.setAttribute('aria-expanded', String(open));
  };

  const syncAudioUI = (snap) => {
    if (!snap.active) toggleRepeatMenu(false);
    if (miniBar) {
      miniBar.classList.toggle('hidden', !snap.active);
      document.body.classList.toggle('audio-active', snap.active);
    }
    if (btnAudioToggle) {
      btnAudioToggle.classList.toggle('is-playing', snap.isPlaying);
      btnAudioToggle.classList.toggle('is-loading', snap.isLoading);
    }
    if (btnAudioPrev) btnAudioPrev.disabled = !snap.hasPrev;
    if (btnAudioNext) btnAudioNext.disabled = !snap.hasNext;
    btnAudioSpeed.textContent = `${snap.speed}x`;
    btnAudioSpeed.setAttribute('aria-label', `${t('audioSpeedHeading')}: ${snap.speed}x`);
    const repeats = snap.repeat > 1;
    const endless = snap.repeat === Infinity;
    btnAudioRepeat.classList.toggle('is-on', repeats);
    audioRepeatMenu.querySelectorAll('[data-repeat-choice]').forEach((btn) => {
      const chosen = Number(btn.dataset.repeatChoice) === snap.repeat;
      btn.classList.toggle('active', chosen);
      btn.setAttribute('aria-checked', String(chosen));
    });
    btnAudioRepeat.setAttribute(
      'aria-label',
      repeats && !endless
        ? t('playerRepeat', { count: snap.repeatCount, total: snap.repeat })
        : `${t('audioRepeatHeading')}: ${t(endless ? 'audioRepeatEndless' : 'audioRepeatOff')}`
    );
    if (reader) {
      if (snap.active) {
        reader.setPlayingVerse(snap.surah, snap.ayah);
      } else {
        reader.setPlayingVerse(null, null);
      }
    }
    if (sheet?.isOpen) {
      sheet.syncAudioState(snap);
    }
    if (modals) {
      modals.syncAudioSettingsUI(snap);
    }
  };

  audio = new AudioPlayer({
    onStateChange: syncAudioUI,
    onError: () => showToast(t('toastAudioError')),
  });

  onboarding = new OnboardingController({
    onLanguageChange: () => {
      updateHud({
        surah: reader.currentSurah,
        ayah: reader.currentAyah,
        page: reader.currentPage,
        juz: reader.currentJuz,
      });
      reader.refreshLocalizedContent();
      modals.renderSurahList();
      modals.renderVerseJumpSurahs();
      modals.renderJuzGrid();
      modals.syncSettingsUI();
      if (sheet.isOpen) {
        sheet.refreshLanguage();
      }
    },
    onModeChange: (mode) => {
      reader.switchMode(mode);
    },
    onSettingsSync: () => {
      modals.syncSettingsUI();
    },
  });

  sheet = new VerseSheet({
    onClose: (lastStudied) => {
      reader.setSelectedVerse(null, null);
      if (lastStudied) {
        reader.returnToVerse(lastStudied);
      }
    },
    onBookmarkChange: () => {
      updateBookmarkPill();
      reader.refreshBookmarkHighlights();
    },
    onSavedChange: () => reader.refreshSavedHighlights(),
    onEditNote: (verse) => modals.openNote(verse),
    onEditTabs: (page = 'study-tabs') => {
      modals.openSettings(page);
    },
    onReport: (verse) => modals.openFeedback(verse),
    onOpenShare: ({ surah, ayah, page }) => {
      modals.openShare({ surah, ayah, page });
    },
    onPlayWord: () => audio.pause(),
    onClickWord: (word) => reader.wordPeek.open(word, { inStudy: true }),
    onLeaveWord: () => reader?.wordPeek.close(),
    onPlayFrom: ({ surah, ayah }) => {
      sheet.stopWord();
      const snap = audio.getSnapshot();
      const isPlayingThis = snap.active && snap.surah === surah && snap.ayah === ayah && snap.isPlaying;
      if (isPlayingThis || audio.isPausedSingle(surah, ayah)) {
        audio.togglePlayPause();
      } else {
        // A single verse can be studied while it plays; continuous reading moves on without the sheet
        if (sheet.isOpen && audio.getPreferredMode() !== 'single') sheet.close();
        audio.playFrom({ surah, ayah });
      }
    },
    onPlaySingle: ({ surah, ayah }) => {
      sheet.stopWord();
      audio.playSingle({ surah, ayah });
    },
    onPlayRange: ({ surah, ayah }) => {
      modals.openAudioSettings({
        snapshot: audio.getSnapshot(),
        defaultSurah: surah,
        defaultAyah: ayah,
        newRange: true,
      });
    },
    onOpenAudioSettings: ({ surah, ayah }) => {
      modals.openAudioSettings({
        snapshot: audio.getSnapshot(),
        defaultSurah: surah,
        defaultAyah: ayah,
      });
    },
    onToast: showToast,
  });

  // The surah's name in the top bar follows the space it has, and its font once that has loaded
  const fitTopBar = () => fitTopBarSurah(document.querySelector('.chrome-top .nav-pill'));
  const topBarSize = new ResizeObserver(fitTopBar);
  document.querySelectorAll('.chrome-top-inner, .chrome-top .chrome-actions').forEach((el) => topBarSize.observe(el));
  document.fonts?.addEventListener('loadingdone', fitTopBar);

  reader = new QuranReader({
    onOpenVerse: (ref) => {
      sheet.open(ref);
      audio.pause();
      sheet.syncAudioState(audio.getSnapshot());
    },
    onOpenSurahInfo: (surah) => modals.openSurahInfo(surah),
    onDoubleTapVerse: (verse) => {
      if (getState().doubleTap === 'save') sheet.saveOrEditNote(verse);
      else sheet.moveBookmark(verse);
    },
    wordPeek: {
      onPlay: () => {
        audio.pause();
        sheet.stopWord();
      },
      getReciter: () => audio.getReciter(),
      actions: {
        playVerse: ({ surah, ayah }) => audio.playFrom({ surah, ayah }),
        playWord: ({ surah, ayah, startAt }) => {
          // As with Play in Study Mode: continuous reading moves on without it
          if (sheet.isOpen && audio.getPreferredMode() !== 'single') sheet.close();
          audio.playFrom({ surah, ayah, startAt });
        },
        bookmark: (verse) => sheet.moveBookmark(verse),
        save: (verse) => sheet.saveOrEditNote(verse),
      },
    },
    onToast: showToast,
    onHudUpdate: updateHud,
  });

  modals = new ModalsController({
    onSavedChange: () => {
      sheet.syncSavedVerse();
      reader.refreshSavedHighlights();
    },
    onMoveBookmark: (verse) => sheet.moveBookmark(verse),
    onUnsaveConfirmed: (verse) => sheet.removeSaved(verse),
    onNavigate: ({ page, surah, ayah }) => {
      reader.jumpTo({ page, surah, ayah, highlight: Boolean(surah && ayah) });
    },
    onModeChange: (mode) => {
      reader.switchMode(mode);
    },
    onHoldPlace: () => reader.holdPlace(),
    onSettingsChange: (key) => {
      if (key === 'displayPrefs') {
        reader.refreshBreakLabels();
      } else if (key === 'bottomBar') {
        applyBottomBar();
        setTopBarSurah(document.getElementById('hud-surah'), getSurahMeta(reader.currentSurah));
        sheet.syncFooterRef();
      } else if (key === 'tabOrder') {
        sheet.refreshTabsIfOrderChanged();
      } else if (key === 'oneSurah') {
        reader.refreshSurahView();
      } else if (key === 'translationView') {
        reader.refreshTranslation();
      } else if (key === 'translationOrder' || key === 'tafsirOrder') {
        reader.refreshTranslation();
        if (sheet.isOpen) {
          sheet.loadVerseContent();
        }
      } else if (key === 'tajweed') {
        reader.refreshTajweedDisplay();
        if (sheet.isOpen) {
          sheet.loadVerseContent();
        }
      } else if (key === 'arabicFont') {
        reader.refreshFont();
        if (sheet.isOpen) {
          sheet.loadVerseContent();
        }
      } else if (key === 'language') {
        updateHud({
          surah: reader.currentSurah,
          ayah: reader.currentAyah,
          page: reader.currentPage,
          juz: reader.currentJuz,
        });
        reader.refreshLocalizedContent();
        reader.refreshTranslation();
        if (sheet.isOpen) {
          sheet.refreshLanguage();
        }
      }
    },
    onAudioMode: (mode) => audio.setMode(mode),
    onAudioReciter: (id) => audio.setReciter(id),
    onAudioSpeed: (speed) => audio.setSpeed(speed),
    onAudioRepeat: (times) => audio.setRepeat(times),
    onAudioPlayRange: ({ surah, fromAyah, toAyah }) => {
      if (sheet.isOpen) sheet.close();
      audio.playRange({ surah, fromAyah, toAyah });
    },
    onToast: showToast,
  });

  // Listen asks where to start, in a line above its button: the verse at the top of the screen, or another of its surah
  const listenBox = document.getElementById('listen-box');
  const listenBackdrop = document.getElementById('listen-backdrop');
  const listenList = document.getElementById('listen-list');
  const btnListenVerse = document.getElementById('btn-listen-verse');
  let listenSurah = 1;
  let listenAyah = 1;
  const setListenVerse = (ayah) => {
    listenAyah = ayah;
    document.getElementById('listen-ayah').textContent = ayah;
    reader.setSelectedVerse(listenSurah, ayah);
  };
  // A small list with the chosen verse in its middle, as most changes are a few verses either way
  const toggleListenList = (open) => {
    listenList.classList.toggle('hidden', !open);
    btnListenVerse.setAttribute('aria-expanded', String(open));
    if (!open) return;
    listenList.innerHTML = Array.from({ length: getSurahMeta(listenSurah).v }, (_, i) =>
      `<button type="button" role="option" aria-selected="${i + 1 === listenAyah}">${i + 1}</button>`).join('');
    const chosen = listenList.children[listenAyah - 1];
    listenList.scrollTop = chosen.offsetTop - (listenList.clientHeight - chosen.offsetHeight) / 2;
    chosen.focus({ preventScroll: true });
  };
  const closeListenBox = () => {
    if (listenBox.classList.contains('hidden')) return;
    toggleListenList(false);
    listenBox.classList.add('hidden');
    listenBackdrop.classList.add('hidden');
    btnAudioQuick.setAttribute('aria-expanded', 'false');
    reader.setSelectedVerse(null, null);
  };
  btnAudioQuick.addEventListener('click', () => {
    if (!listenBox.classList.contains('hidden')) {
      closeListenBox();
      return;
    }
    listenSurah = reader.currentSurah || 1;
    document.getElementById('listen-surah').textContent = `${listenSurah}:`;
    setListenVerse(reader.currentAyah || 1);
    listenBox.classList.remove('hidden');
    listenBackdrop.classList.remove('hidden');
    btnAudioQuick.setAttribute('aria-expanded', 'true');
  });
  btnListenVerse.addEventListener('click', () => toggleListenList(listenList.classList.contains('hidden')));
  listenList.addEventListener('click', (e) => {
    const option = e.target.closest('button');
    if (!option) return;
    setListenVerse(Number(option.textContent));
    toggleListenList(false);
    btnListenVerse.focus();
  });
  listenList.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key];
    if (!step) return;
    e.preventDefault();
    document.activeElement[step]?.focus();
  });
  document.getElementById('btn-listen-play').addEventListener('click', () => {
    closeListenBox();
    audio.play({ surah: listenSurah, ayah: listenAyah, mode: 'continuous' });
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#listen-box, #btn-audio-quick')) closeListenBox();
    else if (!e.target.closest('.listen-pick')) toggleListenList(false);
  });
  btnAudioToggle?.addEventListener('click', () => audio.togglePlayPause());
  btnAudioRestart.addEventListener('click', () => audio.restartVerse());
  btnAudioPrev?.addEventListener('click', () => audio.prevVerse());
  btnAudioNext?.addEventListener('click', () => audio.nextVerse());
  btnAudioClose?.addEventListener('click', () => audio.stop());
  const openPlaybackSettings = () => {
    const snap = audio.getSnapshot();
    modals.openAudioSettings({
      snapshot: snap,
      defaultSurah: snap.active ? snap.surah : reader.currentSurah,
      defaultAyah: snap.active ? snap.ayah : reader.currentAyah,
    });
  };
  btnAudioSettings?.addEventListener('click', openPlaybackSettings);
  btnAudioRepeat.addEventListener('click', () => {
    toggleRepeatMenu(audioRepeatMenu.classList.contains('hidden'));
  });
  audioRepeatMenu.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-repeat-choice]');
    if (btn) audio.setRepeat(Number(btn.dataset.repeatChoice));
  });
  // Any tap outside the menu closes it; the backdrop keeps that tap from reaching the page
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#btn-audio-repeat')) toggleRepeatMenu(false);
  });
  btnAudioSpeed.addEventListener('click', () => {
    const next = AUDIO_SPEEDS.find((speed) => speed > audio.getSpeed());
    audio.setSpeed(next || AUDIO_SPEEDS[0]);
  });

  // Top & bottom chrome controls
  document.getElementById('btn-nav-jump').addEventListener('click', () => {
    modals.openNav({ page: reader.currentPage, surah: reader.currentSurah, ayah: reader.currentAyah });
  });
  document.getElementById('btn-settings').addEventListener('click', () => {
    modals.openSettings('general');
  });
  applyBottomBar();
  const initTjOn = showsTajweed();
  document.body.classList.toggle('tajweed-enabled', initTjOn);
  const miniLegend = document.getElementById('tajweed-mini-legend');
  miniLegend?.classList.toggle('hidden', !initTjOn);
  miniLegend?.addEventListener('click', () => {
    modals.openTajweedGuide();
  });

  document.getElementById('btn-search').addEventListener('click', () => modals.openSearch());
  // Shown only with a mouse, where clicking a word does not hide the bars
  document.getElementById('btn-focus').addEventListener('click', (e) => {
    e.currentTarget.blur();
    document.body.classList.add('chrome-hidden');
    showToast(t('toastFocusMode'));
  });
  // Turning a phone or tablet sideways makes room for the text, as a tap would; another tap shows the bars.
  // This event comes only from the device itself: an open keyboard also makes the page wider than tall
  window.addEventListener('orientationchange', () => {
    const isLandscape = screen.orientation ? screen.orientation.type.startsWith('landscape') : Math.abs(window.orientation) === 90;
    if (isLandscape) document.body.classList.add('chrome-hidden');
  });
  document.getElementById('btn-bookmarks').addEventListener('click', () => modals.openBookmarks());
  document.getElementById('btn-feedback-quick').addEventListener('click', () => modals.openFeedback());

  // Layout menu above its button in the bottom bar. Picking a layout closes it; its switches and sliders keep it open
  const btnLayout = document.getElementById('btn-layout-quick');
  const layoutMenu = document.getElementById('layout-menu');
  const btnMenuMore = document.getElementById('btn-menu-more');
  const toggleMenuMore = (open) => {
    document.getElementById('menu-more-items').classList.toggle('hidden', !open);
    btnMenuMore.setAttribute('aria-expanded', String(open));
    if (open) layoutMenu.scrollTop = layoutMenu.scrollHeight; // where the menu is taller than the screen
  };
  btnMenuMore.addEventListener('click', () => toggleMenuMore(btnMenuMore.getAttribute('aria-expanded') === 'false'));
  const toggleLayoutMenu = (open) => {
    layoutMenu.classList.toggle('hidden', !open);
    document.getElementById('layout-backdrop').classList.toggle('hidden', !open);
    btnLayout.setAttribute('aria-expanded', String(open));
    if (!open) toggleMenuMore(false);
  };
  btnLayout.addEventListener('click', () => {
    modals.syncSettingsUI();
    toggleLayoutMenu(layoutMenu.classList.contains('hidden'));
  });
  document.addEventListener('click', (e) => {
    const staysOpen = '#btn-layout-quick, #layout-menu .translation-options, #menu-more, #layout-menu .menu-text-sizes';
    if (e.target.closest(staysOpen) && !e.target.closest('[data-open-fonts], #btn-reader-translation')) return;
    toggleLayoutMenu(false);
  });

  // Bottom quick theme chip (toggles Dark <-> preferred daytime theme: Light or Sepia)
  document.getElementById('btn-theme-quick').addEventListener('click', () => {
    const next = toggleLightDarkOverride();
    const toastKey = next === 'dark' ? 'toastDarkMode' : next === 'sepia' ? 'toastSepiaMode' : 'toastLightMode';
    showToast(t(toastKey));
  });

  /** Closes the topmost menu or window, and says whether there was one. */
  const closeTopWindow = () => {
    if (!audioRepeatMenu.classList.contains('hidden')) {
      toggleRepeatMenu(false);
      btnAudioRepeat.focus();
      return true;
    }
    if (!listenList.classList.contains('hidden')) {
      toggleListenList(false);
      btnListenVerse.focus();
      return true;
    }
    if (!listenBox.classList.contains('hidden')) {
      closeListenBox();
      btnAudioQuick.focus();
      return true;
    }
    if (!layoutMenu.classList.contains('hidden')) {
      toggleLayoutMenu(false);
      btnLayout.focus();
      return true;
    }
    const byId = (id) => document.getElementById(id);
    const topDialog = [
      modals.fontModal, modals.translationModal, modals.feedbackModal, modals.surahInfoModal, modals.whatsNewModal,
      modals.unsaveModal, modals.noteModal, modals.deleteSavedModal, byId('reset-app-modal'), modals.bookmarksModal,
      modals.searchModal, byId('tajweed-guide-modal'), byId('audio-settings-modal'), byId('share-modal'),
      byId('settings-modal'), byId('nav-modal'),
    ].find((el) => el.classList.contains('open'));
    if (topDialog) modals.closeOverlay(topDialog);
    else if (reader.wordPeek.isOpen) reader.wordPeek.close();
    else if (sheet.isOpen && sheet.moreMenu && !sheet.moreMenu.classList.contains('hidden')) sheet.closeMoreMenu();
    else if (sheet.isOpen) sheet.close();
    else return false;
    return true;
  };

  // Keyboard shortcuts for desktop/iPad hardware keyboards
  document.addEventListener('keydown', (e) => {
    // The feedback shortcuts start in its message, which is kept when Escape closes the window
    const isLeavingFeedback = e.key === 'Escape' && e.target.closest('#feedback-form');
    if (e.target.closest('input, textarea') && !isLeavingFeedback) return;
    if (onboarding.isOpen) {
      if (e.key === 'ArrowRight') onboarding.goToStep(onboarding.step + (isRtl() ? -1 : 1));
      else if (e.key === 'ArrowLeft') onboarding.goToStep(onboarding.step + (isRtl() ? 1 : -1));
      return;
    }
    if (e.key === 'Escape') {
      if (!closeTopWindow()) document.body.classList.remove('chrome-hidden');
    } else if (document.querySelector('.modal-overlay.open')) {
      return;
    } else if (sheet.isOpen && e.key === 'ArrowRight') {
      sheet.stepVerse(isRtl() ? -1 : 1);
    } else if (sheet.isOpen && e.key === 'ArrowLeft') {
      sheet.stepVerse(isRtl() ? 1 : -1);
    } else if (!sheet.isOpen && getReadingMode() === 'page') {
      if (e.key === 'ArrowLeft') reader.turnPage(1);
      else if (e.key === 'ArrowRight') reader.turnPage(-1);
    }
  });

  if (document.documentElement.classList.contains('is-android')) {
    const isWindowOpen = () =>
      sheet.isOpen ||
      reader.wordPeek.isOpen ||
      Boolean(document.querySelector('.modal-overlay.open, #layout-menu:not(.hidden), #audio-repeat-menu:not(.hidden), #listen-box:not(.hidden)'));
    const closeTop = () => {
      const settingsBack = document.querySelector('#settings-modal.open .settings-page:not(.hidden) [data-settings-back]');
      const isOverSettings = document.querySelector('.modal-overlay.open:not(#settings-modal)');
      if (onboarding.isOpen) onboarding.goToStep(onboarding.step - 1);
      else if (settingsBack && !isOverSettings) settingsBack.click();
      else if (!closeTopWindow()) document.body.classList.remove('chrome-hidden');
    };
    import('./android.js').then(({ initAndroid }) =>
      initAndroid({
        // The first welcome page has nothing behind it, so Back leaves the app there
        isOpen: () => (onboarding.isOpen ? onboarding.step > 0 : isWindowOpen() || document.body.classList.contains('chrome-hidden')),
        isWindowOpen,
        closeTop,
      })
    );
  }

  // A shared link opens at its verse, also when it is opened in a tab the app is already in
  window.addEventListener('hashchange', () => {
    const verse = takeLinkedVerse();
    if (!verse) return;
    document.querySelectorAll('.modal-overlay.open').forEach((overlay) => modals.closeOverlay(overlay));
    if (sheet.isOpen) sheet.close();
    reader.jumpTo({ ...verse, highlight: true, smooth: false });
  });
  await reader.init(takeLinkedVerse());

  if (onboarding.shouldShow()) {
    onboarding.open();
  } else if (getState().showWhatsNew && getState().whatsNewSeen < LATEST_RELEASE) {
    modals.openWhatsNew(getState().whatsNewSeen);
  }
  // Also when nothing was shown: new readers and those who turned it off should not get old news later
  setWhatsNewSeen(LATEST_RELEASE);

  initScrollLock();
  initDebugMode({ onToast: showToast, syncSettings: () => modals.syncSettingsUI() });
  desktopQuery.addEventListener('change', () => modals.syncSettingsUI());

  // Prevent accidental pinch-zoom (including iOS Safari gesture events)
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  });
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches.length > 1 && e.cancelable) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Register Service Worker for offline PWA support
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
