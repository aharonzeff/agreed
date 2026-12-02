# Privacy

_Last updated: December 2, 2026_

Meeting Invite is open-source software that runs **inside your own Google account**
(as a Google Apps Script add-on). There is no server run by the author, no sign-up and no tracking.

## What happens to your email

When you open an email thread with the add-on's panel open, the add-on:

1. Reads that one thread (sender, recipients, dates and the text of the latest few messages,
   with quoted history and signatures trimmed) through Google's Gmail add-on permission.
2. Sends that text from your Google account **directly to Google's Gemini API**
   (`generativelanguage.googleapis.com`) **using your own API key**, to find the meeting time.
3. Shows you the result. It keeps a short-lived copy of the result (not the email) in your
   Apps Script cache for up to 6 hours so reopening the thread is instant.

**Nothing is sent to the author** of this add-on or to anyone other than Google. The author never
sees your emails, your calendar, your key or your usage.

## What is stored, and where

All stored data lives in your own Google account (Apps Script user properties and cache):

- your Gemini API key (shown only masked, last 4 characters, in the control panel),
- your control panel choices (meeting length, time zone, reminder, organization name,
  other addresses, model),
- a count of AI checks this month, the last key test result, and threads you dismissed,
- cached results for up to 6 hours.

**Control panel > Reset all settings** deletes all of it. Uninstalling the add-on stops it running.

## Calendar

The add-on creates an event only when you tap **Send invite**. Google Calendar then emails the
invitation to the guests, as it does for any event you create. The add-on also looks at events on
your calendar around the proposed time to warn about duplicates; that information stays in your account.

## About Google's Gemini API: free tier vs. billing

Your key is between you and Google, under
[Google's Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms). Please read them. In short:

- **Free tier (no billing on the key):** Google says content you send on unpaid services may be
  used to improve its products, and human reviewers may read it. Free keys also have usage limits,
  and Google's service is sometimes busy; the add-on then shows "Gemini is busy, tap Re-check".
- **Billing turned on for the key (paid tier):** Google says it does not use your prompts or
  responses to improve its products, and paid keys get higher limits and fewer busy errors. A typical
  check costs a fraction of a cent.

- **In the European Economic Area, Switzerland or the UK:** Google's terms say the paid-tier data
  handling applies to all Gemini API use there, including free quota.

Google's terms also say the Gemini API is for people 18 or older. If your emails are confidential,
turn on billing for your key (Google AI Studio > Billing) or don't use the add-on on those threads.

## Google user data

The add-on's use of information received from Google APIs adheres to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements. Data is used only to provide the add-on's visible features
(finding the meeting time and creating the invite you confirm). It is not sold, not used for
advertising and not read by humans.

## Contact

Questions: open an issue at https://github.com/OWNER/meeting-invite-for-gmail/issues (please don't
paste email content or keys).
