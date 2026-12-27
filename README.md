# Pure Quran — Read & Understand

A personal, distraction-free iOS Progressive Web App designed for reading and understanding the Quran hassle-free — combining continuous-scroll reading, an authentic **15-line KFGQPC V4 (1441H print) Madani Mushaf** Classic Page View, and a tap-and-hold study sheet with multi-language Tafsir, translations, word-by-word vocabulary, Arabic word meanings, and *Asbab al-Nuzul*.

## Attributions & Licences

These are also listed in the app under Settings → About → Sources & Credits.

- **Page layout** (`kfgqpc-v4-layout-1441h-print`): [Quranic Universal Library (QUL) by Tarteel](https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v4-layout-1441h-print), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: converted from SQLite to JSON (`data/qpc-v4-layout.json`). Tracked in `qul.lock`.
- **Page view font** (KFGQPC V4): © King Fahd Glorious Quran Printing Complex, all rights reserved. Tajweed colors added by Ayman, Rania, Syeds, Naveed, Zahid, Tooba and Anza. Loaded from Quran.com's font server and not included in this repository. The font's own notice reads: "NOT FOR SALE, ONLY CHARITIABLE (SADAQA) PURPOSE ONLY. PRINTING AND PUBLISHING NOT PERMITTED WITHOUT PRIOR PERMISSION FROM KING FAHAD GLORIOUS QURAN PRINTING COMPLEX."
- **Quran font** (`UthmanicHafs1Ver18.woff2`): © 2010 King Fahd Glorious Quran Printing Complex. Free to use, copy and distribute; not to be sold or modified.
- **Surah name font** (`sura_names.woff2`): [Quran Foundation](https://quran.foundation), from [quran.com-frontend-next](https://github.com/quran/quran.com-frontend-next).
- **Bismillah font** (`bismillah.woff2`): source not yet identified. The file names no author or license.
- **Interface fonts** (Amiri, Amiri Quran, IBM Plex Sans Arabic, Inter, Lora): [Google Fonts](https://fonts.google.com).
- **Quran text, words and translations**: [AlQuran Cloud](https://alquran.cloud/api) and [Quran.com API v4](https://api.quran.com). Translators are named in the app.
- **Tafsir and Asbab al-Nuzul**: [`spa5k/tafsir_api`](https://github.com/spa5k/tafsir_api) via jsDelivr. Authors are named in the app.
- **Arabic word meanings** (*Al-Siraj*): [QuranEnc](https://quranenc.com).
- **Recitations**: [Islamic Network](https://alquran.cloud/cdn) for listening and [EveryAyah](https://everyayah.com) for shared audio. Reciters are named in the app.

## Running Locally

No build step is required. Serve the project root over HTTP/HTTPS (e.g., `python -m http.server 8765`).

> Note: Classic Page View draws each word with the KFGQPC V4 page fonts (one per page, 30–90 KB), loaded from Quran.com's font server (`verses.quran.foundation`) and cached by the service worker; the font files are marked "King Fahad Complex, All rights reserved", so they are not copied into this repository. Continuous Scroll uses the bundled KFGQPC Unicode Hafs font, which is also the page view fallback when a page font cannot load. Page view follows the 1441H 15-line layout (`qpc-v4-tajweed-15-lines.db`).
