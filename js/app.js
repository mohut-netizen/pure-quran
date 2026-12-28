import { getSurahMeta, hizbQuarterOnPage, TOTAL_PAGES } from './meta.js';
import { dismissHint, getState } from './store.js';
import { initTheme, toggleLightDarkOverride } from './theme.js';
import { refreshPrintColors } from './print-font.js';
import { applyLanguageToDocument, formatHizbStart, formatSurahName, isRtl, setTopBarSurah, t } from './i18n.js';
import { QuranReader } from './reader.js';
import { VerseSheet } from './sheet.js';
import { ModalsController } from './modals.js';
import { OnboardingController } from './onboarding.js';
import { AudioPlayer } from './audio.js';

// Same choices as Playback Speed in Playback Options
const AUDIO_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

let toastTimer = null;
/** `action`: an optional button, { label, onClick }; the message then stays longer. */
function showToast(message, action = null) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('has-action', Boolean(action));
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      el.classList.add('hidden');
      action.onClick();
    });
    el.append(btn);
  }
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, action ? 6000 : 2200);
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
  document.getElementById('hud-meta').textContent = t('hudMeta', { juz, page });

  document.getElementById('bottom-page-label').textContent = t('pageOfTotal', { page, total: TOTAL_PAGES });

  // Named only on the pages where a new hizb or quarter begins
  const hizb = formatHizbStart(hizbQuarterOnPage(page));
  document.getElementById('bottom-hizb-label').textContent = hizb;
  // Page view keeps these on screen while the bars are hidden
  document.getElementById('page-info-surah').textContent = formatSurahName(meta);
  document.getElementById('page-info-juz').textContent = t('juzOnly', { juz });
  document.getElementById('page-info-page').textContent = page;
  document.getElementById('page-info-hizb').textContent = getState().readingMode === 'page' ? hizb : '';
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

  const scheduleGestureHint = () => {
    const hint = document.getElementById('gesture-hint');
    if (!hint || getState().hintDismissed) return;
    let hideTimer = null;
    const dismiss = () => {
      if (hideTimer) clearTimeout(hideTimer);
      hint.classList.add('hidden');
      dismissHint();
    };
    setTimeout(() => {
      if (onboarding?.isOpen) return;
      hint.classList.remove('hidden');
      hideTimer = setTimeout(dismiss, 10000);
    }, 900);
    document.getElementById('btn-dismiss-hint').addEventListener('click', dismiss, { once: true });
  };

  onboarding = new OnboardingController({
    onLanguageChange: () => {
      updateHud({
        surah: reader.currentSurah,
        ayah: reader.currentAyah,
        page: reader.currentPage,
        juz: reader.currentJuz,
      });
      reader.refreshLocalizedContent();
      modals.renderSurahList(modals.surahSearch.value.trim());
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
    onComplete: () => scheduleGestureHint(),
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
    onOpenShare: ({ surah, ayah, page }) => {
      modals.openShare({ surah, ayah, page });
    },
    onPlayWord: () => audio.pause(),
    onPlayFrom: ({ surah, ayah }) => {
      sheet.stopWord();
      const snap = audio.getSnapshot();
      const isPlayingThis = snap.active && snap.surah === surah && snap.ayah === ayah && snap.isPlaying;
      if (isPlayingThis || audio.isPausedSingle(surah, ayah)) {
        audio.togglePlayPause();
      } else {
        // A single verse can be studied while it plays; continuous reading moves on without the sheet
        if (sheet.isOpen && snap.mode !== 'single') sheet.close();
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

  reader = new QuranReader({
    onOpenVerse: (ref) => {
      sheet.open(ref);
      audio.pause();
      sheet.syncAudioState(audio.getSnapshot());
    },
    onSaveVerse: (verse) => {
      // The first-visit hint would sit behind the "Verse saved" message
      const hint = document.getElementById('gesture-hint');
      if (!hint.classList.contains('hidden')) document.getElementById('btn-dismiss-hint').click();
      sheet.saveOrEditNote(verse);
    },
    onToast: showToast,
    onHudUpdate: updateHud,
  });

  modals = new ModalsController({
    onSavedChange: () => {
      sheet.syncSavedVerse();
      reader.refreshSavedHighlights();
    },
    onUnsaveConfirmed: (verse) => sheet.removeSaved(verse),
    onNavigate: ({ page, surah, ayah }) => {
      reader.jumpTo({ page, surah, ayah, highlight: Boolean(surah && ayah) });
    },
    onModeChange: (mode) => {
      reader.switchMode(mode);
    },
    onSettingsChange: (key) => {
      if (key === 'displayPrefs') {
        reader.refreshBreakLabels();
      } else if (key === 'bottomBar') {
        applyBottomBar();
        setTopBarSurah(document.getElementById('hud-surah'), getSurahMeta(reader.currentSurah));
      } else if (key === 'tabOrder') {
        sheet.refreshTabsIfOrderChanged();
      } else if (key === 'translationOrder' || key === 'tafsirOrder') {
        if (sheet.isOpen) {
          sheet.loadVerseContent();
        }
      } else if (key === 'tajweed') {
        const tjOn = Boolean(getState().tajweedEnabled);
        document.body.classList.toggle('tajweed-enabled', tjOn);
        document.getElementById('tajweed-mini-legend')?.classList.toggle('hidden', !tjOn);
        reader.refreshTajweedDisplay();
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

  btnAudioQuick?.addEventListener('click', () => {
    audio.playFrom({ surah: reader.currentSurah || 1, ayah: reader.currentAyah || 1 });
  });
  btnAudioToggle?.addEventListener('click', () => audio.togglePlayPause());
  btnAudioRestart.addEventListener('click', () => audio.restartVerse());
  btnAudioPrev?.addEventListener('click', () => audio.prevVerse());
  btnAudioNext?.addEventListener('click', () => audio.nextVerse());
  btnAudioClose?.addEventListener('click', () => audio.stop());
  const openPlaybackOptions = () => {
    const snap = audio.getSnapshot();
    modals.openAudioSettings({
      snapshot: snap,
      defaultSurah: snap.active ? snap.surah : reader.currentSurah,
      defaultAyah: snap.active ? snap.ayah : reader.currentAyah,
    });
  };
  btnAudioSettings?.addEventListener('click', openPlaybackOptions);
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
  const initTjOn = Boolean(getState().tajweedEnabled);
  document.body.classList.toggle('tajweed-enabled', initTjOn);
  const miniLegend = document.getElementById('tajweed-mini-legend');
  miniLegend?.classList.toggle('hidden', !initTjOn);
  miniLegend?.addEventListener('click', () => {
    modals.openTajweedGuide();
  });

  // Single "Currently Reading" bookmark quick resume
  document.getElementById('btn-bookmark-resume').addEventListener('click', () => {
    const bm = getState().bookmark;
    const meta = getSurahMeta(bm.surah);
    reader.jumpTo({ page: bm.page, surah: bm.surah, ayah: bm.ayah, highlight: true });
    showToast(t('toastResumedBookmark', { surah: formatSurahName(meta), ref: `${bm.surah}:${bm.ayah}` }));
  });

  // Bottom quick layout chip (toggles Continuous Scroll <-> Classic Page View)
  document.getElementById('btn-layout-quick').addEventListener('click', () => {
    const mode = getState().readingMode === 'page' ? 'scroll' : 'page';
    reader.switchMode(mode);
    showToast(t(mode === 'page' ? 'toastModePage' : 'toastModeScroll'));
  });

  // Bottom quick theme chip (toggles Dark <-> preferred daytime theme: Light or Sepia)
  document.getElementById('btn-theme-quick').addEventListener('click', () => {
    const next = toggleLightDarkOverride();
    const toastKey = next === 'dark' ? 'toastDarkMode' : next === 'sepia' ? 'toastSepiaMode' : 'toastLightMode';
    showToast(t(toastKey));
  });

  // First-visit gentle gesture hint (deferred until onboarding is finished)
  if (!onboarding.shouldShow()) {
    scheduleGestureHint();
  }

  // Keyboard shortcuts for desktop/iPad hardware keyboards
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (onboarding.isOpen) {
      if (e.key === 'ArrowRight') onboarding.goToStep(onboarding.step + (isRtl() ? -1 : 1));
      else if (e.key === 'ArrowLeft') onboarding.goToStep(onboarding.step + (isRtl() ? 1 : -1));
      return;
    }
    if (e.key === 'Escape' && !audioRepeatMenu.classList.contains('hidden')) {
      toggleRepeatMenu(false);
      btnAudioRepeat.focus();
    } else if (e.key === 'Escape') {
      const settingsEl = document.getElementById('settings-modal');
      const navEl = document.getElementById('nav-modal');
      const shareEl = document.getElementById('share-modal');
      const audioEl = document.getElementById('audio-settings-modal');
      const tajweedEl = document.getElementById('tajweed-guide-modal');
      const resetEl = document.getElementById('reset-app-modal');
      const topDialog = [modals.unsaveModal, modals.noteModal, modals.deleteSavedModal, resetEl].find((el) => !el.classList.contains('hidden'));
      if (topDialog) {
        modals.closeOverlay(topDialog);
      } else if (tajweedEl && !tajweedEl.classList.contains('hidden')) {
        modals.closeOverlay(tajweedEl);
      } else if (audioEl && !audioEl.classList.contains('hidden')) {
        modals.closeOverlay(audioEl);
      } else if (shareEl && !shareEl.classList.contains('hidden')) {
        modals.closeOverlay(shareEl);
      } else if (!settingsEl.classList.contains('hidden')) {
        modals.closeOverlay(settingsEl);
      } else if (!navEl.classList.contains('hidden')) {
        modals.closeOverlay(navEl);
      } else if (sheet.isOpen) {
        if (sheet.moreMenu && !sheet.moreMenu.classList.contains('hidden')) {
          sheet.closeMoreMenu();
        } else {
          sheet.close();
        }
      }
    } else if (document.querySelector('.modal-overlay.open')) {
      return;
    } else if (sheet.isOpen && e.key === 'ArrowRight') {
      sheet.stepVerse(isRtl() ? -1 : 1);
    } else if (sheet.isOpen && e.key === 'ArrowLeft') {
      sheet.stepVerse(isRtl() ? 1 : -1);
    } else if (!sheet.isOpen && getState().readingMode === 'page') {
      if (e.key === 'ArrowLeft') reader.turnPage(1);
      else if (e.key === 'ArrowRight') reader.turnPage(-1);
    }
  });

  await reader.init();

  if (onboarding.shouldShow()) {
    onboarding.open();
  }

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
