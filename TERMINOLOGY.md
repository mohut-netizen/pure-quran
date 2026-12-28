# Pure Quran — UI Terminology

Shared terms for referring to the app's screens, bars, and controls.

## Reader & Chrome

| Term | What it refers to |
|---|---|
| **Reader Surface** | Main Quran reading area (**Continuous Scroll** or **Classic Page View** / 15-line Mushaf) |
| **Standard View** | Default reading state with the **Top Bar** and **Bottom Bar** visible; tap the **Reader Surface** to switch to **Focus Mode** |
| **Focus Mode** (or Reading Mode) | Distraction-free reading with the **Top Bar**, **Bottom Bar** and **Mini Player** hidden (a recitation carries on); tap the **Reader Surface** to enter or leave it |
| **Page Details** | Shown in Classic Page View during **Focus Mode**: surah and juz above the text, page number below it in one corner, and the hizb in the other corner on pages where a new quarter begins |
| **Top Bar** | Auto-hiding top bar (Surah/Verse/Juz/Page navigation pill with a small chevron · Bookmark pill · Settings) |
| **Bottom Bar** | Auto-hiding bottom bar (**Sun/Moon** theme toggle and **Layout Switch** on the left · page number · **Listen** chip on the right; same sides in every language; the **Mini Player** covers it while reciting). The buttons can be hidden, and the hizb shown under the page number, in Settings → General → Advanced → **Customize UI**, which can also show the Top Bar surah name in Arabic while the app is in English |
| **Mini Player** | Text-free pill that takes the bottom bar's place in both layouts while reciting (Speed · Repeat · Restart · Prev · Play/Pause · Next · Playback Options · Stop); the highlighted verse shows what is playing. Tapping Speed moves to the next speed; the repeat icon is gray when off and green when on, and opens a small menu (Off, 2, 3, 5, 10, ∞) above the player; **Restart** (↺) plays the current verse from its beginning; ✕ stops the audio and closes the player |

## Study Page

| Term | What it refers to |
|---|---|
| **Study Page** | Popup opened by holding or double-tapping a verse (`Standard` `76dvh`, or `Full-Screen Mode` by dragging up, scrolling, or **Full Screen** in the `⋯` menu; drag down or tap **Exit Full Screen** to leave) |
| **Grab Bar** | Top handle + verse ref/title + action icons (`Play`, `Bookmark` for the one reading place, `Save` heart for a **Saved Verse**, `Share`, `⋯` More, `Close`); `⋯` holds **Copy Arabic Verse**, **Full Screen**, **Play This Verse Only**, **Play a Range**, **Playback Options** and **Customize study tabs** |
| **Share Modal** | Unified share sheet for **This Verse**, **Range (A–B)**, or **Full Page** with **Share Text**, **Copy Text**, and **Share Audio (MP3)** |
| **Verse Panel** | Scrollable 2-line Arabic ayah strip right below the Grab Bar |
| **Saved Verse** | A verse kept with the heart button, or by adding a **Note** from the `Add Note` row, which is on every verse; the note can be marked as a **Question** (blue `?`, with a `Question` label in the list) to review later with the `All / Questions` filter; saved verses are listed under `Saved` in the **Navigate Modal**, and their number circle is tinted in the heart's color in the reader |
| **Saved Verses & Notes** | Export, Import and Delete All buttons in Settings → General → Advanced; the file holds only **Saved Verses** and their notes, and importing adds to them. The Delete All and Reset App warnings also offer the export |
| **Note Strip** | **Add Note**, or the note itself, under the **Verse Panel** while the verse is saved; tap to write or edit |
| **Playback Options** | Playback mode (Continuous, This Verse, Range), **Repeat Each Verse** (Off, 2, 3, 5, 10, ∞), speed and reciter; Play and **Listen** follow the mode; the mode and repeat return to Continuous and Off when the app is opened fresh |
| **Study Stack** | Row of all enabled **Study Tabs** inside the **Study Page** |
| **Study Tab** | One section in the **Study Stack** (`Tafsir`, `Word-by-Word`, `Arabic Dictionary`, `Cause of Revelation`, `Translation`) |
| **Edit Tabs Pill** | Pencil icon at the very end of the **Study Stack** |
| **Study Panel** | Scrollable area beneath the **Study Stack** |
| **Study Card** | Each card inside the **Study Panel** (Translation, Tafsir, Cause of Revelation, etc.) |
| **Study Page Footer** | Pinned `Previous` / verse ref / `Next` bar at the bottom of the **Study Page** |

## Settings & Onboarding

| Term | What it refers to |
|---|---|
| **Study Panel Text** | Text size setting inside `General` controlling body/meaning text across all **Study Tabs** |
| **Active Tabs** | Top drag-reorderable list of visible **Study Tabs** (`#1` opens by default) |
| **Add a Reference** | Bottom section inside `Study Tabs` for hidden tabs and book libraries |
| **Books Libraries** | Drill-down libraries (`Translations` and `Tafsir Books` in UI) for enabling and reordering translation editions and tafsir commentaries (`Enabled` + available list; tafsir books also have an `ⓘ` info view) |
| **Navigate Modal** | `Surah` / `Verse` / `Juz` / `Page` / `Saved` jump dialog opened from the **Top Bar** pill; its search also accepts verse references such as `2:255` |
