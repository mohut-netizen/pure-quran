# Safa Quran — Read & Understand

A distraction-free Progressive Web App designed for reading and understanding the Quran hassle-free on iOS and desktop.

## Core Features
- **Three reading modes**\*: Continuous Scroll reading with resizable text, Classic Mushaf View, and Translation mode.
- A quickly accessible **tap-and-hold study mode** with multi-language Tafsir, translations, bilingual word-by-word view with native pronunciation, Arabic dictionary, and more.
- **Tajweed mode** (color coded).
- **Audio playback** with famous reciters, adjustable playback speeds, and options to loop verses.
- **Verse saving** with optional notes.
- **Search** for text or to quickly navigate anywhere in the Quran.
- **Click word to play native pronunciation** and display meanings (on desktop only).
- **Advanced sharing options** for verse, verse range, or full page, and audio.
- **Customizable home UI** for advanced users.
- **Bilingual support** for English and Arabic.
- **Built for Charity**: open source with zero ads or in-app purchases.

<sub>\* On desktop, Continuous Scroll and Mushaf View are merged into one layout for simplicity: Mushaf pages that you scroll through.</sub>


## Attributions & Licences

The app's own code is under the [MIT License](LICENSE). The fonts, texts, recitations and images listed here keep their own licenses and terms.

**Use of AI**: the app is designed and directed by a person, and its code is written with the help of AI (Google Antigravity & Claude by Anthropic). The Quran text, translations and tafsir are not AI-generated; they come from the sources below.

These are also listed in the app under Settings → About → Sources & Credits.

