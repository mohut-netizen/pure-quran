import { getState, updateThemePrefs } from './store.js';
import { formatThemeName, t } from './i18n.js';

const THEME_META_COLORS = {
  light: '#FBF8F1',
  sepia: '#F2E7D0',
  dark: '#1E2022',
};

let mediaQuery = null;
let timerId = null;
let onChangeCallback = null;

function parseTimeToMinutes(str, fallback) {
  if (!str || typeof str !== 'string') return fallback;
  const parts = str.split(':');
  if (parts.length !== 2) return fallback;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
  return ((h % 24) * 60 + (m % 60));
}

function formatMinutesHHMM(totalMin) {
  const wrapped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const suffix = h24 >= 12 ? t('pmLabel') : t('amLabel');
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Local NOAA solar approximation for sunrise & sunset in local minutes since midnight.
 * Falls back to estimated coordinates from device timezone offset if user hasn't set coords.
 */
export function computeSunTimes(date = new Date(), lat = null, lng = null) {
  const tzOffsetHours = -date.getTimezoneOffset() / 60;
  const useLat = Number.isFinite(lat) ? lat : 38.0; // gentle mid-latitude fallback
  const useLng = Number.isFinite(lng) ? lng : tzOffsetHours * 15;

  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date - start;
  const dayOfYear = Math.floor(diff / 86400000);

  const deg2rad = Math.PI / 180;
  const rad2deg = 180 / Math.PI;

  const gamma = (2 * Math.PI / 365) * (dayOfYear - 1);
  const eqtime = 229.18 * (
    0.000075 +
    0.001868 * Math.cos(gamma) -
    0.032077 * Math.sin(gamma) -
    0.014615 * Math.cos(2 * gamma) -
    0.040849 * Math.sin(2 * gamma)
  );
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = useLat * deg2rad;
  const zenith = 90.833 * deg2rad;
  const cosHa = (Math.cos(zenith) / (Math.cos(latRad) * Math.cos(decl))) - Math.tan(latRad) * Math.tan(decl);
  const clamped = Math.max(-1, Math.min(1, cosHa));
  const haDeg = Math.acos(clamped) * rad2deg;

  const sunriseUtc = 720 - 4 * (useLng + haDeg) - eqtime;
  const sunsetUtc = 720 - 4 * (useLng - haDeg) - eqtime;

  const sunriseLocal = ((sunriseUtc + tzOffsetHours * 60) % 1440 + 1440) % 1440;
  const sunsetLocal = ((sunsetUtc + tzOffsetHours * 60) % 1440 + 1440) % 1440;

  return {
    sunriseMin: sunriseLocal,
    sunsetMin: sunsetLocal,
    estimated: !Number.isFinite(lat) || !Number.isFinite(lng),
  };
}

function getScheduleBounds(themePrefs, now = new Date()) {
  if (themePrefs.autoMethod === 'solar') {
    const { sunriseMin, sunsetMin, estimated } = computeSunTimes(
      now,
      themePrefs.lat !== null && themePrefs.lat !== '' ? Number(themePrefs.lat) : null,
      themePrefs.lng !== null && themePrefs.lng !== '' ? Number(themePrefs.lng) : null
    );
    return {
      lightStartMin: Math.round(sunriseMin),
      darkStartMin: Math.round(sunsetMin),
      estimated,
    };
  }
  return {
    lightStartMin: parseTimeToMinutes(themePrefs.lightStart, 6 * 60 + 30),
    darkStartMin: parseTimeToMinutes(themePrefs.darkStart, 19 * 60),
    estimated: false,
  };
}

function isDarkForMinutes(nowMin, lightStartMin, darkStartMin) {
  if (lightStartMin === darkStartMin) return false;
  if (darkStartMin > lightStartMin) {
    // Typical: Light 06:30 -> Dark 19:00
    return nowMin >= darkStartMin || nowMin < lightStartMin;
  }
  // Inverted schedule
  return nowMin >= darkStartMin && nowMin < lightStartMin;
}

function nextSwitchTimestamp(now, lightStartMin, darkStartMin) {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const candidates = [lightStartMin, darkStartMin].map((m) => {
    const d = new Date(now);
    d.setSeconds(0, 0);
    d.setHours(Math.floor(m / 60), m % 60, 0, 0);
    if (d.getTime() <= now.getTime()) {
      d.setDate(d.getDate() + 1);
    }
    return d.getTime();
  });
  return Math.min(...candidates);
}

export function getPreferredLightTheme() {
  return getState().theme.preferredLightTheme === 'sepia' ? 'sepia' : 'light';
}

export function resolveTheme(now = new Date()) {
  const prefs = getState().theme;
  const dayTheme = prefs.preferredLightTheme === 'sepia' ? 'sepia' : 'light';

  // Check manual quick-toggle override expiry
  if (prefs.overrideTheme) {
    if (!prefs.overrideUntil || now.getTime() < prefs.overrideUntil) {
      return prefs.overrideTheme;
    }
    // Expired — clear quietly
    updateThemePrefs({ overrideTheme: null, overrideUntil: null });
  }

  switch (prefs.mode) {
    case 'light':
      return 'light';
    case 'sepia':
      return 'sepia';
    case 'dark':
      return 'dark';
    case 'system':
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : dayTheme;
    case 'auto': {
      const { lightStartMin, darkStartMin } = getScheduleBounds(prefs, now);
      const nowMin = now.getHours() * 60 + now.getMinutes();
      return isDarkForMinutes(nowMin, lightStartMin, darkStartMin) ? 'dark' : dayTheme;
    }
    default:
      return dayTheme;
  }
}

export function getScheduleSummary() {
  const prefs = getState().theme;
  const now = new Date();
  const { lightStartMin, darkStartMin, estimated } = getScheduleBounds(prefs, now);
  const label = prefs.autoMethod === 'solar'
    ? t('scheduleSolarSummary', {
        light: formatMinutesHHMM(lightStartMin),
        dark: formatMinutesHHMM(darkStartMin),
        est: estimated ? t('scheduleSolarEst') : '',
      })
    : t('scheduleCustomSummary', {
        day: formatThemeName(getPreferredLightTheme()),
        light: formatMinutesHHMM(lightStartMin),
        dark: formatMinutesHHMM(darkStartMin),
      });
  return label;
}

export function applyTheme() {
  const effective = resolveTheme();
  document.documentElement.setAttribute('data-theme', effective);

  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLORS[effective] || '#FBF8F1');
  }
  document.documentElement.style.backgroundColor = THEME_META_COLORS[effective] || '#FBF8F1';

  const label = document.getElementById('hud-theme-label');
  if (label) {
    const mode = getState().theme.mode;
    const cap = formatThemeName(effective);
    label.textContent = mode === 'auto' ? `${cap} · ${t('themeAutoSuffix')}` : cap;
  }

  if (onChangeCallback) onChangeCallback(effective);
  return effective;
}

