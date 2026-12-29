import { escapeHtml } from './api.js';
import { getState } from './store.js';

const MAX_ITEMS = 4;

/**
 * Highlights shown once after an update, newest release first. Only add a release that has something
 * worth telling every reader about; the full list of changes is in CHANGELOG.md.
 */
const RELEASES = [
  {
    release: 138,
    items: [
      {
        icon: '<circle cx="11" cy="11" r="7.5"/><path d="M20.5 20.5l-4.2-4.2"/>',
        en: ['Search', 'Tap the magnifying glass to find a surah, a verse like 2:255, or words of the Quran in Arabic.'],
        ar: ['البحث', 'انقر على العدسة للبحث عن سورة، أو آية مثل 2:255، أو كلمات من القرآن.'],
      },
    ],
  },
  {
    release: 137,
    items: [
      {
        icon: '<path d="M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v15.5l-7-4-7 4V5a1.5 1.5 0 0 1 1.5-1.5z"/>',
        en: ['Double-tap to bookmark', 'Double-tap a verse to move your bookmark there. To save verses instead, go to Settings, General, Advanced.'],
        ar: ['انقر مرتين لنقل العلامة', 'انقر مرتين على آية لنقل علامتك إليها. لحفظ الآيات بدلًا من ذلك، افتح الإعدادات ثم عام ثم خيارات متقدمة.'],
      },
      {
        icon: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
        en: ['Bookmark and saved verses', 'Tap the bookmark at the top to go to it, put it back where it was, or see your saved verses.'],
        ar: ['العلامة والآيات المحفوظة', 'انقر على العلامة في الأعلى للانتقال إليها، أو إعادتها إلى موضعها السابق، أو عرض آياتك المحفوظة.'],
      },
    ],
  },
  {
    release: 128,
    items: [
      {
        icon: '<use href="#icon-mode-translation"/>',
        en: ['Translation Mode', 'Read verse by verse with the translation below. Change layouts with the button at the bottom of the page.'],
        ar: ['وضع الترجمة', 'اقرأ آية آية مع الترجمة أسفلها. غيّر التخطيط من الزر أسفل الصفحة.'],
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
