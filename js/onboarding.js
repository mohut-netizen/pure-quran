import { escapeHtml } from './api.js';
import {
  applyDefaultTafsirForLanguage,
  getState,
  moveTranslationLastForArabic,
  setLanguage,
  setOnboardingCompleted,
  setTabOrder,
  setTypography,
  updateThemePrefs,
} from './store.js';
import { applyLanguageToDocument, t } from './i18n.js';
import { applyTheme } from './theme.js';

const TOTAL_STEPS = 2;

export class OnboardingController {
  constructor({ onLanguageChange, onModeChange, onSettingsSync, onComplete }) {
    this.onLanguageChange = onLanguageChange;
    this.onModeChange = onModeChange;
    this.onSettingsSync = onSettingsSync;
    this.onComplete = onComplete;

    this.overlay = document.getElementById('onboarding-overlay');
    this.stage = document.getElementById('ob-stage');
    this.dotsEl = document.getElementById('ob-dots');
    this.stepCounter = document.getElementById('ob-step-counter');
    this.btnSkip = document.getElementById('btn-ob-skip');
    this.btnBack = document.getElementById('btn-ob-back');
    this.btnNext = document.getElementById('btn-ob-next');

    this.isOpen = false;
    this.isReplay = false;
    this.step = 0;
    this.initialTabOrder = null;

    this.bindEvents();
  }

  shouldShow() {
    return !getState().onboardingCompleted;
  }

