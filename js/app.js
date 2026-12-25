import { getSurahMeta } from './meta.js';
import { dismissHint, getState } from './store.js';
import { initTheme, toggleLightDarkOverride } from './theme.js';
import { QuranReader } from './reader.js';
import { VerseSheet } from './sheet.js';
import { ModalsController } from './modals.js';

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 2200);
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

function updateHud({ surah, page, juz }) {
  const meta = getSurahMeta(surah);
  document.getElementById('hud-surah').textContent = meta.en;
  document.getElementById('hud-meta').textContent = `Juz ${juz} · Page ${page}`;
  document.getElementById('bottom-page-label').textContent = `Page ${page} of 604`;
  document.getElementById('bottom-juz-label').textContent = `Juz ${juz}`;
  const scrubber = document.getElementById('page-scrubber');
  if (scrubber && document.activeElement !== scrubber) {
    scrubber.value = String(page);
  }
}

async function boot() {
  applyTypographyVars();
  initTheme();
  updateBookmarkPill();

  let reader;
  let sheet;
  let modals;

  sheet = new VerseSheet({
    onClose: (lastStudied) => {
      reader.setSelectedVerse(null, null);
      if (lastStudied) {
        reader.jumpTo({
          page: lastStudied.page,
          surah: lastStudied.surah,
          ayah: lastStudied.ayah,
          highlight: true,
        });
      }
    },
    onBookmarkChange: () => {
      updateBookmarkPill();
      reader.refreshBookmarkHighlights();
    },
    onToast: showToast,
  });

  reader = new QuranReader({
    onOpenVerse: (ref) => sheet.open(ref),
    onToast: showToast,
    onHudUpdate: updateHud,
  });

  modals = new ModalsController({
    onNavigate: ({ page, surah, ayah }) => {
      reader.jumpTo({ page, surah, ayah, highlight: Boolean(surah && ayah) });
    },
    onModeChange: (mode) => {
      reader.switchMode(mode);
    },
    onSettingsChange: (key) => {
      if (key === 'displayPrefs') {
        reader.refreshBreakLabels();
        sheet.syncTafsirJumpBar();
      } else if (key === 'tabOrder') {
        sheet.refreshTabsIfOrderChanged();
      } else if (key === 'tafsirOrder') {
        if (sheet.isOpen) {
          sheet.syncTafsirJumpBar();
          sheet.loadVerseContent();
        }
      }
    },
    onToast: showToast,
  });

  // Top & bottom chrome controls
  document.getElementById('btn-nav-jump').addEventListener('click', () => {
    modals.openNav(reader.currentPage);
  });
  document.getElementById('btn-settings').addEventListener('click', () => {
    modals.openSettings();
  });
  document.getElementById('btn-mode-toggle').addEventListener('click', () => {
    const next = getState().readingMode === 'scroll' ? 'page' : 'scroll';
    reader.switchMode(next);
    showToast(next === 'page' ? 'Classic Page View' : 'Continuous Scroll');
  });
  document.querySelectorAll('[data-mode-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      reader.switchMode(btn.dataset.modePick);
    });
  });

  // Single "Currently Reading" bookmark quick resume
  document.getElementById('btn-bookmark-resume').addEventListener('click', () => {
    const bm = getState().bookmark;
    const meta = getSurahMeta(bm.surah);
    reader.jumpTo({ page: bm.page, surah: bm.surah, ayah: bm.ayah, highlight: true });
    showToast(`Resumed ${meta.en} ${bm.surah}:${bm.ayah}`);
  });

  // Bottom quick page scrubber
  const scrubber = document.getElementById('page-scrubber');
  scrubber.addEventListener('change', () => {
    reader.jumpTo({ page: Number(scrubber.value) });
  });

  // Bottom quick theme chip
  document.getElementById('btn-theme-quick').addEventListener('click', () => {
    const next = toggleLightDarkOverride();
    showToast(next === 'dark' ? 'Dark mode' : 'Light mode');
  });

  // First-visit gentle gesture hint (auto-fades after 6s so reading stays clutter-free)
  const hint = document.getElementById('gesture-hint');
  if (!getState().hintDismissed) {
    let hideTimer = null;
    const dismiss = () => {
      if (hideTimer) clearTimeout(hideTimer);
      hint.classList.add('hidden');
      dismissHint();
    };
    setTimeout(() => {
      hint.classList.remove('hidden');
      hideTimer = setTimeout(dismiss, 6000);
    }, 1000);
    document.getElementById('btn-dismiss-hint').addEventListener('click', dismiss);
  }

  // Keyboard shortcuts for desktop/iPad hardware keyboards
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'Escape') {
      if (sheet.isOpen) sheet.close();
      else {
        document.getElementById('nav-modal').classList.add('hidden');
        document.getElementById('settings-modal').classList.add('hidden');
      }
    } else if (sheet.isOpen && e.key === 'ArrowRight') {
      sheet.stepVerse(1);
    } else if (sheet.isOpen && e.key === 'ArrowLeft') {
      sheet.stepVerse(-1);
    } else if (!sheet.isOpen && getState().readingMode === 'page') {
      if (e.key === 'ArrowLeft') reader.turnPage(1);
      else if (e.key === 'ArrowRight') reader.turnPage(-1);
    }
  });

  await reader.init();

  // Register Service Worker for offline PWA support
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
