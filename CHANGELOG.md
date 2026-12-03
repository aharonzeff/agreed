# Changelog

All notable changes to Meeting Invite for Gmail. The version shown in the add-on's
control panel is the `VERSION` constant in `src/Config.gs`; keep it, `package.json`
and this file in sync (the tests check).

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