  bindEvents() {
    this.btnSkip.addEventListener('click', () => this.finish());
    this.btnBack.addEventListener('click', () => {
      if (this.step > 0) this.goToStep(this.step - 1);
    });
    this.btnNext.addEventListener('click', () => {
      if (this.step < TOTAL_STEPS - 1) {
        this.goToStep(this.step + 1);
      } else {
        this.finish();
      }
    });

    // Clickable step indicator dots
    this.dotsEl.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-ob-dot]');
      if (!dot) return;
      this.goToStep(Number(dot.dataset.obDot));
    });
  }

  open({ replay = false } = {}) {
    this.isReplay = replay;
    this.isOpen = true;
    this.step = 0;
    this.initialTabOrder = getState().tabOrder.slice();
    this.overlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.overlay.classList.add('open');
    });
    this.render();
  }

  finish() {
    if (!this.isOpen) return;
    this.isOpen = false;
    setOnboardingCompleted(true);
    this.overlay.classList.remove('open');
    setTimeout(() => {
      if (!this.isOpen) {
        this.overlay.classList.add('hidden');
      }
    }, 260);
    if (this.onSettingsSync) this.onSettingsSync();
    if (this.onComplete) this.onComplete({ isReplay: this.isReplay });
  }

  goToStep(idx) {
    this.step = Math.max(0, Math.min(TOTAL_STEPS - 1, idx));
    this.render();
  }

  selectLanguage(lang) {
    const next = lang === 'ar' ? 'ar' : 'en';
    const prev = getState().language;
    setLanguage(next);
    applyDefaultTafsirForLanguage(next);

    if (next === 'ar') {
      moveTranslationLastForArabic();
    } else if (prev === 'ar' && this.initialTabOrder) {
      const hasTransFirst = this.initialTabOrder[0] === 'translation';
      if (hasTransFirst) {
        setTabOrder(this.initialTabOrder);
      } else {
        const rest = getState().tabOrder.filter((id) => id !== 'translation');
        setTabOrder(['translation', ...rest]);
      }
    }

    applyLanguageToDocument();
    applyTheme();
    if (this.onLanguageChange) this.onLanguageChange(next);
    this.render();
  }

  buildStepContent() {
    const state = getState();
    const lang = state.language === 'ar' ? 'ar' : 'en';

    if (this.step === 0) {
      return `
        <div class="ob-crest">
          <img src="./icons/icon.svg" alt="" class="ob-logo" />
        </div>
        <h1 class="ob-title">${escapeHtml(t('obLangTitle'))}</h1>
        <p class="ob-subtitle">${escapeHtml(t('obLangSubtitle'))}</p>
        <div class="ob-lang-grid" role="group" aria-label="${escapeHtml(t('ariaLanguageMode'))}">
          <button type="button" class="ob-lang-card${lang === 'en' ? ' active' : ''}" data-ob-lang="en">
            <span class="ob-lang-glyph" lang="en">Aa</span>
            <span class="ob-lang-name" lang="en">English</span>
            <span class="ob-lang-sub" lang="en">${escapeHtml(t('obLangEnSub'))}</span>
          </button>
          <button type="button" class="ob-lang-card${lang === 'ar' ? ' active' : ''}" data-ob-lang="ar">
            <span class="ob-lang-glyph ob-lang-ar-glyph" lang="ar">ع</span>
            <span class="ob-lang-name" lang="ar">العربية</span>
            <span class="ob-lang-sub" lang="ar">${escapeHtml(t('obLangArSub'))}</span>
          </button>
        </div>
        <div class="ob-note">${escapeHtml(lang === 'ar' ? t('obLangNoteAr') : t('obLangNoteEn'))}</div>
      `;
    }

    const activeTheme = state.theme.mode === 'sepia' || state.theme.mode === 'dark' ? state.theme.mode : 'light';
    const isScroll = state.readingMode === 'scroll';

    return `
      <div class="ob-setup">
        <h2 class="ob-title">${escapeHtml(t('obSetupTitle'))}</h2>

        <div class="ob-setup-group">
          <span class="ob-setup-label">${escapeHtml(t('settingsReaderLayout'))}</span>
          <div class="segmented ob-segmented" role="group" aria-label="${escapeHtml(t('ariaDefaultReadingMode'))}">
            <button type="button" class="seg-btn${isScroll ? ' active' : ''}" data-ob-mode="scroll">${escapeHtml(t('modeScrollFull'))}</button>
            <button type="button" class="seg-btn${!isScroll ? ' active' : ''}" data-ob-mode="page">${escapeHtml(t('modePageFull'))}</button>
          </div>
        </div>

        <div class="ob-setup-group">
          <span class="ob-setup-label">${escapeHtml(t('settingsTheme'))}</span>
          <div class="ob-theme-grid" role="radiogroup" aria-label="${escapeHtml(t('ariaThemeMode'))}">
            <button type="button" class="theme-chip ob-theme-chip${activeTheme === 'light' ? ' active' : ''}" data-ob-theme="light">
              <span class="theme-swatch swatch-light"></span>
              <span>${escapeHtml(t('themeLight'))}</span>
            </button>
            <button type="button" class="theme-chip ob-theme-chip${activeTheme === 'sepia' ? ' active' : ''}" data-ob-theme="sepia">
              <span class="theme-swatch swatch-sepia"></span>
              <span>${escapeHtml(t('themeSepia'))}</span>
            </button>
            <button type="button" class="theme-chip ob-theme-chip${activeTheme === 'dark' ? ' active' : ''}" data-ob-theme="dark">
              <span class="theme-swatch swatch-dark"></span>
              <span>${escapeHtml(t('themeDark'))}</span>
            </button>
          </div>
        </div>

        <div class="ob-setup-group">
          <div class="slider-header ob-slider-header">
            <span class="ob-setup-label">${escapeHtml(t('arabicQuranText'))}</span>
            ${isScroll ? `<span id="ob-val-quran-size" class="slider-val">${escapeHtml(t('sizePx', { size: state.quranFontSize }))}</span>` : ''}
          </div>
          ${
            isScroll
              ? `
            <div class="slider-control-row ob-slider-row" dir="ltr">
              <span class="slider-glyph slider-glyph-sm slider-glyph-ar" aria-hidden="true" lang="ar">أ</span>
              <input id="ob-slider-quran-size" class="range-slider" type="range" min="22" max="50" step="1" value="${state.quranFontSize}" dir="ltr" />
              <span class="slider-glyph slider-glyph-lg slider-glyph-ar" aria-hidden="true" lang="ar">أ</span>
            </div>
            <div class="type-preview-arabic ob-arabic-preview" dir="rtl" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>
          `
              : `<div class="ob-note ob-page-fit-note">${escapeHtml(t('obSetupPageFitNote'))}</div>`
          }
        </div>
      </div>
    `;
  }

  render() {
    this.stage.innerHTML = this.buildStepContent();

    // Bind Step 1 language cards
    this.stage.querySelectorAll('[data-ob-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectLanguage(btn.dataset.obLang);
      });
    });

    // Bind Step 2 reading mode buttons
    this.stage.querySelectorAll('[data-ob-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.obMode;
        if (this.onModeChange) this.onModeChange(mode);
        if (this.onSettingsSync) this.onSettingsSync();
        this.render();
      });
    });

    // Bind Step 2 theme buttons
    this.stage.querySelectorAll('[data-ob-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.obTheme;
        updateThemePrefs({ mode: choice, overrideTheme: null, overrideUntil: null });
        applyTheme();
        if (this.onSettingsSync) this.onSettingsSync();
        this.stage.querySelectorAll('[data-ob-theme]').forEach((b) => {
          b.classList.toggle('active', b.dataset.obTheme === choice);
        });
      });
    });

    // Bind Step 2 Arabic text size slider (Continuous Scroll only)
    const sizeSlider = this.stage.querySelector('#ob-slider-quran-size');
    const sizeVal = this.stage.querySelector('#ob-val-quran-size');
    if (sizeSlider) {
      sizeSlider.addEventListener('input', () => {
        const val = Number(sizeSlider.value);
        setTypography({ quranFontSize: val });
        document.documentElement.style.setProperty('--quran-font-size', `${val}px`);
        if (sizeVal) sizeVal.textContent = t('sizePx', { size: val });
      });
    }

    // Update indicator dots
    this.dotsEl.innerHTML = Array.from({ length: TOTAL_STEPS }, (_, idx) =>
      `<button type="button" class="ob-dot${idx === this.step ? ' active' : ''}" data-ob-dot="${idx}" aria-label="${escapeHtml(t('obStepCounter', { step: idx + 1, total: TOTAL_STEPS }))}"></button>`
    ).join('');

    this.stepCounter.textContent = t('obStepCounter', { step: this.step + 1, total: TOTAL_STEPS });
    this.btnSkip.textContent = t('obSkip');
    this.btnSkip.classList.toggle('hidden', this.step === TOTAL_STEPS - 1);

    this.btnBack.textContent = t('obBack');
    this.btnBack.classList.toggle('invisible', this.step === 0);

    this.btnNext.textContent = this.step === 0 ? t('obGetStarted') : t('obStartReading');
  }
}
