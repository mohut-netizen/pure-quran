# Pure Quran — UI Terminology

Shared terms for referring to the app's screens, bars, and controls.

## Reader & Chrome

| Term | What it refers to |
|---|---|
| **Reader Surface** | Main Quran reading area (**Continuous Scroll**, **Mushaf View** / 15-line Mushaf, or **Translation Mode**). In a desktop window (a mouse, at least 860 × 500) the first two are one, also named **Mushaf View**: it shows the 15-line Mushaf pages one below the other in the print's lettering, sized by the Arabic text size, and the one-screen **Mushaf View** of phones is not offered separately. A saved choice of it returns when the window is made narrower |
| **Translation Mode** | Scrolling layout with one block per verse: reference, Arabic Verse (optional, on), Transliteration (optional, off) and the top translation from Settings. The bismillah above a surah has that translation's wording under it. With the Arabic interface it is offered only while it is in use |
| **Surah Card** | Opened by holding a surah's header in the **Reader Surface**: where it was revealed, verses, order of revelation and an introduction. Opens part-way; pull up or scroll to raise it. Nothing in the reader points to it, on purpose |
| **Word Peek** | Only with a mouse: clicking an Arabic word in the **Reader Surface** says it aloud, marks it and shows its meaning above it, until a click elsewhere, a scroll or Esc. The `⋯` next to the meaning opens the **Word Menu**: Play from This Verse, Play from This Word (for reciters with `timings` in `js/meta.js`; where a word or reciter has no exact time, the item is disabled and says so), bookmark, save, **Show Translation** (the English meaning above the word, on by default in English), **Show Arabic Meaning** (the word's entry in the Arabic Dictionary, on by default in Arabic; an entry on a phrase names the phrase) and Study Verse. Also only with a mouse: clicking a verse number opens **Study Mode**, and clicking a surah's header opens the **Surah Card**. **Study Mode** also opens with a double-click (instead of moving the bookmark or saving, so the **Double-Tap a Verse** setting is hidden), a right-click or holding; two quick clicks on different words are not a double-click |
| **What's New Card** | Shown once when the app is first opened after a release with highlights in `js/whatsnew.js`. New readers never get it. **Settings → About** has its switch and a button to read it again |
| **Layout Menu** | Small vertical menu above the **Layout Switch** listing the three layouts; on **Translation Mode** it also holds its two switches, which are in Settings too. Below them are the **Tajweed Colors** switch (also in Settings) and a titled text size slider for each kind of text on screen (none in Mushaf View). Picking a layout closes it; the switches and sliders keep it open. The button shows the current layout's icon |
| **Arabic Font** | Setting (a row in Settings → General → Text that opens the choices, each with a sample) for all Quran text: **Madinah** (default), **Madinah Bold** or **IndoPak**, which has its own spelling and stopping signs. Mushaf View keeps the same 15 lines in each. **Tajweed Colors** are not available with IndoPak |
| **Standard View** | Default reading state with the **Top Bar** and **Bottom Bar** visible; tap the **Reader Surface** to switch to **Focus Mode** |
| **Focus Mode** (or Reading Mode) | Distraction-free reading with the **Top Bar**, **Bottom Bar** and **Mini Player** hidden (a recitation carries on); tap the **Reader Surface** to enter or leave it. With a mouse, click beside the words, use the crossed-out eye in the **Top Bar** to enter, or press Esc to leave |
| **Page Details** | Shown in the one-screen Mushaf View during **Focus Mode**: surah and juz above the text, page number below it in one corner, and the hizb in the other corner on pages where a new quarter begins |
| **Top Bar** | Auto-hiding top bar (Surah/Verse/Juz/Page navigation pill with a small chevron · Bookmark pill · Search · **Focus Mode**, only with a mouse · Settings) |
| **Bottom Bar** | Auto-hiding bottom bar (**Sun/Moon** theme toggle and **Layout Switch** on the left · page number · **Listen** chip on the right; with a mouse, also a speech bubble on the left that opens the feedback form in Settings → About; same sides in every language; the **Mini Player** covers it while reciting). The buttons can be hidden, and the hizb shown under the page number, in Settings → General → Advanced → **Customize UI**, which can also show surah names in Arabic in the Top Bar and Study Mode while the app is in English |
| **Mini Player** | Text-free pill that takes the bottom bar's place in both layouts while reciting (Speed · Repeat · Restart · Prev · Play/Pause · Next · Playback Settings · Stop); the highlighted verse shows what is playing. Tapping Speed moves to the next speed; the repeat icon is gray when off and green when on, and opens a small menu (Off, 2, 3, 5, 10, ∞) above the player; **Restart** (↺) plays the current verse from its beginning; ✕ stops the audio and closes the player |

## Study Mode

| Term | What it refers to |
|---|---|
| **Study Mode** | Full-screen page opened by holding a verse; **Close** leaves it, as does dragging down from the **Study Bar**, or from the page once it is at the top. The **Verse Panel**, **Study Stack** and **Study Panel** scroll together, while the **Study Bar** and **Study Mode Footer** stay |
| **Study Bar** | Row of icons with their names below (`Play`, the **Save Button**, `Bookmark` for the one reading place, `Share`, `⋯` More, `Close`); `⋯` holds **Copy Arabic Verse**, **Play This Verse Only**, **Play a Range**, **Playback Settings**, **Customize study tabs** and, with a mouse, **Report a Problem**, which opens the feedback form with the verse already named |
| **Share Modal** | Unified share sheet for **This Verse**, **Range (A–B)**, or **Full Page** with **Share Text**, **Copy Text**, and **Share Audio (MP3)** |
| **Verse Panel** | The Arabic verse right below the **Study Bar**, in full up to four lines (two on a phone in landscape); longer ones fade out on the last of them, with **Show full verse** below; scrolls out of view |
| **Saved Verse** | A verse kept with the **Save Button**, with an optional **Note**; the note can be marked as a **Question** (blue `?`, with a `Question` label in the list) to review later with the `All / Questions` filter; saved verses are listed in the **Bookmarks Window**, each with a pencil to write or edit its note and a trash button (it asks first if there is a note), and their number circle is tinted green in the reader, or blue for a **Question** |
| **Saved Verses & Notes** | Export, Import and Delete All buttons in Settings → General → Advanced; the file holds only **Saved Verses** and their notes, and importing adds to them. Delete All needs a ticked box before Confirm Delete; the Reset App warning also offers the export |
| **Bookmarks Window** | Opened by the gold bookmark in the **Top Bar**: **Your Bookmark** (gold bookmark icon), then **Previous Places** (clock icon; the last 2 places it was moved from), each with the day it was set, then the **Saved Verses**; tapping one opens it, and moves the bookmark back to it if it's an earlier one |
| **Save Button** | Sticky note in the **Study Bar**. Double-tapping a verse on the **Reader Surface** moves the bookmark there (with **Undo**), or does the same as this button if chosen in Settings → General → Advanced → **Double-Tap a Verse**. The first tap saves the verse and offers **Undo** and **Add Note** in a message; later taps open the note, where the verse can also be removed. It reads `Save` (outline), `Saved` (filled), `Note` (filled, with lines) or `Question` (blue, with `?`) |
| **Playback Settings** | Playback mode (Continuous, This Verse, Range), **Repeat Each Verse** (Off, 2, 3, 5, 10, ∞), speed and reciter (the pin on a reciter keeps it at the top); Continuous or This Verse is remembered for Play, while **Listen** is always continuous; repeat returns to Off when the app is opened fresh |
| **Study Stack** | Row of all enabled **Study Tabs** inside the **Study Mode**; slides away when scrolling down and returns when scrolling up |
| **Study Tab** | One section in the **Study Stack** (`Tafsir`, `Word-by-Word`, `Arabic Dictionary`, `Cause of Revelation`, `Translation`) |
| **Edit Tabs Pill** | Pencil icon at the very end of the **Study Stack** |
| **Study Panel** | Scrollable area beneath the **Study Stack** |
| **Study Block** | One source's text inside the **Study Panel**: a small line with its name above, and a line below to part it from the next. **Edit translations** and **Edit tafsir books** follow the last one |
| **Study Mode Footer** | Pinned `Previous` / surah name and verse / `Next` bar at the bottom of the **Study Mode** |

## Settings & Onboarding

| Term | What it refers to |
|---|---|
| **Study Panel Text** | Text size setting inside `General` controlling body/meaning text across all **Study Tabs** |
| **Active Tabs** | Top drag-reorderable list of visible **Study Tabs** (`#1` opens by default) |
| **Add a Reference** | Bottom section inside `Study Tabs` for hidden tabs and book libraries |
| **Books Libraries** | Drill-down libraries (`Translations` and `Tafsir Books` in UI) for enabling and reordering translation editions and tafsir commentaries (`Enabled` + available list; tafsir books also have an `ⓘ` info view) |
| **Navigate Modal** | `Surah` / `Verse` / `Juz` / `Page` jump dialog opened from the **Top Bar** pill. The box above the surah list filters it by name, meaning, number or a verse such as `2:255` |
| **Sheet** | The windows that slide up from the bottom and drag down to close: **Navigate**, **Settings**, **Bookmark & Saved Verses**, **Share**, **Playback Settings**, **Tajweed Guide** and the **Surah Card** (which opens part-way). With a mouse, all but the **Surah Card** stay in the middle. The **Search Window** and **Study Mode** fill the screen and drag down too. The reader never scrolls behind any of them |
| **Search Window** | Opened by the magnifying glass in the **Top Bar** (it can be hidden in **Customize UI**): finds surahs by name or number in either language, verse references such as `2:255`, and words of the Quran's text in Arabic only. While its box is empty it lists the last 5 **Recent Searches**, kept once a result is opened or Search is pressed |
