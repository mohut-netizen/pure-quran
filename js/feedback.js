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
 * 4. Make sure the Category dropdown/multiple-choice options in Google Forms match
 *    the values: "Bug", "Suggestion", "Translation", "Other", and the Platform options
 *    those of `#feedback-platform`. Browser is a short answer.
 */
export const FEEDBACK_FORM = {
  viewUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSd0H7LR_ZqM5vGrI4YbP4oCh9EWrJbgP3293MNfaptZNv5SbQ/viewform',
  formResponseUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSd0H7LR_ZqM5vGrI4YbP4oCh9EWrJbgP3293MNfaptZNv5SbQ/formResponse',
  entries: {
    category: 'entry.1248467566',
    message: 'entry.1263176514',
    platform: 'entry.1975076278',
    browser: 'entry.392050508',
    email: 'entry.42896025',
  },
};

/** One of the form's Platform options. */
export function detectPlatform() {
  if (isIosDevice()) return 'iPhone or iPad';
  const ua = navigator.userAgent;
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac';
  return /Windows/.test(ua) ? 'Windows' : 'Other';
}

export function isHomeScreenApp() {
  return Boolean(navigator.standalone) || window.matchMedia('(display-mode: standalone)').matches;
}

export function isFeedbackConfigured() {
  return Boolean(
    FEEDBACK_FORM.formResponseUrl &&
      FEEDBACK_FORM.entries.category &&
      FEEDBACK_FORM.entries.message
  );
}

export async function submitFeedback({ category, message, platform = '', browser = '', email = '' }) {
  if (!isFeedbackConfigured()) {
    const err = new Error('NOT_CONFIGURED');
    err.code = 'NOT_CONFIGURED';
    throw err;
  }

  const body = new URLSearchParams();
  body.append(FEEDBACK_FORM.entries.category, category);
  body.append(FEEDBACK_FORM.entries.message, message);
  for (const [key, value] of Object.entries({ platform, browser, email })) {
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
