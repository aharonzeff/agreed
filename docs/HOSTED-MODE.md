# Hosted mode (Marketplace edition)

Agreed has two ways to run:

| | Template copy (today's install) | Marketplace edition (hosted mode) |
| --- | --- | --- |
| Who pays for Gemini | Each user, with their own key | The publisher, for the free daily checks |
| First run | Paste a Gemini key | Nothing to set up |
| Limit | Whatever the user's key allows | 10 free checks per user per day, then the user's own key |
| Turned on by | (default) | Script Property `HOSTED_GEMINI_KEY` in the Marketplace deployment |

The code is the same. Hosted mode switches on only when the deployment's Script Properties hold
`HOSTED_GEMINI_KEY`. The template has no such property, so copies keep working exactly as before.

## Rules

- **Agree first.** The first-run card explains what is sent to Gemini and what is kept. Nothing is sent
  until the user taps **Turn on Agreed** (stored per user as `mi.aiConsent`). The control panel can turn it
  off again; Reset clears it. Users with their own key skip this card.
- **Own key first.** A user who saves their own key in the control panel always uses it (unlimited, no
  free check counted). Removing it goes back to the free checks.
- **Per user:** `HOSTED_DAILY_PER_USER` free checks per UTC day (default 10).
- **Everyone:** `HOSTED_DAILY_GLOBAL_CAP` free checks per UTC day (default 2,000, max 10,000), a safety cap on cost.
- When a limit is hit the thread card says so in plain words, shows when the checks come back in the
  user's own time zone, offers **Add my own key**, and still shows the manual invite form.
- A failed AI call (Gemini busy, network) gives the check back.
- Reopening a thread uses the cached result (6 hours) and doesn't count; **Re-check** counts.

## Privacy of the counters

- The counter id is the first 16 hex characters of SHA-256(`agreed-quota|` + salt + email). The email is
  never stored. Salt: Script Property `HOSTED_SALT` if set, else the script ID.
- Counters live in Script Properties as `q.YYYYMMDD.sNN` (32 JSON shards) and `q.YYYYMMDD.all`.
  The first check of a new UTC day deletes the previous day's counters.
- Updates run under `LockService.getScriptLock()`, so two users at the same moment can't overshoot a limit.
  If the lock can't be had within 8 seconds the user sees "Lots of people are using Agreed right now".
- In hosted mode, execution logs keep only state fields (status, counts, error kind). Subjects, evidence,
  addresses and times are written as `[redacted]`, because every user's logs land in the publisher's
  Cloud project.

## Script Properties (Project Settings > Script properties)

| Property | Default | Notes |
| --- | --- | --- |
| `HOSTED_GEMINI_KEY` | (none) | Paid Gemini API key. Turns hosted mode on. Never commit it. |
| `HOSTED_DAILY_PER_USER` | `10` | `0` turns free checks off. |
| `HOSTED_DAILY_GLOBAL_CAP` | `2000` | Clamped to 0-10,000. |
| `HOSTED_MODEL` | `gemini-3.5-flash-lite` | Model for free checks. Users' own keys use their own Model setting. |
| `HOSTED_SALT` | script ID | Optional random string for the counter hash. Set once; changing it resets today's counts. |

Keep the Marketplace Apps Script project private (no viewers or editors besides the publisher), separate
from the shared template, and restrict the Gemini key in Google Cloud to the Generative Language API.

## Cost

At gemini-3.5-flash-lite list prices ($0.30 per million input tokens, $2.50 per million output tokens) a check
costs about $0.002, so the default global cap bounds free checks at about $4 a day (about $120 a month).
