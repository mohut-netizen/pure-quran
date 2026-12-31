import { escapeHtml } from './api.js';
import {
  applyFirstRunDefaults,
  getReadingMode,
  getState,
  mouseQuery,
  setLanguage,
  setOnboardingCompleted,
  setTypography,
  updateThemePrefs,
} from './store.js';
import { applyLanguageToDocument, t } from './i18n.js';
import { applyTheme } from './theme.js';

const TOTAL_STEPS = 3;

const MODES = [
  ['scroll', 'modeScrollFull'],
  ['page', 'modePageFull'],
  ['translation', 'modeTranslationFull'],
];

const modeName = (icon, label, cls = '') =>
  `<svg class="mode-icon ${cls}" aria-hidden="true"><use href="#icon-mode-${icon}"/></svg><span class="${cls}">${escapeHtml(t(label))}</span>`;

const GESTURES = [
  {
    title: 'obGestureTap',
    desc: 'obGestureTapDesc',
    icon: '<path d="M8 13V4.5a1.5 1.5 0 0 1 3 0V12M11 11.5v-2a1.5 1.5 0 0 1 3 0V12M14 10.5a1.5 1.5 0 0 1 3 0V12M17 11.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-1.792a6 6 0 0 1-5.012-2.7L7 19c-.312-.479-1.407-2.388-3.286-5.728a1.5 1.5 0 0 1 .536-2.022 1.867 1.867 0 0 1 2.28.28L8 13M5 3 4 2M4 7H3M14 3l1-1M15 6h1"/>',
  },
  {
    title: 'obGestureDouble',
    desc: 'obGestureDoubleDesc',
    icon: '<path d="M6.5 3.5h11a2 2 0 0 1 2 2V14l-6 6.5h-7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M19 14h-3.5a2 2 0 0 0-2 2v4M8.2 7.8h7.6M8.2 11.2h5"/>',
  },
  {
    title: 'obGestureHold',
    desc: 'obGestureHoldDesc',
    icon: '<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20"/>',
  },
];

// What differs with a mouse
const MOUSE_GESTURES = [
  { ...GESTURES[2], title: 'obMouseStudy', desc: 'obMouseStudyDesc' },
  {
    title: 'obMouseWord',
    desc: 'obMouseWordDesc',
    icon: '<path d="M9 9l5 12 1.8-5.2L21 14 9 9zM7.2 2.2 8 5.1M5.1 8l-2.9-.8M14 4.1 12 6M6 12l-1.9 2"/>',
  },
  {
    title: 'obMouseHide',
    desc: 'obMouseHideDesc',
    icon: '<path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.6 3.5M6.6 6.6A16.6 16.6 0 0 0 2.5 12S6 19 12 19a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>',
  },
];

// Shown instead, unless double-tap was set to save verses
const DOUBLE_TAP_BOOKMARK = {
  title: 'obGestureDouble',
  desc: 'obGestureDoubleBookmarkDesc',
  icon: '<path d="M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v15.5l-7-4-7 4V5a1.5 1.5 0 0 1 1.5-1.5z"/>',
};

