import { escapeHtml } from './api.js';
import { getState } from './store.js';

const MAX_ITEMS = 4;

/**
 * Highlights shown once after an update, newest release first. Only add a release that has something
 * worth telling every reader about; the full list of changes is in CHANGELOG.md.
 */
const RELEASES = [
  {
    release: 128,
    items: [
      {
        icon: '<use href="#icon-mode-translation"/>',
        en: ['Translation Mode', 'Read verse by verse with the translation below. Change layouts with the button at the bottom of the page.'],
        ar: ['وضع الترجمة', 'اقرأ آية آية مع الترجمة أسفلها. غيّر التخطيط من الزر أسفل الصفحة.'],
      },
      {
        icon: '<path d="M6.5 3.5h11a2 2 0 0 1 2 2V14l-6 6.5h-7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M19 14h-3.5a2 2 0 0 0-2 2v4M8.2 7.8h7.6M8.2 11.2h5"/>',
        en: ['Double-tap to save', 'Double-tap a verse to save it. Double-tap it again to edit its note.'],
        ar: ['انقر مرتين للحفظ', 'انقر مرتين على آية لحفظها. انقر عليها مرتين مجددًا لتعديل ملاحظتها.'],
      },
      {
        icon: '<path d="M4 13.5V12a8 8 0 0 1 16 0v1.5"/><rect x="3.5" y="13.5" width="4" height="6.5" rx="1.6"/><rect x="16.5" y="13.5" width="4" height="6.5" rx="1.6"/>',
        en: ['Favorite reciters', 'Pin the reciters you like to the top of the list.'],
        ar: ['القراء المفضلون', 'ثبّت القراء الذين تحبهم أعلى القائمة.'],
      },
    ],
  },
];

export const LATEST_RELEASE = RELEASES[0].release;

/** The main highlights of the releases after `seen`, as HTML. */
export function buildWhatsNewHtml(seen = 0) {
  const lang = getState().language === 'ar' ? 'ar' : 'en';
  return RELEASES.filter((r) => r.release > seen)
    .flatMap((r) => r.items)
    .slice(0, MAX_ITEMS)
    .map((item) => `
      <li class="ob-gesture">
        <span class="ob-gesture-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${item.icon}</svg>
        </span>
        <span>
          <strong class="ob-gesture-title">${escapeHtml(item[lang][0])}</strong>
          <span class="ob-gesture-desc">${escapeHtml(item[lang][1])}</span>
        </span>
      </li>`)
    .join('');
}
