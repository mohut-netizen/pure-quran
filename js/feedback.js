import { isIosDevice } from './share.js';

/**
 * Google Forms Feedback Configuration
 *
 * To connect your Google Form:
 * 1. Open your Google Form -> "Send" -> copy the share link and paste it as `viewUrl`.
 * 2. Replace `/viewform` with `/formResponse` for `formResponseUrl`.
 * 3. In the live form, inspect each field (or use "Get pre-filled link") to copy
 *    the `entry.XXXXXXX` IDs below. Replacing a question gives it a new ID,
 *    and answers sent to the old one are lost without an error.
 * 4. The Category and Platform choices in Google Forms must match the values sent here:
 *    `data-feedback-cat` in index.html and `detectDevice()` below. The rest are short answers.
 */
export const FEEDBACK_FORM = {
  viewUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSd0H7LR_ZqM5vGrI4YbP4oCh9EWrJbgP3293MNfaptZNv5SbQ/viewform',
  formResponseUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSd0H7LR_ZqM5vGrI4YbP4oCh9EWrJbgP3293MNfaptZNv5SbQ/formResponse',
  entries: {
    category: 'entry.91972978',
    message: 'entry.821618921',
    platform: 'entry.1827394810',
    version: 'entry.338844710',
    model: 'entry.49986285',
    browser: 'entry.1197684600',
    email: 'entry.363429301',
  },
};

function isHomeScreenApp() {
  return Boolean(navigator.standalone) || window.matchMedia('(display-mode: standalone)').matches;
}

/** The browser's name and main version, or '' if it doesn't say. Browsers built on another, such as Zen, give that one's name. */
function detectBrowser(ua) {
  const names = [
    ['Edge', /\bEdg(?:A|iOS)?\/(\d+)/],
    ['Opera', /\b(?:OPR|OPT)\/(\d+)/],
    ['Samsung Internet', /\bSamsungBrowser\/(\d+)/],
    ['Firefox', /\b(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /\b(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', /\bVersion\/(\d+)[\d.]* (?:Mobile\/\w+ )?Safari\//],
  ];
  for (const [name, pattern] of names) {
    const match = ua.match(pattern);
    if (match) return `${name} ${match[1]}`;
  }
  return '';
}

/** iPhones and iPads no longer tell their own version from 18.6 on, but Safari has the same number. */
function detectIosVersion(ua) {
  const safari = ua.match(/\bVersion\/(\d+(?:\.\d+)?)[\d.]* (?:Mobile\/\w+ )?Safari\//);
  if (safari) return safari[1];
  const os = ua.match(/\bOS (\d+)_(\d+)/);
  if (!os) return '';
  const isFrozen = Number(os[1]) === 18 && Number(os[2]) >= 6;
  return isFrozen ? '' : `${os[1]}.${os[2]}`;
}

/**
 * What the device says about itself, for the form's fields. `platform` is one of the form's choices and
 * `os` names the system; `version`, `model` and `browser` are '' when unknown, and the reader is asked.
 */
export async function detectDevice() {
  const ua = navigator.userAgent;
  const device = { platform: 'Other', os: '', version: '', model: '', browser: detectBrowser(ua) };

  if (isIosDevice()) {
    device.platform = 'iPhone or iPad';
    device.os = /iPhone|iPod/.test(ua) ? 'iOS' : 'iPadOS';
    const version = detectIosVersion(ua);
    if (version) device.version = `${device.os} ${version}`;
  } else {
    // Chrome and browsers built on it tell the real version and model only when asked
    const hints = await navigator.userAgentData
      ?.getHighEntropyValues(['platformVersion', 'model'])
      .catch(() => null);
    const [major = 0, minor = 0] = (hints?.platformVersion || '').split('.').map(Number);
    if (/Android/.test(ua)) {
      device.platform = device.os = 'Android';
      const [, version = '', model = ''] = ua.match(/Android (\d+)[\d.]*; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/) || [];
      const isHidden = model === 'K'; // stands for every model, along with Android 10
      const isModel = !isHidden && !/^(Mobile|Tablet)$/.test(model);
      if (major || (version && !isHidden)) device.version = `Android ${major || version}`;
      device.model = hints?.model || (isModel ? model : '');
    } else if (/Macintosh/.test(ua)) {
      device.platform = 'Mac';
      device.os = 'macOS';
      if (major) device.version = `macOS ${major}.${minor}`;
    } else if (/Windows/.test(ua)) {
      device.platform = device.os = 'Windows';
      if (major) device.version = major >= 13 ? 'Windows 11' : 'Windows 10';
    } else if (/CrOS/.test(ua)) {
      device.version = 'ChromeOS';
    } else if (/Linux/.test(ua)) {
      device.version = 'Linux';
    }
  }

  const around = device.browser ? ` (${device.browser})` : '';
  if (window.SafaAndroid) device.browser = `Android app${around}`;
  else if (isHomeScreenApp()) device.browser = `Home Screen app${around}`;
  return device;
}

export function isFeedbackConfigured() {
  return Boolean(
    FEEDBACK_FORM.formResponseUrl &&
      FEEDBACK_FORM.entries.category &&
      FEEDBACK_FORM.entries.message
  );
}

export async function submitFeedback({ category, message, platform = '', version = '', model = '', browser = '', email = '' }) {
  if (!isFeedbackConfigured()) {
    const err = new Error('NOT_CONFIGURED');
    err.code = 'NOT_CONFIGURED';
    throw err;
  }

  const body = new URLSearchParams();
  body.append(FEEDBACK_FORM.entries.category, category);
  body.append(FEEDBACK_FORM.entries.message, message);
  for (const [key, value] of Object.entries({ platform, version, model, browser, email })) {
    if (FEEDBACK_FORM.entries[key] && value) body.append(FEEDBACK_FORM.entries[key], value);
  }

  // Google Forms does not send CORS headers on /formResponse, so use no-cors.
  // The response is opaque; rejection only occurs on true network failure.
  await fetch(FEEDBACK_FORM.formResponseUrl, {
    method: 'POST',
    mode: 'no-cors',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: body.toString(),
  });
}
