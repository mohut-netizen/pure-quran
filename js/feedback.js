/**
 * Google Forms Feedback Configuration
 *
 * To connect your Google Form:
 * 1. Open your Google Form -> "Send" -> copy the share link and paste it as `viewUrl`.
 * 2. Replace `/viewform` with `/formResponse` for `formResponseUrl`.
 * 3. In the live form, inspect each field (or use "Get pre-filled link") to copy
 *    the `entry.XXXXXXX` IDs for Category, Message, and Email below.
 * 4. Make sure the Category dropdown/multiple-choice options in Google Forms match
 *    the values: "Bug", "Suggestion", "Translation", "Other".
 */
export const FEEDBACK_FORM = {
  viewUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSd0H7LR_ZqM5vGrI4YbP4oCh9EWrJbgP3293MNfaptZNv5SbQ/viewform',
  formResponseUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSd0H7LR_ZqM5vGrI4YbP4oCh9EWrJbgP3293MNfaptZNv5SbQ/formResponse',
  entries: {
    category: 'entry.995040073',
    message: 'entry.79168681',
    email: 'entry.1020820683',
  },
};

export function isFeedbackConfigured() {
  return Boolean(
    FEEDBACK_FORM.formResponseUrl &&
      FEEDBACK_FORM.entries.category &&
      FEEDBACK_FORM.entries.message
  );
}

export async function submitFeedback({ category, message, email = '' }) {
  if (!isFeedbackConfigured()) {
    const err = new Error('NOT_CONFIGURED');
    err.code = 'NOT_CONFIGURED';
    throw err;
  }

  const body = new URLSearchParams();
  body.append(FEEDBACK_FORM.entries.category, category);
  body.append(FEEDBACK_FORM.entries.message, message);
  if (FEEDBACK_FORM.entries.email && email) {
    body.append(FEEDBACK_FORM.entries.email, email);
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
