import { JUZ_LIST, SURAHS, TAFSIR_CATALOG, TOTAL_PAGES, getSurahMeta } from './meta.js';
import { escapeHtml } from './api.js';
import {
  getHiddenTabs,
  getState,
  getVisibleTabs,
  moveTranslationLastForArabic,
  resetTabsToDefault,
  setDisplayPrefs,
  setLanguage,
  setTafsirOrder,
  setTabVisibility,
  setTypography,
  setVisibleTabOrder,
  updateThemePrefs,
} from './store.js';
import { applyTheme, clearThemeOverride, getScheduleSummary, resolveTheme } from './theme.js';
import { attachVerticalDragReorder } from './drag.js';
import {
  applyLanguageToDocument,
  formatRevelationType,
  formatSurahName,
  formatTab,
  formatThemeName,
  isRtl,
  t,
} from './i18n.js';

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

export class ModalsController {
  constructor({ onNavigate, onModeChange, onSettingsChange, onReplayOnboarding, onToast }) {
    this.onNavigate = onNavigate;
    this.onModeChange = onModeChange;
    this.onSettingsChange = onSettingsChange;
    this.onReplayOnboarding = onReplayOnboarding;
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
    this.solarStatusKey = 'solarLocal';
    this.currentSettingsPage = 'main';
    this.detachTabDrag = null;
    this.detachTafsirDrag = null;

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

  openSettings(page = 'main') {
    this.syncSettingsUI();
    this.showSettingsPage(page);
    this.settingsModal.classList.remove('hidden');
  }

  showSettingsPage(pageId = 'main') {
    this.currentSettingsPage = pageId;
    document.querySelectorAll('[data-settings-page]').forEach((el) => {
      el.classList.toggle('hidden', el.dataset.settingsPage !== pageId);
    });
    const backBtn = document.getElementById('btn-settings-back');
    const titleEl = document.getElementById('settings-modal-title');
    backBtn?.classList.toggle('hidden', pageId === 'main');
    if (titleEl) {
      const titleMap = {
        main: 'settings',
        general: 'settingsCatGeneral',
        display: 'settingsCatDisplay',
        'study-tabs': 'settingsCatStudyTabs',
        tafsir: 'settingsCatTafsir',
      };
      titleEl.textContent = t(titleMap[pageId] || 'settings');
    }
    const body = document.getElementById('settings-modal-body');
    if (body) body.scrollTop = 0;
  }

  updateSettingsMenuSummaries() {
    const state = getState();
    const langLabel = state.language === 'ar' ? t('langArabic') : t('langEnglish');
    const modeLabel = state.readingMode === 'page' ? t('modePageFull') : t('modeScrollFull');
    const subGeneral = document.getElementById('settings-sub-general');
    if (subGeneral) {
      subGeneral.textContent = t('settingsCatGeneralSub', { lang: langLabel, mode: modeLabel });
    }

    const subDisplay = document.getElementById('settings-sub-display');
    if (subDisplay) {
      subDisplay.textContent = t('settingsCatDisplaySub', {
        theme: formatThemeName(resolveTheme()),
        qSize: state.quranFontSize,
        sSize: state.studyFontSize,
      });
    }

    const visibleTabs = getVisibleTabs().map(formatTab);
    const subTabs = document.getElementById('settings-sub-study-tabs');
    if (subTabs) {
      subTabs.textContent = t('settingsCatStudyTabsSub', {
        count: visibleTabs.length,
        first: visibleTabs[0]?.label || '',
      });
    }

    const enabledTafsirCount = state.tafsirOrder.filter((b) => b.enabled).length;
    const subTafsir = document.getElementById('settings-sub-tafsir');
    if (subTafsir) {
      subTafsir.textContent = t('settingsCatTafsirSub', { count: enabledTafsirCount });
    }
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
    this.renderJuzGrid();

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

  renderJuzGrid() {
    this.juzGrid.innerHTML = JUZ_LIST.map((j) => {
      const meta = getSurahMeta(j.s);
      return `
      <button type="button" class="juz-card" data-juz-page="${j.p}" data-juz-surah="${j.s}" data-juz-ayah="${j.a}">
        <div class="juz-card-num">${escapeHtml(t('juzLabel', { juz: j.j }))}</div>
        <div class="juz-card-sub">${escapeHtml(formatSurahName(meta))} ${j.s}:${j.a}</div>
        <div class="juz-card-page">${escapeHtml(t('pageLabel', { page: j.p }))}</div>
      </button>
    `;
    }).join('');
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
  }

  renderSurahList(query) {
    const q = query.toLowerCase();
    const rtl = isRtl();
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
              <div class="surah-row-name">${escapeHtml(rtl ? s.ar : s.en)}</div>
              <div class="surah-row-sub">${rtl ? '' : `${escapeHtml(s.tr)} · `}${escapeHtml(formatRevelationType(s.type))} · ${escapeHtml(t('ayahsCount', { count: s.v }))}</div>
            </span>
            <span class="surah-row-right">
              <div class="surah-row-ar" dir="${rtl ? 'ltr' : 'rtl'}" lang="${rtl ? 'en' : 'ar'}">${escapeHtml(rtl ? s.en : s.ar)}</div>
              <div class="surah-row-page">${escapeHtml(t('pageAbbrev', { page: s.p }))}</div>
            </span>
          </button>
        `
          )
          .join('')
      : `<div class="empty-state">${escapeHtml(t('noSurahMatch', { query }))}</div>`;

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
    // Drill-in sub-page navigation
    document.querySelectorAll('[data-settings-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.showSettingsPage(btn.dataset.settingsNav);
      });
    });
    document.getElementById('btn-settings-back')?.addEventListener('click', () => {
      this.showSettingsPage('main');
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
        let tabOrderChanged = false;
        if (nextLang === 'ar') {
          moveTranslationLastForArabic();
          tabOrderChanged = true;
        }
        applyLanguageToDocument();
        applyTheme();
        this.renderSurahList(this.surahSearch.value.trim());
        this.renderJuzGrid();
        this.pageJumpPreview.textContent = getPageSummary(Number(this.pageJumpInput.value) || 1);
        this.syncSettingsUI();
        this.onSettingsChange('language');
        if (tabOrderChanged) {
          this.onSettingsChange('tabOrder');
          this.onToast(t('toastArabicTafsirFirst'));
        }
      });
    });

    // Replay App Tour / Onboarding
    const replayBtn = document.getElementById('btn-replay-onboarding');
    if (replayBtn) {
      replayBtn.addEventListener('click', () => {
        this.settingsModal.classList.add('hidden');
        if (this.onReplayOnboarding) this.onReplayOnboarding();
      });
    }

    // Reading Mode buttons
    document.querySelectorAll('[data-setting-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.settingMode;
        this.onModeChange(mode);
        this.syncSettingsUI();
      });
    });

    // Display toggles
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
      document.getElementById('val-quran-size').textContent = t('sizePx', { size: val });
    });
    sSlider.addEventListener('input', () => {
      const val = Number(sSlider.value);
      setTypography({ studyFontSize: val });
      document.documentElement.style.setProperty('--study-font-size', `${val}px`);
      document.getElementById('val-study-size').textContent = t('sizePx', { size: val });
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

  syncSettingsUI() {
    const state = getState();
    document.querySelectorAll('[data-lang-choice]').forEach((b) => {
      b.classList.toggle('active', b.dataset.langChoice === state.language);
    });
    document.querySelectorAll('[data-setting-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.settingMode === state.readingMode);
    });
    document.getElementById('toggle-tafsir-pills').checked = state.showTafsirPills;

    document.getElementById('slider-quran-size').value = String(state.quranFontSize);
    document.getElementById('val-quran-size').textContent = t('sizePx', { size: state.quranFontSize });
    document.getElementById('slider-study-size').value = String(state.studyFontSize);
    document.getElementById('val-study-size').textContent = t('sizePx', { size: state.studyFontSize });

    // Theme controls
    document.querySelectorAll('[data-theme-choice]').forEach((b) => {
      b.classList.toggle('active', b.dataset.themeChoice === state.theme.mode);
    });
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
    this.showSettingsPage(this.currentSettingsPage);
    this.updateSettingsMenuSummaries();

    this.renderTabOrderList();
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
    const previewEl = document.getElementById('study-tabs-preview');
    const hiddenSection = document.getElementById('hidden-tabs-section');
    const hiddenList = document.getElementById('hidden-tabs-list');

    const visible = getVisibleTabs().map(formatTab);
    const hidden = getHiddenTabs().map(formatTab);
    const isOnlyOne = visible.length <= 1;

    // Live Hold Menu Preview bar
    if (previewEl) {
      previewEl.innerHTML = visible
        .map(
          (tab, idx) =>
            `<span class="study-preview-pill${idx === 0 ? ' active' : ''}">${escapeHtml(tab.shortLabel)}</span>`
        )
        .join('');
    }

    // Active (visible) tabs — hold & drag reorderable + hide button + up/down fallback
    container.innerHTML = visible
      .map(
        (tItem, idx) => `
        <div class="reorder-item" data-drag-id="${tItem.id}">
          ${this.dragHandleMarkup()}
          <span class="reorder-rank${idx === 0 ? ' is-first' : ''}">${idx + 1}</span>
          <div class="reorder-info">
            <div class="reorder-title">${escapeHtml(tItem.label)}${idx === 0 ? ` <span class="lang-badge">${escapeHtml(t('defaultBadge'))}</span>` : ''}</div>
            <div class="reorder-sub">${escapeHtml(tItem.description)}</div>
          </div>
          <div class="reorder-controls">
            <button type="button" class="move-btn" data-tab-move="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="${escapeHtml(t('ariaMoveUp'))}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="18 15 12 9 6 15"/></svg>
            </button>
            <button type="button" class="move-btn" data-tab-move="${idx}" data-dir="1" ${idx === visible.length - 1 ? 'disabled' : ''} aria-label="${escapeHtml(t('ariaMoveDown'))}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <button type="button" class="move-btn hide-tab-btn" data-tab-hide="${tItem.id}" ${isOnlyOne ? 'disabled' : ''} aria-label="${escapeHtml(t('ariaHideTab', { name: tItem.label }))}" title="${escapeHtml(t('ariaHideTab', { name: tItem.label }))}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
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
        const nextVisible = visible.map((v) => v.id);
        const swap = idx + dir;
        if (swap < 0 || swap >= nextVisible.length) return;
        [nextVisible[idx], nextVisible[swap]] = [nextVisible[swap], nextVisible[idx]];
        setVisibleTabOrder(nextVisible);
        this.renderTabOrderList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tabOrder');
      });
    });

    container.querySelectorAll('[data-tab-hide]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ok = setTabVisibility(btn.dataset.tabHide, false);
        if (!ok) {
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

    // Hidden tabs section
    if (hiddenSection && hiddenList) {
      hiddenSection.classList.toggle('hidden', hidden.length === 0);
      hiddenList.innerHTML = hidden
        .map(
          (tItem) => `
          <div class="reorder-item disabled-item">
            <div class="reorder-info">
              <div class="reorder-title">${escapeHtml(tItem.label)}</div>
              <div class="reorder-sub">${escapeHtml(tItem.description)}</div>
            </div>
            <button type="button" class="secondary-btn add-tab-btn" data-tab-show="${tItem.id}" aria-label="${escapeHtml(t('ariaShowTab', { name: tItem.label }))}">+ ${escapeHtml(t('btnAddTab'))}</button>
          </div>
        `
        )
        .join('');

      hiddenList.querySelectorAll('[data-tab-show]').forEach((btn) => {
        btn.addEventListener('click', () => {
          setTabVisibility(btn.dataset.tabShow, true);
          this.renderTabOrderList();
          this.updateSettingsMenuSummaries();
          this.onSettingsChange('tabOrder');
        });
      });
    }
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
          <div class="reorder-item${entry.enabled ? '' : ' disabled-item'}" data-drag-id="${book.id}">
            ${this.dragHandleMarkup()}
            <input type="checkbox" class="ios-switch" data-tafsir-toggle="${idx}" ${entry.enabled ? 'checked' : ''} aria-label="${escapeHtml(t('ariaEnableBook', { name: book.name }))}" />
            <div class="reorder-info">
              <div class="reorder-title">
                <bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.name)}</bdi>
                <span class="lang-badge ${book.lang === 'ar' ? 'ar' : ''}">${book.lang.toUpperCase()}</span>
              </div>
              <div class="reorder-sub"><bdi dir="${book.dir}" lang="${book.lang}">${escapeHtml(book.author)}</bdi></div>
            </div>
            <div class="reorder-controls">
              <button type="button" class="move-btn" data-tafsir-move="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="${escapeHtml(t('ariaMoveUp'))}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="18 15 12 9 6 15"/></svg>
              </button>
              <button type="button" class="move-btn" data-tafsir-move="${idx}" data-dir="1" ${idx === order.length - 1 ? 'disabled' : ''} aria-label="${escapeHtml(t('ariaMoveDown'))}">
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
        this.updateSettingsMenuSummaries();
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
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tafsirOrder');
      });
    });

    if (this.detachTafsirDrag) this.detachTafsirDrag();
    this.detachTafsirDrag = attachVerticalDragReorder(container, {
      onReorder: (newIds) => {
        const byEntryId = new Map(getState().tafsirOrder.map((item) => [item.id, item]));
        const next = newIds.map((id) => ({ ...byEntryId.get(id) })).filter((i) => i && i.id);
        setTafsirOrder(next);
        this.renderTafsirStackList();
        this.updateSettingsMenuSummaries();
        this.onSettingsChange('tafsirOrder');
      },
    });
  }
}
