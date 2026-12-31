const SHELL_CACHE = 'safa-quran-shell-v167';
const DATA_CACHE = 'safa-quran-data-v2';
const OLD_DATA_CACHE = 'noor-quran-data-v2'; // from before the app was renamed; still read, so nothing downloads again

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './manifest.ar.webmanifest',
  './css/styles.css',
  './data/qpc-v4-layout.json',
  './data/madinah-text.json',
  './fonts/DigitalKhattNewMadina.woff2',
  './fonts/QuranColoredSigns.woff2',
  './fonts/QuranPlainSigns.woff2',
  './fonts/UthmanicHafs1Ver18.woff2',
  './fonts/sura_names.woff2',
  './fonts/bismillah.woff2',
  './js/meta.js',
  './js/store.js',
  './js/i18n.js',
  './js/theme.js',
  './js/api.js',
  './js/audio.js',
  './js/share.js',
  './js/letter-colors.js',
  './js/print-font.js',
  './js/quran-text.js',
  './js/reader.js',
  './js/drag.js',
  './js/scroll-lock.js',
  './js/word-peek.js',
  './js/search.js',
  './js/sheet.js',
  './js/modals.js',
  './js/feedback.js',
  './js/onboarding.js',
  './js/whatsnew.js',
  './js/debug.js',
  './js/app.js',
  './js/android.js',
  './icons/reciters/abdulbasit.jpg',
  './icons/reciters/alafasy.jpg',
  './icons/reciters/dosari.jpg',
  './icons/reciters/ghamdi.jpg',
  './icons/reciters/hudhaify.jpg',
  './icons/reciters/husary.jpg',
  './icons/reciters/juhany.jpg',
  './icons/reciters/minshawi.jpg',
  './icons/reciters/muaiqly.jpg',
  './icons/reciters/qatami.jpg',
  './icons/reciters/shuraym.jpg',
  './icons/reciters/sudais.jpg',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

// Files of the other Quran fonts: kept offline once a reader has picked one
const FONT_ASSETS = [
  './fonts/DigitalKhattOldMadina.woff2',
  './fonts/QuranBoldColoredSigns.woff2',
  './fonts/QuranBoldPlainSigns.woff2',
  './data/madinah-bold-text.json',
  './fonts/DigitalKhattIndoPak.woff2',
  './data/indopak-text.json'
];

async function cacheShell() {
  const inUse = await Promise.all(FONT_ASSETS.map((url) => caches.match(url)));
  const cache = await caches.open(SHELL_CACHE);
  const urls = [...SHELL_ASSETS, ...FONT_ASSETS.filter((_, i) => inUse[i])];
  await Promise.all(urls.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    cacheShell().then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => ![SHELL_CACHE, DATA_CACHE, OLD_DATA_CACHE].includes(k))
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

function isExternalData(url) {
  return (
    url.hostname.includes('alquran.cloud') ||
    url.hostname.includes('quran.com') ||
    url.hostname.includes('quran.foundation') ||
    url.hostname.includes('quranenc.com') ||
    url.hostname.includes('jsdelivr.net') ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com')
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // External Quran/Tafsir APIs & fonts: cache-first with background refresh for instant offline study
  if (isExternalData(url)) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = (await cache.match(req)) || (await caches.match(req, { cacheName: OLD_DATA_CACHE }));
        if (cached) {
          // Mushaf page fonts and the text for search never change
          if (url.pathname.endsWith('.woff2') || url.pathname.endsWith('/quran-simple')) return cached;
          fetch(req)
            .then((res) => {
              if (res && res.ok) cache.put(req, res.clone());
            })
            .catch(() => {});
          return cached;
        }
        try {
          const res = await fetch(req);
          if (res && res.ok) {
            cache.put(req, res.clone());
          }
          return res;
        } catch (err) {
          return new Response(JSON.stringify({ error: 'offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      })
    );
    return;
  }

  // Audio streams straight from its host
  if (url.origin !== self.location.origin) return;

  // Same-origin app shell: network-first so updates apply immediately, falling back to cache offline.
  // 'no-cache' checks every file with the server, so an update never runs mixed with older files
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
