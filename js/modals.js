import { JUZ_LIST, SURAHS, TAFSIR_CATALOG, TOTAL_PAGES } from './meta.js';
import { escapeHtml } from './api.js';
import {
  getOrderedTabs,
  getState,
  setDisplayPrefs,
  setTabOrder,
  setTafsirOrder,
  setTypography,
  updateThemePrefs,
} from './store.js';
import { applyTheme, clearThemeOverride, getScheduleSummary } from './theme.js';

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
  return `Page ${p} · ${surah.en} · Juz ${juz.j}`;
}

export class ModalsController {
  constructor({ onNavigate, onModeChange, onSettingsChange, onToast }) {
    this.onNavigate = onNavigate;
    this.onModeChange = onModeChange;
    this.onSettingsChange = onSettingsChange;
    this.onToast = onToast;

    this.navModal = document.getElementById('nav-modal');
    this.settingsModal = document.getElementById('settings-modal');

    this.surahSearch = document.getElementById('surah-search-input');
    this.surahList = document.getElementById('surah-list');
    this.juzGrid = document.getElementById('juz-grid');
    this.pageJumpInput = document.getElementById('page-jump-input');
    this.pageJumpSlider = document.getElementById('page-jump-slider');
    this.pageJumpPreview = document.getElementById('page-jump-preview');
    this.btnPageJumpGo = document.getElementById('btn-page-jump-go');

    this.bindModalChrome();
    this.initNavigationModal();
    this.initSettingsModal();
  }

