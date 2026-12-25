# Noor Quran — Personal Quran Reader & Tafsir PWA

A personal, distraction-free iOS Progressive Web App combining continuous-scroll reading, an authentic **15-line KFGQPC V4 (1441H print) Madani Mushaf** Classic Page View, and a tap-and-hold study sheet with multi-language Tafsir, translations, word-by-word vocabulary, Arabic word meanings, and *Asbab al-Nuzul*.

## Attributions & Licences

- **KFGQPC V4 layout (1441H print)** (`kfgqpc-v4-layout-1441h-print`): From the [Quranic Universal Library (QUL) by Tarteel](https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v4-layout-1441h-print) — Licence: **CC BY 4.0** (`https://creativecommons.org/licenses/by/4.0/`). Tracked in `qul.lock`.
- **Header Surah Name SVGs**: Naveed Ahmad, Muath Ahmed Ibn-Hassan via [QUL by Tarteel](https://qul.tarteel.ai) — Licence: **CC BY 4.0**.
- **Arabic Fonts**: `UthmanicHafs1Ver18.woff2` (King Fahd Glorious Quran Printing Complex) and `sura_names.woff2` (Quran Foundation).
- **Quran Text & Translations**: [AlQuran.cloud](https://alquran.cloud/api) and [Quran.com API v4](https://api.quran.com).
- **Tafsir & Asbab al-Nuzul**: [`spa5k/tafsir_api`](https://github.com/spa5k/tafsir_api) via jsDelivr.
- **Arabic Word Meanings (*Al-Siraj*)**: [QuranEnc](https://quranenc.com).

## Running Locally

No build step is required. Serve the project root over HTTP/HTTPS (e.g., `python -m http.server 8765`).

> Note: QUL's companion **QPC V4 Tajweed Font** (`qpc-v4-tajweed-font`, 50.95 MB, Sadaqa-e-Jaria) and **V4 Glyphs - Word by word** (`v4-glyphs-with-tajweed-word-by-word`, 1.13 MB, Sadaqa-e-Jaria) require signing in to QUL to download. This project uses the verified 1441H 15-line layout (`qpc-v4-tajweed-15-lines.db`) together with the bundled KFGQPC Unicode Hafs font and Quran.com v4 word tokens to render every page line-for-line with zero 51 MB font bundle overhead.
