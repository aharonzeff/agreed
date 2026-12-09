# Changelog

All notable changes to Agreed (formerly Meeting Invite) for Gmail. The version shown in the add-on's
control panel is the `VERSION` constant in `src/Config.gs`; keep it, `package.json`
and this file in sync (the tests check).

## 1.3.1 — 2026-12-09

- **Private usage stats for the publisher** (`src/Stats.gs`, hosted mode only). When the Script Property
  `OWNER_EMAIL` holds the publisher's Google account, that account's control panel shows a **Publisher**
  section with a **Usage stats (publisher)** button. The card shows, per UTC day: active users, AI checks
  (free checks and checks on users' own keys), users who hit the per-user free limit, users on their own
  key, the global cap status and users turned away by it, and the last 30 days. Counts only: users are
  counted by the same one-way hashed id as the free-check counters; no email address is stored or shown.
  Everyone else, and every template copy, sees nothing new.
- Earlier days' per-user counters are now folded into a daily totals summary (`d.YYYYMMDD`) before they are
  deleted, so per-user data still never outlives its day. Summaries are kept for 30 days, then pruned.

## 1.3.0 — 2026-12-09

Groundwork for the Google Workspace Marketplace edition (one-click install). Copies of the template are
unchanged: hosted mode only switches on in a deployment whose Script Properties hold `HOSTED_GEMINI_KEY`.

- **Hosted mode** (`src/Hosted.gs`): users without their own key get **10 free AI checks per day** on the
  deployment's paid Gemini key. First run needs no key: the homepage shows the free checks left today.
- **One-tap agreement before anything is sent** (hosted mode): the first-run card says what Agreed reads,
  that it goes to Google's Gemini API on a paid plan (not used for training), and what is kept. Nothing is
  sent until the user taps **Turn on Agreed**; the control panel can turn AI reading off again. This follows
  the Google Workspace user data policy's in-app disclosure and consent rule.
- **Your own key always wins.** Add one in the control panel for unlimited checks; remove it to go back to
  the free checks. The custom Model setting applies only to your own key.
- **Global daily safety cap** (default 2,000 checks per UTC day, max 10,000). Both limits are Script
  Properties: `HOSTED_DAILY_PER_USER`, `HOSTED_DAILY_GLOBAL_CAP` (0 turns free checks off), plus `HOSTED_MODEL`.
- Counting is per user per UTC day under a one-way hash (SHA-256 of a salt and the address, 16 hex
  characters); the address itself is never stored. Counters sit in Script Properties (32 shards plus a daily
  total), updated under `LockService` so concurrent users can't overshoot; yesterday's counters are deleted
  on the first check of a new day. A failed AI call gives the check back.
- Friendly limit cards ("Free checks used up for today", "Free checks paused for today") with the reset time
  in the user's zone, an **Add my own key** button, and the manual invite form.
- Errors on the hosted key never mark the user's own key as broken.
- In hosted mode the execution logs redact email content (subjects, evidence, addresses, times), because
  every user's logs land in the deployment owner's Cloud project.
- New tests: `tests/hosted.test.js`.

## 1.2.0 — 2026-12-03

- Renamed the add-on to **Agreed** (site, docs, card title, and the Apps Script project name).
- New palette in the Google family, not a copy of Google's brand colors: primary blue `#1A73D9`, with
  red `#DE3B30`, yellow `#F2B90D` and green `#1E8A46` as accents, on white and light-grey surfaces.
  New calendar-and-check logo; typography is Inter.
- Website, privacy page, README and install guide use the new name, colors and logo.
- The add-on icon (`logoUrl`) now points at the hosted logo on the project site, not Google's Calendar icon.
- Event-property `createdBy` stays `meeting-invite-addon` so invites already created by 1.0/1.1 still match.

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
