# Pure Quran — Read & Understand

A personal, distraction-free iOS Progressive Web App designed for reading and understanding the Quran hassle-free — combining continuous-scroll reading, an authentic **15-line KFGQPC V4 (1441H print) Madani Mushaf** Classic Page View, and a tap-and-hold study sheet with multi-language Tafsir, translations, word-by-word vocabulary, Arabic word meanings, and *Asbab al-Nuzul*.

## Attributions & Licences

- **KFGQPC V4 layout (1441H print)** (`kfgqpc-v4-layout-1441h-print`): From the [Quranic Universal Library (QUL) by Tarteel](https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v4-layout-1441h-print) — Licence: **CC BY 4.0** (`https://creativecommons.org/licenses/by/4.0/`). Tracked in `qul.lock`.
- **Arabic Fonts**: `UthmanicHafs1Ver18.woff2` (King Fahd Glorious Quran Printing Complex) and `sura_names.woff2` (Quran Foundation).
- **Quran Text & Translations**: [AlQuran.cloud](https://alquran.cloud/api) and [Quran.com API v4](https://api.quran.com).
- **Tafsir & Asbab al-Nuzul**: [`spa5k/tafsir_api`](https://github.com/spa5k/tafsir_api) via jsDelivr.
- **Arabic Word Meanings (*Al-Siraj*)**: [QuranEnc](https://quranenc.com).

## Running Locally

No build step is required. Serve the project root over HTTP/HTTPS (e.g., `python -m http.server 8765`).

> Note: Classic Page View draws each word with the KFGQPC V4 page fonts (one per page, 30–90 KB), loaded from Quran.com's font server (`verses.quran.foundation`) and cached by the service worker; the font files are marked "King Fahad Complex, All rights reserved", so they are not copied into this repository. Continuous Scroll uses the bundled KFGQPC Unicode Hafs font, which is also the page view fallback when a page font cannot load. Page view follows the 1441H 15-line layout (`qpc-v4-tajweed-15-lines.db`).
