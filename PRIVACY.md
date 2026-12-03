# Privacy

_Last updated: December 3, 2026_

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
- the key type you picked (Free key or Paid key), which only changes the privacy notes you see,
- your control panel choices (meeting length, time zone, reminder, organization name,
  other addresses, model),
- a count of AI checks this month, the last key test result, and threads you dismissed,
- cached results for up to 6 hours.

**Control panel > Reset all settings** deletes all of it. Uninstalling the add-on stops it running.

## Calendar

The add-on creates an event only when you tap **Send invite**. Google Calendar then emails the
invitation to the guests, as it does for any event you create. The add-on also looks at events on
your calendar around the proposed time to warn about duplicates; that information stays in your account.

## Free key or paid key: what it means for your privacy

You choose the key, and the add-on asks which kind it is (**Key type** on the setup card and in the
control panel). **Nothing goes to the add-on's author either way.** The choice is informational: the
add-on sends the same request with either key and can't check your billing. What changes is what
Google may do with the email text, under
[Google's Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms) (see also the
[pricing page](https://ai.google.dev/gemini-api/docs/pricing), which lists "Content used to improve our products" for the free tier and
"Content **not** used to improve our products" for the paid tier):

- **Free key:** Google may use the email text sent to Gemini to improve its products, and people may review it. Not recommended for work or sensitive email.
  Google's terms say that on unpaid services it uses what you submit and the responses to improve its
  products, that human reviewers may read, annotate and process API input and output (after
  disconnecting it from your account and key), and not to submit sensitive, confidential or personal
  information. Free keys also have usage limits and are busier.
- **Paid key (billing on):** Google doesn't use your data to improve its products. Recommended for work email.
  A key is paid when its Google Cloud project has an active billing account. Google's terms say it
  then doesn't use your prompts or responses to improve its products, processes them under its Data
  Processing Addendum, and logs them for a limited time only to detect abuse and for legal
  requirements. A typical check costs a fraction of a cent. How to turn billing on:
  [Gemini API billing](https://ai.google.dev/gemini-api/docs/billing) or [step 5 of the install guide](https://github.com/aharonzeff/meeting-invite/blob/main/docs/INSTALL.md).
- **In the European Economic Area, Switzerland or the UK:** Google's terms allow only paid use when an
  app is made available to users there, so use a **paid key**. (The terms also say the paid-tier data
  rules apply there to all Gemini API use, even free quota.)

If you leave Key type unset, the add-on treats your key as free and shows the free-key warning.
Google's terms also say the Gemini API is for people 18 or older.

## Google user data

The add-on's use of information received from Google APIs adheres to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements. Data is used only to provide the add-on's visible features
(finding the meeting time and creating the invite you confirm). It is not sold, not used for
advertising and not read by humans.

## Contact

Questions: open an issue at https://github.com/aharonzeff/meeting-invite/issues (please don't
paste email content or keys).