export class OnboardingController {
  constructor({ onLanguageChange, onModeChange, onSettingsSync }) {
    this.onLanguageChange = onLanguageChange;
    this.onModeChange = onModeChange;
    this.onSettingsSync = onSettingsSync;

    this.overlay = document.getElementById('onboarding-overlay');
    this.card = this.overlay.querySelector('.onboarding-card');
    this.stage = document.getElementById('ob-stage');
    this.dotsEl = document.getElementById('ob-dots');
    this.stepCounter = document.getElementById('ob-step-counter');
    this.btnSkip = document.getElementById('btn-ob-skip');
    this.btnBack = document.getElementById('btn-ob-back');
    this.btnNext = document.getElementById('btn-ob-next');

    this.isOpen = false;
    this.step = 0;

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

    window.addEventListener('resize', () => {
      this.card.style.marginTop = '';
    });

    // Clickable step indicator dots
    this.dotsEl.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-ob-dot]');
      if (!dot) return;
      this.goToStep(Number(dot.dataset.obDot));
    });
  }

  open() {
    this.isOpen = true;
    this.step = 0;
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
  }

  goToStep(idx) {
    this.step = Math.max(0, Math.min(TOTAL_STEPS - 1, idx));
    this.card.style.marginTop = ''; // centered again
    this.render();
    this.overlay.scrollTop = 0;
  }

  selectLanguage(lang) {
    const next = lang === 'ar' ? 'ar' : 'en';
    setLanguage(next);
    applyFirstRunDefaults(next);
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
          </button>
          <button type="button" class="ob-lang-card${lang === 'ar' ? ' active' : ''}" data-ob-lang="ar">
            <span class="ob-lang-glyph ob-lang-ar-glyph" lang="ar">ع</span>
            <span class="ob-lang-name" lang="ar">العربية</span>
          </button>
        </div>
      `;
    }

    if (this.step === 2) {
      const touchGestures =
        state.doubleTap === 'save' ? GESTURES : GESTURES.map((g) => (g.title === 'obGestureDouble' ? DOUBLE_TAP_BOOKMARK : g));
      return `
        <h2 class="ob-title">${escapeHtml(t(mouseQuery.matches ? 'obMouseTitle' : 'obGesturesTitle'))}</h2>
        <ul class="ob-gestures">
          ${(mouseQuery.matches ? MOUSE_GESTURES : touchGestures).map(({ title, desc, icon }) => `
            <li class="ob-gesture">
              <span class="ob-gesture-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>
              </span>
              <span>
                <strong class="ob-gesture-title">${escapeHtml(t(title))}</strong>
                <span class="ob-gesture-desc">${escapeHtml(t(desc))}</span>
              </span>
            </li>`).join('')}
        </ul>
      `;
    }

    const activeTheme = state.theme.mode === 'sepia' || state.theme.mode === 'dark' ? state.theme.mode : 'light';
    const isPage = getReadingMode() === 'page';

    return `
      <div class="ob-setup">
        <h2 class="ob-title">${escapeHtml(t('obSetupTitle'))}</h2>

        <div class="ob-setup-group layout-choice">
          <span class="ob-setup-label">${escapeHtml(t('settingsReaderLayout'))}</span>
          <div class="segmented ob-segmented" role="group" aria-label="${escapeHtml(t('ariaDefaultReadingMode'))}">
            ${MODES.map(([mode, label]) => `<button type="button" class="seg-btn${mode === getReadingMode() ? ' active' : ''}" data-ob-mode="${mode}">${
              mode === 'scroll' ? modeName(mode, label, 'not-desktop') + modeName('page', 'modePageFull', 'desktop-only') : modeName(mode, label)
            }</button>`).join('')}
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
            ${!isPage ? `<span id="ob-val-quran-size" class="slider-val">${escapeHtml(t('sizePx', { size: state.quranFontSize }))}</span>` : ''}
          </div>
          ${
            !isPage
              ? `
            <div class="slider-control-row ob-slider-row" dir="ltr">
              <span class="slider-glyph slider-glyph-sm slider-glyph-ar" aria-hidden="true" lang="ar">ع</span>
              <input id="ob-slider-quran-size" class="range-slider" type="range" min="22" max="50" step="1" value="${state.quranFontSize}" dir="ltr" />
              <span class="slider-glyph slider-glyph-lg slider-glyph-ar" aria-hidden="true" lang="ar">ع</span>
            </div>
            <div class="type-preview-arabic ob-arabic-preview" dir="rtl" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>
          `
              : `<div class="ob-note ob-page-fit-note">${escapeHtml(t('obSetupPageFitNote'))}</div>`
          }
        </div>
        ${
          getReadingMode() === 'translation'
            ? `
        <div class="ob-setup-group">
          <div class="slider-header ob-slider-header">
            <span class="ob-setup-label">${escapeHtml(t('translationText'))}</span>
            <span id="ob-val-study-size" class="slider-val">${escapeHtml(t('sizePx', { size: state.studyFontSize }))}</span>
          </div>
          <div class="slider-control-row ob-slider-row" dir="ltr">
            <span class="slider-glyph slider-glyph-sm" aria-hidden="true">A</span>
            <input id="ob-slider-study-size" class="range-slider" type="range" min="14" max="24" step="1" value="${state.studyFontSize}" aria-label="${escapeHtml(t('translationText'))}" dir="ltr" />
            <span class="slider-glyph slider-glyph-lg" aria-hidden="true">A</span>
          </div>
          <div class="type-preview-study" dir="ltr" lang="en">In the name of Allah, the Entirely Merciful, the Especially Merciful.</div>
        </div>
          `
            : ''
        }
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
        // The card's height depends on the layout: keep its top in place instead of centering it again
        this.card.style.marginTop = getComputedStyle(this.card).marginTop;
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

    // Bind Step 2 text size sliders: Arabic (not in one-screen Mushaf View) and translation (Translation Mode only)
    [
      ['quran-size', 'quranFontSize', '--quran-font-size'],
      ['study-size', 'studyFontSize', '--study-font-size'],
    ].forEach(([id, setting, cssVar]) => {
      const slider = this.stage.querySelector(`#ob-slider-${id}`);
      slider?.addEventListener('input', () => {
        const val = Number(slider.value);
        setTypography({ [setting]: val });
        document.documentElement.style.setProperty(cssVar, `${val}px`);
        this.stage.querySelector(`#ob-val-${id}`).textContent = t('sizePx', { size: val });
      });
    });

    // Update indicator dots
    this.dotsEl.innerHTML = Array.from({ length: TOTAL_STEPS }, (_, idx) =>
      `<button type="button" class="ob-dot${idx === this.step ? ' active' : ''}" data-ob-dot="${idx}" aria-label="${escapeHtml(t('obStepCounter', { step: idx + 1, total: TOTAL_STEPS }))}"></button>`
    ).join('');

    this.stepCounter.textContent = t('obStepCounter', { step: this.step + 1, total: TOTAL_STEPS });
    this.btnSkip.textContent = t('obSkip');
    this.btnSkip.classList.toggle('hidden', this.step === TOTAL_STEPS - 1);

    this.btnBack.textContent = t('obBack');
    this.btnBack.classList.toggle('invisible', this.step === 0);

    this.btnNext.textContent = this.step < TOTAL_STEPS - 1 ? t('obGetStarted') : t('obStartReading');
  }
}