  bindModalChrome() {
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.closeModal)?.classList.add('hidden');
      });
    });

    [this.navModal, this.settingsModal].forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.add('hidden');
      });
    });
  }

  openNav(currentPage = 1) {
    this.pageJumpInput.value = String(currentPage);
    this.pageJumpSlider.value = String(currentPage);
    this.pageJumpPreview.textContent = getPageSummary(currentPage);
    this.navModal.classList.remove('hidden');
  }

  openSettings() {
    this.syncSettingsUI();
    this.settingsModal.classList.remove('hidden');
  }

  initNavigationModal() {
    // Modal tab switching
    document.querySelectorAll('[data-nav-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.navTab;
        document.querySelectorAll('[data-nav-tab]').forEach((t) => t.classList.toggle('active', t === tab));
        document.getElementById('nav-panel-surah').classList.toggle('hidden', target !== 'surah');
        document.getElementById('nav-panel-juz').classList.toggle('hidden', target !== 'juz');
        document.getElementById('nav-panel-page').classList.toggle('hidden', target !== 'page');
      });
    });

    // Surah list + live filter
    this.renderSurahList('');
    this.surahSearch.addEventListener('input', () => {
      this.renderSurahList(this.surahSearch.value.trim());
    });

    // Juz grid
    this.juzGrid.innerHTML = JUZ_LIST.map(
      (j) => `
      <button type="button" class="juz-card" data-juz-page="${j.p}" data-juz-surah="${j.s}" data-juz-ayah="${j.a}">
        <div class="juz-card-num">Juz ${j.j}</div>
        <div class="juz-card-sub">${escapeHtml(j.en)} ${j.s}:${j.a}</div>
        <div class="juz-card-page">Page ${j.p}</div>
      </button>
    `
    ).join('');
    this.juzGrid.querySelectorAll('.juz-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.navModal.classList.add('hidden');
        this.onNavigate({
          page: Number(card.dataset.juzPage),
          surah: Number(card.dataset.juzSurah),
          ayah: Number(card.dataset.juzAyah),
        });
      });
    });

    // Page jump input & slider
    const syncPreview = (val) => {
      const p = Math.max(1, Math.min(TOTAL_PAGES, Number(val) || 1));
      this.pageJumpInput.value = String(p);
      this.pageJumpSlider.value = String(p);
      this.pageJumpPreview.textContent = getPageSummary(p);
    };
    this.pageJumpInput.addEventListener('input', () => {
      const p = Number(this.pageJumpInput.value);
      if (p >= 1 && p <= TOTAL_PAGES) {
        this.pageJumpSlider.value = String(p);
        this.pageJumpPreview.textContent = getPageSummary(p);
      }
    });
    this.pageJumpSlider.addEventListener('input', () => syncPreview(this.pageJumpSlider.value));

    this.btnPageJumpGo.addEventListener('click', () => {
      const p = Math.max(1, Math.min(TOTAL_PAGES, Number(this.pageJumpInput.value) || 1));
      this.navModal.classList.add('hidden');
      this.onNavigate({ page: p });
    });

    document.querySelectorAll('[data-jump-page]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const p = Number(chip.dataset.jumpPage);
        this.navModal.classList.add('hidden');
        this.onNavigate({ page: p });
      });
    });
  }

  renderSurahList(query) {
    const q = query.toLowerCase();
    const matches = SURAHS.filter((s) => {
      if (!q) return true;
      return (
        String(s.n) === q ||
        s.en.toLowerCase().includes(q) ||
        s.tr.toLowerCase().includes(q) ||
        s.ar.includes(query)
      );
    });

    this.surahList.innerHTML = matches.length
      ? matches
          .map(
            (s) => `
          <button type="button" class="surah-row" data-surah-num="${s.n}" data-surah-page="${s.p}">
            <span class="surah-num-badge">${s.n}</span>
            <span class="surah-row-info">
              <div class="surah-row-name">${escapeHtml(s.en)}</div>
              <div class="surah-row-sub">${escapeHtml(s.tr)} · ${s.type} · ${s.v} ayahs</div>
            </span>
            <span class="surah-row-right">
              <div class="surah-row-ar" dir="rtl" lang="ar">${escapeHtml(s.ar)}</div>
              <div class="surah-row-page">p. ${s.p}</div>
            </span>
          </button>
        `
          )
          .join('')
      : `<div class="empty-state">No surah matches "${escapeHtml(query)}".</div>`;

    this.surahList.querySelectorAll('.surah-row').forEach((row) => {
      row.addEventListener('click', () => {
        this.navModal.classList.add('hidden');
        this.onNavigate({
          page: Number(row.dataset.surahPage),
          surah: Number(row.dataset.surahNum),
          ayah: 1,
        });
      });
    });
  }

  initSettingsModal() {
    // Reading Mode buttons
    document.querySelectorAll('[data-setting-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.settingMode;
        this.onModeChange(mode);
        this.syncSettingsUI();
      });
    });

    // Display toggles
    document.getElementById('toggle-break-meta').addEventListener('change', (e) => {
      setDisplayPrefs({ showBreakMeta: e.target.checked });
      this.onSettingsChange('displayPrefs');
    });
    document.getElementById('toggle-tafsir-pills').addEventListener('change', (e) => {
      setDisplayPrefs({ showTafsirPills: e.target.checked });
      this.onSettingsChange('displayPrefs');
    });

    // Typography sliders
    const qSlider = document.getElementById('slider-quran-size');
    const sSlider = document.getElementById('slider-study-size');
    qSlider.addEventListener('input', () => {
      const val = Number(qSlider.value);
      setTypography({ quranFontSize: val });
      document.documentElement.style.setProperty('--quran-font-size', `${val}px`);
      document.getElementById('val-quran-size').textContent = `${val} px`;
    });
    sSlider.addEventListener('input', () => {
      const val = Number(sSlider.value);
      setTypography({ studyFontSize: val });
      document.documentElement.style.setProperty('--study-font-size', `${val}px`);
      document.getElementById('val-study-size').textContent = `${val} px`;
    });

    // Theme mode selector
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        updateThemePrefs({ mode: btn.dataset.themeChoice, overrideTheme: null, overrideUntil: null });
        applyTheme();
        this.syncSettingsUI();
      });
    });

    document.getElementById('btn-clear-override').addEventListener('click', () => {
      clearThemeOverride();
      this.syncSettingsUI();
      this.onToast('Resumed scheduled theme');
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
        status.textContent = 'Geolocation unavailable';
        return;
      }
      status.textContent = 'Detecting…';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(2));
          const lng = Number(pos.coords.longitude.toFixed(2));
          updateThemePrefs({ lat, lng, overrideTheme: null, overrideUntil: null });
          latIn.value = String(lat);
          lngIn.value = String(lng);
          status.textContent = 'Location saved locally';
          applyTheme();
          this.syncSettingsUI();
        },
        () => {
          status.textContent = 'Permission denied (using estimate)';
        },
        { timeout: 8000 }
      );
    });
  }

  syncSettingsUI() {
    const state = getState();
    document.querySelectorAll('[data-setting-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.settingMode === state.readingMode);
    });
    document.getElementById('toggle-break-meta').checked = state.showBreakMeta;
    document.getElementById('toggle-tafsir-pills').checked = state.showTafsirPills;

    document.getElementById('slider-quran-size').value = String(state.quranFontSize);
    document.getElementById('val-quran-size').textContent = `${state.quranFontSize} px`;
    document.getElementById('slider-study-size').value = String(state.studyFontSize);
    document.getElementById('val-study-size').textContent = `${state.studyFontSize} px`;

    // Theme controls
    document.querySelectorAll('[data-theme-choice]').forEach((b) => {
      b.classList.toggle('active', b.dataset.themeChoice === state.theme.mode);
    });
    const ovBanner = document.getElementById('theme-override-banner');
    ovBanner.classList.toggle('hidden', !state.theme.overrideTheme);
    if (state.theme.overrideTheme) {
      document.getElementById('theme-override-text').textContent =
        state.theme.mode === 'auto'
          ? `Override (${state.theme.overrideTheme}) active until next scheduled switch.`
          : `Override (${state.theme.overrideTheme}) active from double-tap.`;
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
    document.getElementById('schedule-summary').textContent = getScheduleSummary();

    this.renderTabOrderList();
    this.renderTafsirStackList();
  }

  renderTabOrderList() {
    const container = document.getElementById('tab-order-list');
    const ordered = getOrderedTabs();
    container.innerHTML = ordered
      .map(
        (t, idx) => `
        <div class="reorder-item">
          <span class="reorder-rank${idx === 0 ? ' is-first' : ''}">${idx + 1}</span>
          <div class="reorder-info">
            <div class="reorder-title">${escapeHtml(t.label)}${idx === 0 ? ' <span class="lang-badge">Default</span>' : ''}</div>
            <div class="reorder-sub">${escapeHtml(t.description)}</div>
          </div>
          <div class="reorder-controls">
            <button type="button" class="move-btn" data-tab-move="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move up">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="18 15 12 9 6 15"/></svg>
            </button>
            <button type="button" class="move-btn" data-tab-move="${idx}" data-dir="1" ${idx === ordered.length - 1 ? 'disabled' : ''} aria-label="Move down">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
          </div>
        </div>
      `
      )
      .join('');

    container.querySelectorAll('[data-tab-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.tabMove);
        const dir = Number(btn.dataset.dir);
        const nextOrder = getState().tabOrder.slice();
        const swap = idx + dir;
        if (swap < 0 || swap >= nextOrder.length) return;
        [nextOrder[idx], nextOrder[swap]] = [nextOrder[swap], nextOrder[idx]];
        setTabOrder(nextOrder);
        this.renderTabOrderList();
        this.onSettingsChange('tabOrder');
      });
    });
  }

  renderTafsirStackList() {
    const container = document.getElementById('tafsir-stack-list');
    const byId = new Map(TAFSIR_CATALOG.map((b) => [b.id, b]));
    const order = getState().tafsirOrder;

    container.innerHTML = order
      .map((entry, idx) => {
        const book = byId.get(entry.id);
        if (!book) return '';
        return `
          <div class="reorder-item${entry.enabled ? '' : ' disabled-item'}">
            <input type="checkbox" class="ios-switch" data-tafsir-toggle="${idx}" ${entry.enabled ? 'checked' : ''} aria-label="Enable ${escapeHtml(book.name)}" />
            <div class="reorder-info">
              <div class="reorder-title" dir="ltr">
                <bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.name)}</bdi>
                <span class="lang-badge ${book.lang === 'ar' ? 'ar' : ''}">${book.lang.toUpperCase()}</span>
              </div>
              <div class="reorder-sub" dir="ltr"><bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.author)}</bdi></div>
            </div>
            <div class="reorder-controls">
              <button type="button" class="move-btn" data-tafsir-move="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move up">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="18 15 12 9 6 15"/></svg>
              </button>
              <button type="button" class="move-btn" data-tafsir-move="${idx}" data-dir="1" ${idx === order.length - 1 ? 'disabled' : ''} aria-label="Move down">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('[data-tafsir-toggle]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.dataset.tafsirToggle);
        const next = getState().tafsirOrder.map((item) => ({ ...item }));
        next[idx].enabled = cb.checked;
        setTafsirOrder(next);
        this.renderTafsirStackList();
        this.onSettingsChange('tafsirOrder');
      });
    });

    container.querySelectorAll('[data-tafsir-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.tafsirMove);
        const dir = Number(btn.dataset.dir);
        const next = getState().tafsirOrder.map((item) => ({ ...item }));
        const swap = idx + dir;
        if (swap < 0 || swap >= next.length) return;
        [next[idx], next[swap]] = [next[swap], next[idx]];
        setTafsirOrder(next);
        this.renderTafsirStackList();
        this.onSettingsChange('tafsirOrder');
      });
    });
  }
}
