import { getState } from './store.js';

export const STRINGS = {
  en: {
    appTitle: 'Pure Quran — Read & Understand',
    // Chrome & HUD
    ariaReaderControls: 'Reader controls',
    ariaNavJump: 'Open Surah, Juz, or Page navigation',
    hudMeta: 'Juz {juz} · Page {page}',
    pageOfTotal: 'Page {page} of {total}',
    juzLabel: 'Juz {juz}',
    pageLabel: 'Page {page}',
    ariaResumeBookmark: 'Jump to currently reading bookmark',
    titleResumeBookmark: 'Resume bookmark',
    ariaSwitchMode: 'Switch reading mode',
    titleSwitchMode: 'Toggle Scroll / Page View',
    ariaOpenSettings: 'Open settings',
    titleOpenSettings: 'Settings',
    ariaReader: 'Quran reader',
    ariaContinuousView: 'Continuous scroll view',
    loadingPrevPage: 'Loading previous page…',
    loadingNextPage: 'Loading next page…',
    ariaPageView: 'Classic page view',
    ariaPrevMushafPage: 'Previous Mushaf page',
    titlePrevPage: 'Previous page',
    ariaNextMushafPage: 'Next Mushaf page',
    titleNextPage: 'Next page',
    ariaPageProgress: 'Page progress',
    ariaJumpMushafPage: 'Jump to Mushaf page',
    ariaReadingMode: 'Reading mode',
    modeScrollShort: 'Scroll',
    modePageShort: 'Page View',
    titleThemeQuick: 'Toggle Light / Dark',
    gestureHintText: 'Hold or double-tap any verse to study · Tap to hide bars',
    ariaDismissHint: 'Dismiss hint',
    gotIt: 'Got it',

    // Themes
    themeLight: 'Light',
    themeSepia: 'Sepia',
    themeDark: 'Dark',
    themeSystem: 'System',
    themeAuto: 'Auto Time',
    themeAutoSuffix: 'Auto',
    toastLightMode: 'Light mode',
    toastSepiaMode: 'Sepia mode',
    toastDarkMode: 'Dark mode',
    toastThemeOverride: '{label} (override until next switch)',
    toastResumedSchedule: 'Resumed scheduled theme',
    toastModePage: 'Classic Page View',
    toastModeScroll: 'Continuous Scroll',
    toastResumedBookmark: 'Resumed {surah} {ref}',
    toastBookmarkMoved: 'Bookmark moved to {surah} {ref}',
    toastOfflinePage: 'Could not load page {page} offline',

    // Hizb
    hizbFull: 'Hizb {hizb}',
    hizbQuarter: '{frac} Hizb {hizb}',

    // Verse Sheet
    bookmark: 'Bookmark',
    bookmarked: 'Bookmarked',
    ariaSheetBookmark: 'Move reading bookmark to this verse',
    titleSheetBookmarkMove: 'Move Reading Bookmark Here',
    titleSheetBookmarkCurrent: 'This is your current reading bookmark',
    titleExpandSheet: 'Expand to full-screen Study Mode',
    titleCollapseSheet: 'Collapse to sheet',
    ariaToggleFullscreen: 'Toggle full-screen study mode',
    ariaCloseSheet: 'Close verse sheet',
    ariaReferenceModules: 'Reference modules',
    ariaPrevVerse: 'Previous verse',
    ariaNextVerse: 'Next verse',
    previous: 'Previous',
    next: 'Next',

    // Study Sheet States
    loadingTranslations: 'Loading translations…',
    noTranslation: 'No translation available for {ref}.',
    errorTranslations: 'Unable to load translations right now. Please check your connection.',
    loadingWbw: 'Loading word-by-word dictionary…',
    noWbw: 'Word breakdown not available for {ref}.',
    errorWbw: 'Word-by-word dictionary could not be reached. Please check your connection.',
    loadingArDict: 'Loading Arabic word meanings…',
    arDictEmptyNote: 'All words in verse {ref} are clear in meaning with no separate vocabulary note in Al-Siraj.',
    arDictSub: 'Al-Siraj Word Meanings · QuranEnc',
    arDictSubShort: 'Al-Siraj · QuranEnc',
    errorArDict: 'Unable to load Arabic Dictionary from QuranEnc right now.',
    loadingAsbab: 'Checking Causes of Revelation…',
    asbabTitle: 'Asbab al-Nuzul (Occasion of Revelation)',
    asbabShortTitle: 'Asbab al-Nuzul',
    asbabAuthor: 'Imam Ali ibn Ahmad al-Wahidi',
    asbabAuthorShort: 'Imam Al-Wahidi',
    asbabEmpty: 'No specific occasion of revelation is recorded for verse {ref} in Al-Wahidi\'s collection.',
    errorAsbab: 'Could not load Asbab al-Nuzul right now. Please check your connection.',
    noTafsirEnabled: 'No Tafsir books are enabled yet. Open Settings → Tafsir Books to pick your commentaries.',
    loadingCommentary: 'Loading commentary…',
    noTafsirEntry: 'No separate commentary entry for {ref} in this edition (it may be grouped with a neighboring verse).',
    errorTafsirBook: 'Unable to load {name} right now.',

    // Navigation Modal
    navigate: 'Navigate',
    ariaCloseNav: 'Close navigation menu',
    navSurah: 'Surah',
    navJuz: 'Juz',
    navPage: 'Page',
    searchSurahPlaceholder: 'Search Surah name or number…',
    noSurahMatch: 'No surah matches "{query}".',
    revelationMeccan: 'Meccan',
    revelationMedinan: 'Medinan',
    ayahsCount: '{count} ayahs',
    pageAbbrev: 'p. {page}',
    mushafPageRangeLabel: 'Mushaf Page (1 – 604)',
    goToPage: 'Go to Page',
    pageSummary: 'Page {page} · {surah} · Juz {juz}',
    quickLandmarks: 'Quick Landmarks',
    landmarkFatihah: 'Al-Fatihah (1)',
    landmarkBaqarah: 'Al-Baqarah (2)',
    landmarkKursi: 'Ayat al-Kursi (42)',
    landmarkKahf: 'Al-Kahf (293)',
    landmarkYasin: 'Ya-Sin (440)',
    landmarkMulk: 'Al-Mulk (562)',
    landmarkJuzAmma: 'Juz Amma (582)',
    landmarkLastPage: 'Last Page (604)',

    // Reader Messages
    readerLoadPageError: 'Unable to load page {page}. Connect to the internet to cache pages for offline reading.',
    readerPageNotCached: 'Page {page} isn\'t cached offline yet.',
    ariaSurahHeading: 'Surah {name}',
    ariaAyahLabel: 'Surah {surah} verse {ayah}',

    // Settings Modal
    settings: 'Settings',
    ariaCloseSettings: 'Close settings',
    settingsLanguage: 'Language',
    ariaLanguageMode: 'Interface language',
    langEnglish: 'English',
    langArabic: 'العربية',
    settingsReadingMode: 'Reading Mode',
    settingsReaderLayout: 'Reader Layout',
    settingsTextSize: 'Text Size',
    settingsTheme: 'Theme',
    ariaDefaultReadingMode: 'Default reading mode',
    modeScrollFull: 'Continuous Scroll',
    modePageFull: 'Classic Page View',
    settingsTypography: 'Typography & Display',
    arabicQuranText: 'Arabic Quran Text',
    translationTafsirText: 'Translation & Tafsir Text',
    sizePx: '{size} px',
    previewStudySample: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
    settingsAppearance: 'Appearance & Schedule',
    ariaThemeMode: 'Theme mode',
    resumeSchedule: 'Resume schedule',
    overrideAutoText: 'Override ({theme}) active until next scheduled switch.',
    overrideManualText: 'Override ({theme}) active.',
    ariaAutoMethod: 'Auto schedule method',
    autoCustomTime: 'Custom Time',
    autoSolar: 'Sunrise / Sunset',
    switchToDarkAt: 'Switch to Dark at',
    switchToLightAt: 'Switch to Light at',
    latitude: 'Latitude',
    longitude: 'Longitude',
    latPlaceholder: 'e.g. 40.71',
    lngPlaceholder: 'e.g. -74.01',
    useCurrentLocation: 'Use Current Location',
    solarLocal: 'Calculated locally',
    solarUnavailable: 'Geolocation unavailable',
    solarDetecting: 'Detecting…',
    solarSaved: 'Location saved locally',
    solarDenied: 'Permission denied (using estimate)',
    scheduleSolarSummary: 'Sunrise ~{light} · Sunset ~{dark}{est}',
    daytimeThemeLabel: 'Daytime theme',
    scheduleSolarEst: ' (est. from timezone)',
    scheduleCustomSummary: '{day} at {light} · Dark at {dark}',
    settingsTabOrder: 'Verse Sheet Tab Order',
    settingsTabOrderHint: 'Tab #1 opens automatically when you press and hold a verse. Reorder to customize your left/right swipe sequence.',
    defaultBadge: 'Default',
    settingsTafsirStack: 'Tafsir Books',
    settingsTafsirStackHint: 'Toggle which Arabic and English commentaries appear and arrange their vertical scroll order.',
    ariaMoveUp: 'Move up',
    ariaMoveDown: 'Move down',
    ariaEnableBook: 'Enable {name}',
    amLabel: 'AM',
    pmLabel: 'PM',

    // Reference Tabs
    tab_translation_label: 'Translation',
    tab_translation_short: 'Trans.',
    tab_translation_desc: 'Add multiple translations across languages, shown block by block for comparative study',
    tab_tafsir_label: 'Tafsir Books',
    tab_tafsir_short: 'Tafsir',
    tab_tafsir_desc: 'Add multiple Arabic & English commentaries, shown block by block for comparative study',
    tab_wbw_label: 'Word-by-Word',
    tab_wbw_short: 'Words',
    tab_wbw_desc: 'Arabic vocabulary breakdown with transliteration & meaning',
    tab_arabic_dict_label: 'Arabic Dictionary',
    tab_arabic_dict_short: 'Dict (AR)',
    tab_arabic_dict_desc: 'Golden Quran style word-by-word Arabic meanings (Al-Siraj · QuranEnc)',
    tab_asbab_label: 'Cause of Revelation',
    tab_asbab_short: 'Asbab',
    tab_asbab_desc: 'Al-Wahidi\'s Asbab al-Nuzul historical context',

    // Onboarding & App Tour
    toastArabicTafsirFirst: 'Tafsir moved first (Translations moved last)',
    btnReplayOnboarding: 'App Tour & Welcome Guide',
    obSkip: 'Skip',
    obBack: 'Back',
    obNext: 'Next',
    obGetStarted: 'Continue',
    obStartReading: 'Start Reading',
    obStepCounter: '{step} of {total}',
    obLangTitle: 'Welcome to Pure Quran',
    obLangSubtitle: 'Choose your preferred language · اختر لغتك المفضلة',
    obLangEnSub: 'Translations first',
    obLangArSub: 'التفسير أولاً',
    obLangNoteEn: 'English interface with Translation as the default study tab.',
    obLangNoteAr: 'Arabic interface (RTL). Tafsir is placed first and Translations move to the end.',
    obReadTitle: 'Two Serene Reading Views',
    obReadDesc: 'Read freely in Continuous Scroll or switch to the authentic 15-line Madani Mushaf Page View anytime.',
    obReadTip1: 'Single-tap anywhere to hide or show bars',
    obReadTip2: 'Switch Light / Dark anytime from the bottom bar or Settings',
    obMockScroll: 'Continuous Scroll',
    obMockPage: '15-Line Page View',
    obStudyTitle: 'Hold or Double-Tap to Study',
    obStudyDesc: 'Hold or double-tap any ayah to open a study sheet with Tafsir, translations, word-by-word meanings, Arabic dictionary, and Asbab al-Nuzul.',
    obStudyTip1: 'Swipe left or right between study tabs',
    obStudyTip2: 'Prev / Next stays locked on your active tab',
    obNavTitle: 'Navigate & Save Your Place',
    obNavDesc: 'Jump straight to any of the 114 Surahs, 30 Juz, or 604 pages. Keep one clean Reading Bookmark to resume right where you left off.',
    obNavMockBm: 'Currently Reading · 1:1',
    obNavTip1: 'Search Surahs in Arabic or English',
    obNavTip2: 'Tap the gold pill to resume anytime',
    obCustomTitle: 'Tailored to Your Reading',
    obCustomDesc: 'Switch between Light, Sepia, Dark, System, or automatic sunrise/sunset themes. Adjust font sizes and reorder your tabs and Tafsir books.',
    obCustomTip1: 'Change language or replay this tour in Settings',
    obCustomTip2: 'Pages & Tafsirs cache offline automatically',
    ariaOnboarding: 'Welcome and app overview',

    // Settings Sub-Pages & Study Tab Editor
    settingsBack: 'Settings',
    settingsGroupPreferences: 'Preferences',
    settingsGroupStudy: 'Study & Hold Menu',
    settingsCatGeneral: 'General',
    settingsCatGeneralSub: '{lang} · {mode}',
    settingsCatDisplay: 'Display & Themes',
    settingsCatDisplaySub: '{theme} · {qSize}px / {sSize}px',
    settingsCatStudyTabs: 'Verse Study Tabs',
    settingsCatStudyTabsShort: 'Study Tabs',
    settingsCatStudyTabsSub: '{count} active · Opens to {first}',
    settingsCatTafsir: 'Tafsir Books',
    settingsCatTafsirSub: '{count} enabled',
    settingsStudyTabsHint: 'Hold and drag any tab to reorder quickly. Tab #1 opens automatically when you hold a verse.',
    activeStudyTabs: 'Active Tabs',
    hiddenStudyTabs: 'Hidden Tabs',
    hiddenStudyTabsHint: 'Hidden tabs stay out of the verse hold menu until you add them back.',
    btnAddTab: 'Add',
    ariaHideTab: 'Hide {name}',
    ariaShowTab: 'Add {name} back',
    ariaDragHandle: 'Hold and drag to reorder',
    toastMinOneTab: 'At least one study tab must stay visible',
    toastTabsReset: 'Study tabs reset to default order',
    btnResetTabs: 'Reset to Default Order',
    btnEditTabsAria: 'Edit verse study tabs',
    btnEditTabsTitle: 'Customize study tabs',
    tafsirDragHint: 'Hold and drag commentaries to arrange their vertical scroll order, or toggle them on and off.',
    toastTabReordered: 'Tab order updated',
    addReferenceCard: 'Add a Reference',
    addReferenceCardHint: 'Re-add hidden study tabs or customize your Translations and Tafsir Books.',
    settingsCatTranslations: 'Translations',
    backToStudyTabs: 'Study Tabs',
    enabledCount: '{count} enabled',
    noneEnabledTranslation: 'None enabled · Tap to enable a translation book',
    noneEnabledTafsir: 'None enabled · Tap to enable a Tafsir book',
    enabledLabel: 'Enabled',
    availableByLanguage: 'Available by Language',
    transDragHint: 'Hold and drag enabled translations to set their order, or toggle them off.',
    noTranslationsEnabled: 'No translations are enabled yet. Open Settings → Study Tabs → Translations to add one.',
    toastNoEnabledAutoHide: '{tab} moved to Add a Reference',
  },

  ar: {
    appTitle: 'Pure Quran — قراءة وفهم',
    // Chrome & HUD
    ariaReaderControls: 'عناصر تحكم القارئ',
    ariaNavJump: 'فتح الانتقال إلى سورة أو جزء أو صفحة',
    hudMeta: 'الجزء {juz} · صفحة {page}',
    pageOfTotal: 'صفحة {page} من {total}',
    juzLabel: 'الجزء {juz}',
    pageLabel: 'صفحة {page}',
    ariaResumeBookmark: 'الانتقال إلى علامة القراءة الحالية',
    titleResumeBookmark: 'متابعة من العلامة',
    ariaSwitchMode: 'تبديل وضع القراءة',
    titleSwitchMode: 'تبديل التمرير / عرض الصفحات',
    ariaOpenSettings: 'فتح الإعدادات',
    titleOpenSettings: 'الإعدادات',
    ariaReader: 'قارئ القرآن',
    ariaContinuousView: 'عرض التمرير المتواصل',
    loadingPrevPage: 'جارٍ تحميل الصفحة السابقة…',
    loadingNextPage: 'جارٍ تحميل الصفحة التالية…',
    ariaPageView: 'عرض الصفحة الكلاسيكي',
    ariaPrevMushafPage: 'صفحة المصحف السابقة',
    titlePrevPage: 'الصفحة السابقة',
    ariaNextMushafPage: 'صفحة المصحف التالية',
    titleNextPage: 'الصفحة التالية',
    ariaPageProgress: 'تقدم الصفحات',
    ariaJumpMushafPage: 'الانتقال إلى صفحة المصحف',
    ariaReadingMode: 'وضع القراءة',
    modeScrollShort: 'تمرير',
    modePageShort: 'صفحات',
    titleThemeQuick: 'تبديل الوضع الفاتح / الداكن',
    gestureHintText: 'اضغط مطولاً أو انقر مرتين على أي آية للدراسة · انقر لإخفاء الأشرطة',
    ariaDismissHint: 'إخفاء التلميح',
    gotIt: 'حسناً',

    // Themes
    themeLight: 'فاتح',
    themeSepia: 'سيبيا',
    themeDark: 'داكن',
    themeSystem: 'النظام',
    themeAuto: 'تلقائي',
    themeAutoSuffix: 'تلقائي',
    toastLightMode: 'الوضع الفاتح',
    toastSepiaMode: 'وضع السيبيا',
    toastDarkMode: 'الوضع الداكن',
    toastThemeOverride: '{label} (تجاوز مؤقت حتى الموعد التالي)',
    toastResumedSchedule: 'تم استئناف الجدول الزمني للمظهر',
    toastModePage: 'عرض الصفحة الكلاسيكي',
    toastModeScroll: 'التمرير المتواصل',
    toastResumedBookmark: 'تمت المتابعة إلى {surah} {ref}',
    toastBookmarkMoved: 'تم نقل العلامة إلى {surah} {ref}',
    toastOfflinePage: 'تعذر تحميل الصفحة {page} دون اتصال',

    // Hizb
    hizbFull: 'الحزب {hizb}',
    hizbQuarter: '{frac} الحزب {hizb}',

    // Verse Sheet
    bookmark: 'علامة',
    bookmarked: 'محفوظة',
    ariaSheetBookmark: 'نقل علامة القراءة إلى هذه الآية',
    titleSheetBookmarkMove: 'نقل علامة القراءة إلى هنا',
    titleSheetBookmarkCurrent: 'هذه هي علامة القراءة الحالية',
    titleExpandSheet: 'توسيع إلى وضع الدراسة بملء الشاشة',
    titleCollapseSheet: 'تصغير النافذة',
    ariaToggleFullscreen: 'تبديل وضع الدراسة بملء الشاشة',
    ariaCloseSheet: 'إغلاق نافذة الآية',
    ariaReferenceModules: 'أقسام الدراسة والمراجع',
    ariaPrevVerse: 'الآية السابقة',
    ariaNextVerse: 'الآية التالية',
    previous: 'السابقة',
    next: 'التالية',

    // Study Sheet States
    loadingTranslations: 'جارٍ تحميل الترجمات…',
    noTranslation: 'لا توجد ترجمة متاحة للآية {ref}.',
    errorTranslations: 'تعذر تحميل الترجمات حالياً. يرجى التحقق من الاتصال.',
    loadingWbw: 'جارٍ تحميل معاني الكلمات…',
    noWbw: 'تحليل الكلمات غير متاح للآية {ref}.',
    errorWbw: 'تعذر الوصول إلى قاموس الكلمات حالياً. يرجى التحقق من الاتصال.',
    loadingArDict: 'جارٍ تحميل معاني الكلمات العربية…',
    arDictEmptyNote: 'جميع كلمات الآية {ref} واضحة المعنى ولا توجد ملاحظة مفردات منفصلة في كتاب السراج.',
    arDictSub: 'معاني الكلمات — السراج · QuranEnc',
    arDictSubShort: 'السراج · QuranEnc',
    errorArDict: 'تعذر تحميل المعجم العربي من QuranEnc حالياً.',
    loadingAsbab: 'جارٍ البحث في أسباب النزول…',
    asbabTitle: 'أسباب النزول',
    asbabShortTitle: 'أسباب النزول',
    asbabAuthor: 'الإمام علي بن أحمد الواحدي',
    asbabAuthorShort: 'الإمام الواحدي',
    asbabEmpty: 'لم يُذكر سبب نزول خاص للآية {ref} في كتاب الواحدي.',
    errorAsbab: 'تعذر تحميل أسباب النزول حالياً. يرجى التحقق من الاتصال.',
    noTafsirEnabled: 'لا توجد كتب تفسير مفعلة بعد. افتح الإعدادات ← كتب التفسير لاختيار التفاسير.',
    loadingCommentary: 'جارٍ تحميل التفسير…',
    noTafsirEntry: 'لا يوجد مدخل تفسير منفصل للآية {ref} في هذه الطبعة (قد يكون مدمجاً مع آية مجاورة).',
    errorTafsirBook: 'تعذر تحميل {name} حالياً.',

    // Navigation Modal
    navigate: 'انتقال',
    ariaCloseNav: 'إغلاق قائمة الانتقال',
    navSurah: 'السورة',
    navJuz: 'الجزء',
    navPage: 'الصفحة',
    searchSurahPlaceholder: 'ابحث باسم السورة أو رقمها…',
    noSurahMatch: 'لا توجد سورة تطابق "{query}".',
    revelationMeccan: 'مكية',
    revelationMedinan: 'مدنية',
    ayahsCount: '{count} آية',
    pageAbbrev: 'ص {page}',
    mushafPageRangeLabel: 'صفحة المصحف (1 – 604)',
    goToPage: 'انتقال',
    pageSummary: 'صفحة {page} · {surah} · الجزء {juz}',
    quickLandmarks: 'مواضع سريعة',
    landmarkFatihah: 'الفاتحة (1)',
    landmarkBaqarah: 'البقرة (2)',
    landmarkKursi: 'آية الكرسي (42)',
    landmarkKahf: 'الكهف (293)',
    landmarkYasin: 'يس (440)',
    landmarkMulk: 'الملك (562)',
    landmarkJuzAmma: 'جزء عمّ (582)',
    landmarkLastPage: 'الصفحة الأخيرة (604)',

    // Reader Messages
    readerLoadPageError: 'تعذر تحميل الصفحة {page}. اتصل بالإنترنت لحفظ الصفحات للقراءة دون اتصال.',
    readerPageNotCached: 'الصفحة {page} غير محفوظة للقراءة دون اتصال بعد.',
    ariaSurahHeading: 'سورة {name}',
    ariaAyahLabel: 'سورة {surah} الآية {ayah}',

    // Settings Modal
    settings: 'الإعدادات',
    ariaCloseSettings: 'إغلاق الإعدادات',
    settingsLanguage: 'اللغة',
    ariaLanguageMode: 'لغة الواجهة',
    langEnglish: 'English',
    langArabic: 'العربية',
    settingsReadingMode: 'وضع القراءة',
    settingsReaderLayout: 'تخطيط القارئ',
    settingsTextSize: 'حجم النص',
    settingsTheme: 'المظهر',
    ariaDefaultReadingMode: 'وضع القراءة الافتراضي',
    modeScrollFull: 'التمرير المتواصل',
    modePageFull: 'عرض الصفحة الكلاسيكي',
    settingsTypography: 'الخط والعرض',
    arabicQuranText: 'نص القرآن العربي',
    translationTafsirText: 'نص الترجمة والتفسير',
    sizePx: '{size} بكسل',
    previewStudySample: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ — نموذج نص الترجمة والتفسير.',
    settingsAppearance: 'المظهر والجدول الزمني',
    ariaThemeMode: 'وضع المظهر',
    resumeSchedule: 'استئناف الجدول',
    overrideAutoText: 'تجاوز مؤقت ({theme}) حتى الموعد المجدول التالي.',
    overrideManualText: 'تجاوز مؤقت ({theme}) نشط.',
    ariaAutoMethod: 'طريقة الجدول التلقائي',
    autoCustomTime: 'وقت مخصص',
    autoSolar: 'الشروق / الغروب',
    switchToDarkAt: 'التبديل إلى الداكن الساعة',
    switchToLightAt: 'التبديل إلى الفاتح الساعة',
    latitude: 'خط العرض',
    longitude: 'خط الطول',
    latPlaceholder: 'مثال: 21.42',
    lngPlaceholder: 'مثال: 39.83',
    useCurrentLocation: 'استخدام الموقع الحالي',
    solarLocal: 'يُحسب محلياً',
    solarUnavailable: 'تحديد الموقع غير متاح',
    solarDetecting: 'جارٍ التحديد…',
    solarSaved: 'تم حفظ الموقع محلياً',
    solarDenied: 'تم رفض الإذن (يُستخدم التقدير)',
    scheduleSolarSummary: 'الشروق ~{light} · الغروب ~{dark}{est}',
    daytimeThemeLabel: 'مظهر النهار',
    scheduleSolarEst: ' (تقديري حسب المنطقة الزمنية)',
    scheduleCustomSummary: '{day} الساعة {light} · الداكن الساعة {dark}',
    settingsTabOrder: 'ترتيب تبويبات نافذة الآية',
    settingsTabOrderHint: 'يُفتح التبويب رقم 1 تلقائياً عند الضغط المطول على أي آية. أعد الترتيب لتخصيص تسلسل السحب.',
    defaultBadge: 'افتراضي',
    settingsTafsirStack: 'كتب التفسير',
    settingsTafsirStackHint: 'فعّل كتب التفسير العربية والإنجليزية التي ترغب بها ورتّب تسلسل عرضها.',
    ariaMoveUp: 'نقل للأعلى',
    ariaMoveDown: 'نقل للأسفل',
    ariaEnableBook: 'تفعيل {name}',
    amLabel: 'ص',
    pmLabel: 'م',

    // Reference Tabs
    tab_translation_label: 'الترجمة',
    tab_translation_short: 'ترجمة',
    tab_translation_desc: 'أضف ترجمات متعددة بمختلف اللغات تُعرض متتابعة (كتلة تلو أخرى) للدراسة المقارنة',
    tab_tafsir_label: 'التفسير',
    tab_tafsir_short: 'تفسير',
    tab_tafsir_desc: 'أضف كتب تفسير عربية وإنجليزية متعددة تُعرض متتابعة (كتلة تلو أخرى) للدراسة المقارنة',
    tab_wbw_label: 'كلمة بكلمة',
    tab_wbw_short: 'كلمات',
    tab_wbw_desc: 'تحليل المفردات العربية مع النطق والمعنى',
    tab_arabic_dict_label: 'معاني الكلمات',
    tab_arabic_dict_short: 'القاموس',
    tab_arabic_dict_desc: 'معاني كلمات القرآن بأسلوب المصحف الذهبي (السراج · QuranEnc)',
    tab_asbab_label: 'أسباب النزول',
    tab_asbab_short: 'أسباب',
    tab_asbab_desc: 'أسباب النزول للواحدي والسياق التاريخي',

    // Onboarding & App Tour
    toastArabicTafsirFirst: 'تم تقديم التفسير أولاً ونقل الترجمة للأخير',
    btnReplayOnboarding: 'عرض الجولة التعريفية',
    obSkip: 'تخطي',
    obBack: 'السابق',
    obNext: 'التالي',
    obGetStarted: 'متابعة',
    obStartReading: 'ابدأ القراءة',
    obStepCounter: '{step} من {total}',
    obLangTitle: 'مرحباً بك في القرآن النقي',
    obLangSubtitle: 'اختر لغتك المفضلة · Choose your preferred language',
    obLangEnSub: 'Translations first',
    obLangArSub: 'التفسير أولاً',
    obLangNoteEn: 'واجهة إنجليزية مع جعل الترجمة التبويب الأول افتراضياً.',
    obLangNoteAr: 'واجهة عربية من اليمين لليسار. يُوضع التفسير أولاً وتُنقل الترجمة إلى النهاية.',
    obReadTitle: 'وضعان هادئان للقراءة',
    obReadDesc: 'اقرأ بسلاسة في التمرير المتواصل أو بدّل إلى عرض صفحات المصحف المدني (15 سطراً) في أي وقت.',
    obReadTip1: 'انقر نقرة واحدة لإخفاء أو إظهار الأشرطة',
    obReadTip2: 'بدّل بين الفاتح والداكن في أي وقت من الشريط السفلي أو الإعدادات',
    obMockScroll: 'التمرير المتواصل',
    obMockPage: 'عرض الصفحة (15 سطراً)',
    obStudyTitle: 'اضغط مطولاً أو انقر مرتين للدراسة',
    obStudyDesc: 'اضغط مطولاً أو انقر مرتين على أي آية لفتح نافذة الدراسة مع التفسير والترجمات ومعاني الكلمات والمعجم العربي وأسباب النزول.',
    obStudyTip1: 'اسحب يميناً أو يساراً للتنقل بين التبويبات',
    obStudyTip2: 'أزرار السابقة/التالية تبقى ثابتة على التبويب المفتوح',
    obNavTitle: 'تصفّح بسهولة واحفظ مكانك',
    obNavDesc: 'انتقل مباشرةً إلى أي سورة (114)، أو جزء (30)، أو صفحة (604). علامة قراءة واحدة تُعيدك فوراً إلى موضعك.',
    obNavMockBm: 'موضع القراءة · 1:1',
    obNavTip1: 'ابحث عن السور بالعربية أو الإنجليزية',
    obNavTip2: 'انقر على الشارة الذهبية للمتابعة فوراً',
    obCustomTitle: 'مخصّص لراحتك في القراءة',
    obCustomDesc: 'اختر بين المظهر الفاتح، أو السيبيا، أو الداكن، أو النظام، أو التبديل التلقائي حسب الشروق والغروب، وعدّل حجم الخط وترتيب التبويبات والتفاسير.',
    obCustomTip1: 'يمكنك تغيير اللغة أو إعادة هذه الجولة من الإعدادات',
    obCustomTip2: 'تُحفظ الصفحات والتفاسير تلقائياً للقراءة دون اتصال',
    ariaOnboarding: 'الترحيب والجولة التعريفية بالتطبيق',

    // Settings Sub-Pages & Study Tab Editor
    settingsBack: 'الإعدادات',
    settingsGroupPreferences: 'التفضيلات',
    settingsGroupStudy: 'الدراسة وقائمة الآية',
    settingsCatGeneral: 'عام',
    settingsCatGeneralSub: '{lang} · {mode}',
    settingsCatDisplay: 'العرض والمظهر',
    settingsCatDisplaySub: '{theme} · {qSize} / {sSize} بكسل',
    settingsCatStudyTabs: 'تبويبات دراسة الآية',
    settingsCatStudyTabsShort: 'تبويبات الدراسة',
    settingsCatStudyTabsSub: '{count} نشطة · يبدأ بـ {first}',
    settingsCatTafsir: 'كتب التفسير',
    settingsCatTafsirSub: '{count} مفعّلة',
    settingsStudyTabsHint: 'اضغط مطولاً واسحب أي تبويب لإعادة ترتيبه بسرعة. يُفتح التبويب رقم 1 تلقائياً عند الضغط المطول على أي آية.',
    activeStudyTabs: 'التبويبات النشطة',
    hiddenStudyTabs: 'التبويبات المخفية',
    hiddenStudyTabsHint: 'تبقى التبويبات المخفية خارج قائمة الدراسة حتى تضيفها مجدداً.',
    btnAddTab: 'إضافة',
    ariaHideTab: 'إخفاء {name}',
    ariaShowTab: 'إعادة إضافة {name}',
    ariaDragHandle: 'اضغط مطولاً واسحب لإعادة الترتيب',
    toastMinOneTab: 'يجب أن يبقى تبويب واحد على الأقل ظاهراً',
    toastTabsReset: 'تمت إعادة تبويبات الدراسة للترتيب الافتراضي',
    btnResetTabs: 'إعادة الترتيب الافتراضي',
    btnEditTabsAria: 'تعديل تبويبات دراسة الآية',
    btnEditTabsTitle: 'تخصيص تبويبات الدراسة',
    tafsirDragHint: 'اضغط مطولاً واسحب كتب التفسير لترتيب عرضها، أو فعّلها وأوقفها حسب رغبتك.',
    toastTabReordered: 'تم تحديث ترتيب التبويبات',
    addReferenceCard: 'إضافة مرجع',
    addReferenceCardHint: 'أعد إضافة التبويبات المخفية أو خصّص الترجمات وكتب التفسير.',
    settingsCatTranslations: 'الترجمات',
    backToStudyTabs: 'تبويبات الدراسة',
    enabledCount: '{count} مفعّلة',
    noneEnabledTranslation: 'لا يوجد مفعّل · انقر لتفعيل ترجمة',
    noneEnabledTafsir: 'لا يوجد مفعّل · انقر لتفعيل كتاب تفسير',
    enabledLabel: 'المفعّلة',
    availableByLanguage: 'المتاحة حسب اللغة',
    transDragHint: 'اضغط مطولاً واسحب الترجمات المفعّلة لتحديد ترتيبها، أو أوقف تفعيلها.',
    noTranslationsEnabled: 'لا توجد ترجمات مفعلة بعد. افتح الإعدادات ← تبويبات الدراسة ← الترجمات لإضافة ترجمة.',
    toastNoEnabledAutoHide: 'تم نقل {tab} إلى إضافة مرجع',
  },
};

