# Changelog

All notable changes to Meeting Invite for Gmail. The version shown in the add-on's
control panel is the `VERSION` constant in `src/Config.gs`; keep it, `package.json`
and this file in sync (the tests check).

## 1.1.0 — 2026-12-03

- New **Key type** choice on the setup card and in the control panel: *Free key* or *Paid key (billing on)*.
  It's stored per user and is informational only (the key works the same either way); it decides which
  privacy note you see. Not chosen yet = treated as free, with the warning shown.
  - Free: Google may use the email text sent to Gemini to improve its products, and people may review it.
    Not recommended for work or sensitive email.
  - Paid: Google doesn't use your data to improve its products. Recommended for work email.
- The control panel shows the chosen key type, with an "About paid keys" link to Google's billing guide.
- Docs, site and privacy policy explain free vs paid keys, with links to Google's Gemini API terms.
- Manifest: `https://ai.google.dev/` added to the allowed link prefixes (for the billing guide link).
  Re-paste `appsscript.json` along with the `.gs` files when updating a copy.

## Docs — 2026-12-03

- The shared template is live: Option A (copy the template) is now the main install path, with the
  paste-the-files method as the fallback. No code change; the add-on stays at 1.0.0.

## 1.0.0 — 2026-12-02

First public release.

- Reads the open Gmail thread, finds the agreed (or offered) meeting time, and prefills a Google Calendar invite.
- Google Meet (default, a new Meet link per invite) or In person with a location.
- Bring your own free Gemini API key: first-run setup card with a Test key button.
- Control panel: account, masked key with Change / Test / Remove, key status, model, version, usage this month,
  defaults (meeting length, time zone that follows your calendar, reminder, organization name), help links and Reset.
- Uses your Google Calendar's time zone by default.
- Friendly messages for a missing or rejected key, usage limits, and Gemini busy errors.
- Works in the Gmail mobile apps (Android and iPhone).
- Duplicate checks: warns when the meeting is already on your calendar or the time moved.
