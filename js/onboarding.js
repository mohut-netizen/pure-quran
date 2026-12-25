import { escapeHtml } from './api.js';
import {
  getState,
  getVisibleTabs,
  moveTranslationLastForArabic,
  setLanguage,
  setOnboardingCompleted,
  setTabOrder,
} from './store.js';
import { applyLanguageToDocument, formatTab, isRtl, t } from './i18n.js';
import { applyTheme } from './theme.js';

const TOTAL_STEPS = 5;

export class OnboardingController {
  constructor({ onLanguageChange, onComplete }) {
    this.onLanguageChange = onLanguageChange;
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

    if (next === 'ar') {
      moveTranslationLastForArabic();
    } else if (prev === 'ar' && this.initialTabOrder) {
      // If user toggled AR -> EN during onboarding, restore English/original ordering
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
    const lang = getState().language;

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

    if (this.step === 1) {
      return `
        <div class="ob-visual ob-visual-modes" aria-hidden="true">
          <div class="ob-mini-phone">
            <div class="ob-mini-bar"></div>
            <div class="ob-mini-banner"></div>
            <div class="ob-mini-lines">
              <span class="ob-mini-line w90"></span>
              <span class="ob-mini-line w75"></span>
              <span class="ob-mini-line w85"></span>
              <span class="ob-mini-line w60"></span>
            </div>
            <div class="ob-mini-divider"><span>1</span></div>
            <div class="ob-mini-lines">
              <span class="ob-mini-line w80"></span>
              <span class="ob-mini-line w65"></span>
            </div>
            <div class="ob-mini-cap">${escapeHtml(t('obMockScroll'))}</div>
          </div>
          <div class="ob-mini-phone ob-mini-phone-page">
            <div class="ob-mini-frame">
              <div class="ob-mini-frame-head"><span></span><span></span></div>
              <div class="ob-mini-banner small"></div>
              <div class="ob-mini-lines tight">
                <span class="ob-mini-line w95"></span>
                <span class="ob-mini-line w90"></span>
                <span class="ob-mini-line w95"></span>
                <span class="ob-mini-line w85"></span>
                <span class="ob-mini-line w92"></span>
                <span class="ob-mini-line w88"></span>
                <span class="ob-mini-line w95"></span>
                <span class="ob-mini-line w70"></span>
              </div>
              <div class="ob-mini-page-num">1</div>
            </div>
            <div class="ob-mini-cap">${escapeHtml(t('obMockPage'))}</div>
          </div>
        </div>
        <h2 class="ob-title">${escapeHtml(t('obReadTitle'))}</h2>
        <p class="ob-desc">${escapeHtml(t('obReadDesc'))}</p>
        <div class="ob-tips">
          <div class="ob-tip">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2"/></svg>
            <span>${escapeHtml(t('obReadTip1'))}</span>
          </div>
          <div class="ob-tip">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            <span>${escapeHtml(t('obReadTip2'))}</span>
          </div>
        </div>
      `;
    }

    if (this.step === 2) {
      const orderedTabs = getVisibleTabs().map(formatTab);
      return `
        <div class="ob-visual ob-visual-sheet" aria-hidden="true">
          <div class="ob-sheet-mock">
            <div class="ob-sheet-mock-handle"></div>
            <div class="ob-sheet-mock-verse" dir="rtl" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>
            <div class="ob-sheet-mock-tabs">
              ${orderedTabs
                .map(
                  (tab, idx) =>
                    `<span class="ob-sheet-mock-tab${idx === 0 ? ' active' : ''}">${escapeHtml(tab.shortLabel)}</span>`
                )
                .join('')}
            </div>
            <div class="ob-sheet-mock-card">
              <div class="ob-mini-line w60 accent"></div>
              <div class="ob-mini-line w95"></div>
              <div class="ob-mini-line w85"></div>
            </div>
          </div>
        </div>
        <h2 class="ob-title">${escapeHtml(t('obStudyTitle'))}</h2>
        <p class="ob-desc">${escapeHtml(t('obStudyDesc'))}</p>
        <div class="ob-tips">
          <div class="ob-tip">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 8 21 12 17 16"/><polyline points="7 8 3 12 7 16"/><line x1="3" y1="12" x2="21" y2="12"/></svg>
            <span>${escapeHtml(t('obStudyTip1'))}</span>
          </div>
          <div class="ob-tip">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <span>${escapeHtml(t('obStudyTip2'))}</span>
          </div>
        </div>
      `;
    }

    if (this.step === 3) {
      return `
        <div class="ob-visual ob-visual-nav" aria-hidden="true">
          <div class="ob-nav-mock">
            <div class="ob-nav-mock-tabs">
              <span class="active">${escapeHtml(t('navSurah'))}</span>
              <span>${escapeHtml(t('navJuz'))}</span>
              <span>${escapeHtml(t('navPage'))}</span>
            </div>
            <div class="ob-nav-mock-row">
              <span class="ob-nav-badge">1</span>
              <span class="ob-nav-meta"><strong>${escapeHtml(isRtl() ? 'ٱلْفَاتِحَةِ' : 'Al-Faatiha')}</strong></span>
              <span class="ob-nav-page">${escapeHtml(t('pageAbbrev', { page: 1 }))}</span>
            </div>
            <div class="ob-nav-mock-row">
              <span class="ob-nav-badge">2</span>
              <span class="ob-nav-meta"><strong>${escapeHtml(isRtl() ? 'البَقَرَةِ' : 'Al-Baqara')}</strong></span>
              <span class="ob-nav-page">${escapeHtml(t('pageAbbrev', { page: 2 }))}</span>
            </div>
            <div class="ob-nav-bm-pill">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3a2 2 0 0 0-2 2v16l8-4 8 4V5a2 2 0 0 0-2-2H6z"/></svg>
              <span>${escapeHtml(t('obNavMockBm'))}</span>
            </div>
          </div>
        </div>
        <h2 class="ob-title">${escapeHtml(t('obNavTitle'))}</h2>
        <p class="ob-desc">${escapeHtml(t('obNavDesc'))}</p>
        <div class="ob-tips">
          <div class="ob-tip">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <span>${escapeHtml(t('obNavTip1'))}</span>
          </div>
          <div class="ob-tip">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3a2 2 0 0 0-2 2v16l8-4 8 4V5a2 2 0 0 0-2-2H6z"/></svg>
            <span>${escapeHtml(t('obNavTip2'))}</span>
          </div>
        </div>
      `;
    }

    return `
      <div class="ob-visual ob-visual-themes" aria-hidden="true">
        <div class="ob-theme-mock-row">
          <div class="ob-theme-mock"><span class="theme-swatch swatch-light"></span><small>${escapeHtml(t('themeLight'))}</small></div>
          <div class="ob-theme-mock"><span class="theme-swatch swatch-sepia"></span><small>${escapeHtml(t('themeSepia'))}</small></div>
          <div class="ob-theme-mock"><span class="theme-swatch swatch-dark"></span><small>${escapeHtml(t('themeDark'))}</small></div>
          <div class="ob-theme-mock"><span class="theme-swatch swatch-system"></span><small>${escapeHtml(t('themeSystem'))}</small></div>
          <div class="ob-theme-mock"><span class="theme-swatch swatch-auto"></span><small>${escapeHtml(t('themeAuto'))}</small></div>
        </div>
        <div class="ob-sliders-mock">
          <div class="ob-slider-bar"><span class="ob-slider-fill w65"></span><span class="ob-slider-dot p65"></span></div>
          <div class="ob-slider-bar"><span class="ob-slider-fill w45"></span><span class="ob-slider-dot p45"></span></div>
        </div>
      </div>
      <h2 class="ob-title">${escapeHtml(t('obCustomTitle'))}</h2>
      <p class="ob-desc">${escapeHtml(t('obCustomDesc'))}</p>
      <div class="ob-tips">
        <div class="ob-tip">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09"/></svg>
          <span>${escapeHtml(t('obCustomTip1'))}</span>
        </div>
        <div class="ob-tip">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
          <span>${escapeHtml(t('obCustomTip2'))}</span>
        </div>
      </div>
    `;
  }

  render() {
    this.stage.innerHTML = this.buildStepContent();

    // Bind language buttons on Step 1
    this.stage.querySelectorAll('[data-ob-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectLanguage(btn.dataset.obLang);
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

    if (this.step === 0) {
      this.btnNext.textContent = t('obGetStarted');
    } else if (this.step === TOTAL_STEPS - 1) {
      this.btnNext.textContent = t('obStartReading');
    } else {
      this.btnNext.textContent = t('obNext');
    }
  }
}