/**
 * Quick theme toggle handler: instantaneously toggles Light <-> Dark.
 * If Auto by Time is active, acts as a manual override until the next scheduled switch.
 */
export function toggleLightDarkOverride() {
  const current = resolveTheme();
  const dayTheme = getPreferredLightTheme();
  const next = current === 'dark' ? dayTheme : 'dark';
  const prefs = getState().theme;

  if (prefs.mode === 'auto') {
    const now = new Date();
    const { lightStartMin, darkStartMin } = getScheduleBounds(prefs, now);
    const until = nextSwitchTimestamp(now, lightStartMin, darkStartMin);
    updateThemePrefs({ overrideTheme: next, overrideUntil: until });
  } else if (prefs.mode === 'system') {
    updateThemePrefs({ overrideTheme: next, overrideUntil: null });
  } else {
    updateThemePrefs({ mode: next, overrideTheme: null, overrideUntil: null });
  }

  applyTheme();
  return next;
}

export function clearThemeOverride() {
  updateThemePrefs({ overrideTheme: null, overrideUntil: null });
  applyTheme();
}

export function initTheme(cb) {
  onChangeCallback = cb;
  if (window.matchMedia) {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', () => {
      if (getState().theme.mode === 'system') {
        applyTheme();
      }
    });
  }

  applyTheme();

  // Re-evaluate auto schedule every 30 seconds and when app wakes up
  if (timerId) clearInterval(timerId);
  timerId = setInterval(() => {
    const { mode, overrideUntil } = getState().theme;
    if (mode === 'auto' || overrideUntil) {
      applyTheme();
    }
  }, 30000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) applyTheme();
  });
}