- **Page layout** (`kfgqpc-v4-layout-1441h-print`): [Quranic Universal Library (QUL) by Tarteel](https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v4-layout-1441h-print), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: converted from SQLite to JSON (`data/qpc-v4-layout.json`). Tracked in `qul.lock`.
- **Page view font** (KFGQPC V4): © King Fahd Glorious Quran Printing Complex, all rights reserved. Tajweed colors added by Ayman, Rania, Syeds, Naveed, Zahid, Tooba and Anza. Loaded from Quran.com's font server and not included in this repository. The font's own notice reads: "NOT FOR SALE, ONLY CHARITIABLE (SADAQA) PURPOSE ONLY. PRINTING AND PUBLISHING NOT PERMITTED WITHOUT PRIOR PERMISSION FROM KING FAHAD GLORIOUS QURAN PRINTING COMPLEX."
- **Madinah font** (`DigitalKhattNewMadina.woff2`): © 2020-2024 Amine Anane, © 2024 Tarteel Inc., from [DigitalKhatt](https://github.com/DigitalKhatt/typesetting). SIL Open Font License 1.1 (`fonts/DigitalKhatt-LICENSE.txt`). `QuranColoredSigns.woff2` and `QuranPlainSigns.woff2` are made from it: they hold only some of its signs, to color them. `QuranBoldColoredSigns.woff2` and `QuranBoldPlainSigns.woff2` are made from the Madinah Bold font in the same way.
- **Madinah and Madinah Bold text and Tajweed colors** (`data/madinah-text.json`, `data/madinah-bold-text.json`): from [digitalkhatt-js](https://github.com/DigitalKhatt/digitalkhatt-js), © DigitalKhatt contributors, MIT (`data/madinah-text-LICENSE.txt`). The text is unchanged, arranged by surah and verse; the colors come from its Tajweed rules.
- **King Fahd Quran font** (`UthmanicHafs1Ver18.woff2`): © 2010 King Fahd Glorious Quran Printing Complex. Free to use, copy and distribute; not to be sold or modified.
- **Madinah Bold and IndoPak fonts** (`DigitalKhattOldMadina.woff2`, `DigitalKhattIndoPak.woff2`): © [DigitalKhatt](https://github.com/DigitalKhatt/typesetting) contributors; the IndoPak font also © 2024 Amine Anane and Tarteel Inc. SIL Open Font License 1.1 (`fonts/DigitalKhatt-LICENSE.txt`).
- **IndoPak text** (`data/indopak-text.json`): from [digitalkhatt-js](https://github.com/DigitalKhatt/digitalkhatt-js), © DigitalKhatt contributors, MIT (`data/indopak-text-LICENSE.txt`). Rearranged by surah and verse.
- **Surah name font** (`sura_names.woff2`): [Quran Foundation](https://quran.foundation), from [quran.com-frontend-next](https://github.com/quran/quran.com-frontend-next).
- **Bismillah font** (`bismillah.woff2`): source not yet identified. The file names no author or license.
- **Interface fonts** (Amiri, Amiri Quran, Inter, Lora, Noto Naskh Arabic, Noto Sans Arabic): [Google Fonts](https://fonts.google.com).
- **Quran text, words and translations**: [AlQuran Cloud](https://alquran.cloud/api) and [Quran.com API v4](https://api.quran.com), with some translations from [QuranEnc](https://quranenc.com) and a few verses from [Tanzil](https://tanzil.net). Translators are named in the app.
- **Transliteration**: [Tanzil](https://tanzil.net), via [`fawazahmed0/quran-api`](https://github.com/fawazahmed0/quran-api) on jsDelivr. Spelling is lightly simplified.
- **Tafsir and Asbab al-Nuzul**: [`spa5k/tafsir_api`](https://github.com/spa5k/tafsir_api) via jsDelivr. Authors are named in the app.
- **Surah introductions**: Maududi's *Tafhim al-Qur'an* from [Quran.com API v4](https://api.quran.com) in English, and al-Qasimi's *Mahasin al-Ta'wil* from [`spa5k/tafsir_api`](https://github.com/spa5k/tafsir_api) in Arabic.
- **Arabic word meanings** (*Al-Siraj*): [QuranEnc](https://quranenc.com).
- **Recitations**: [Islamic Network](https://alquran.cloud/cdn) and [EveryAyah](https://everyayah.com) for listening, EveryAyah for shared audio, and [Quran.com](https://quran.com) for single words. Reciters are named in the app.
- **Icons**: the tap gesture from [Tabler Icons](https://tabler.io/icons) (MIT) and the Translation Mode icon from [Lucide](https://lucide.dev) (ISC).
- **Reciter portraits** (`icons/reciters`): from Wikimedia Commons, cropped and resized. The CC BY-SA crops keep their original license. [Alafasy](https://commons.wikimedia.org/wiki/File:%D0%9C%D0%B8%D1%88%D0%B0%D1%80%D0%B8_%D0%A0%D0%B0%D1%88%D0%B8%D0%B4.jpg) (quranic.ru, free use), [Al-Husary](https://commons.wikimedia.org/wiki/File:Hussary.jpg) (Zubairkhan1, public domain), [Al-Minshawi](https://commons.wikimedia.org/wiki/File:Elminshwey.jpg) (public domain), [Abdul Basit](https://commons.wikimedia.org/wiki/File:Abdel_Basit_Abdel_Samad_1955.png) (public domain), [As-Sudais](https://commons.wikimedia.org/wiki/File:Abdul-Rahman_Al-Sudais_%28Cropped,_2011%29.jpg) (Prime Minister's Office, India, [GODL-India](https://data.gov.in/government-open-data-license-india)), [Ash-Shuraym](https://commons.wikimedia.org/wiki/File:Saud_Shuraim_doing_the_Khutbah.png) (Sobi2203, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), [Al-Muaiqly](https://commons.wikimedia.org/wiki/File:Maher_Al_Mueaqly.png) (وليد أيوب, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), [Ad-Dosari](https://commons.wikimedia.org/wiki/File:Yasser_Al-Dosari_%28cropped%29.jpg) (MAL MALDIVE, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), [Al-Juhany](https://commons.wikimedia.org/wiki/File:Abdullah_Al_Juhany_%28Cropped%29.png) (الشيخ هيثم الدخين, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), [Al-Ghamdi](https://commons.wikimedia.org/wiki/File:Saad_al_Ghamdi.jpg) (الشيخ هيثم الدخين, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), [Al-Qatami](https://commons.wikimedia.org/wiki/File:%D8%B5%D9%88%D8%B1%D8%A9_%D8%B4%D8%AE%D8%B5%D9%8A%D8%A9_%D8%A7%D9%84%D8%B4%D9%8A%D8%AE_%D9%86%D8%A7%D8%B5%D8%B1_%D8%A7%D9%84%D9%82%D8%B7%D8%A7%D9%85%D9%8A.jpg) (Ayman dhū alghiná, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), [Al-Hudhaify](https://commons.wikimedia.org/wiki/File:Huthaify.jpg) (Km.jahiruddin md. Babur, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)).

## Running Locally

No build step is required. Serve the project root over HTTP/HTTPS (e.g., `python -m http.server 8765`).

> Note: Mushaf View draws each word with the KFGQPC V4 page fonts (one per page, 30–90 KB), loaded from Quran.com's font server (`verses.quran.foundation`) and cached by the service worker; the font files are marked "King Fahad Complex, All rights reserved", so they are not copied into this repository. Scroll View uses the bundled DigitalKhatt fonts, which are also the Mushaf View fallback when a page font cannot load. Page view follows the 1441H 15-line layout (`qpc-v4-tajweed-15-lines.db`).