export function getLang() {
  return getState().language === 'ar' ? 'ar' : 'en';
}

export function isRtl() {
  return getLang() === 'ar';
}

export function t(key, params = null) {
  const lang = getLang();
  const dict = STRINGS[lang] || STRINGS.en;
  let str = dict[key];
  if (str === undefined) {
    str = STRINGS.en[key] ?? key;
  }
  if (params && typeof str === 'string') {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function formatSurahName(meta) {
  if (!meta) return '';
  return isRtl() ? (meta.ar || meta.name || '') : (meta.en || meta.englishName || '');
}

export function formatRevelationType(type) {
  if (type === 'Meccan') return t('revelationMeccan');
  if (type === 'Medinan') return t('revelationMedinan');
  return type;
}

export function formatThemeName(themeId) {
  switch (themeId) {
    case 'light': return t('themeLight');
    case 'sepia': return t('themeSepia');
    case 'dark': return t('themeDark');
    case 'system': return t('themeSystem');
    case 'auto': return t('themeAuto');
    default: return themeId;
  }
}

export function formatTab(tab) {
  if (!tab) return { id: '', label: '', shortLabel: '', description: '' };
  return {
    ...tab,
    label: t(`tab_${tab.id}_label`),
    shortLabel: t(`tab_${tab.id}_short`),
    description: t(`tab_${tab.id}_desc`),
  };
}

export function formatHizbLocalized(hizbQuarter) {
  if (!hizbQuarter) return '';
  const hizb = Math.ceil(hizbQuarter / 4);
  const rem = (hizbQuarter - 1) % 4;
  if (rem === 0) return t('hizbFull', { hizb });
  const frac = rem === 1 ? '¼' : rem === 2 ? '½' : '¾';
  return t('hizbQuarter', { frac, hizb });
}

export function applyLanguageToDocument() {
  const lang = getLang();
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.setAttribute('lang', lang);
  document.documentElement.setAttribute('dir', dir);
  document.title = t('appTitle');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.dataset.i18nTitle));
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  });
}
