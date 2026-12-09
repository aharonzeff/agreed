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
  The first check of a new UTC day folds the previous day's counters into a daily totals summary
  (`d.YYYYMMDD`, see below) and then deletes the previous day's per-user counters.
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
| `OWNER_EMAIL` | (none) | The publisher's Google account. Only this account sees the **Usage stats (publisher)** button. |

Keep the Marketplace Apps Script project private (no viewers or editors besides the publisher), separate
from the shared template, and restrict the Gemini key in Google Cloud to the Generative Language API.

## Cost

At gemini-3.5-flash-lite list prices ($0.30 per million input tokens, $2.50 per million output tokens) a check
costs about $0.002, so the default global cap bounds free checks at about $4 a day (about $120 a month).

## Private usage stats (publisher only)

Open Gmail as the account in `OWNER_EMAIL` → open the Agreed side panel → ⋮ menu → **Control panel** →
**Publisher** → **Usage stats (publisher)**. **Refresh** redraws it. Nobody else sees the section, and the
`openUsageStats` / `refreshUsageStats` handlers check the owner again before showing anything. Without
`OWNER_EMAIL`, or without hosted mode (template copies), there is no stats view.

| On the card | Meaning (UTC day) |
| --- | --- |
| Active users | Unique hashed users who ran an AI check (free or own key) or saved their own key that day |
| AI checks | Successful AI checks: free checks on the hosted key + checks on users' own keys |
| Users who hit the 10/day free limit | Users whose free checks reached `HOSTED_DAILY_PER_USER` |
| Users on their own key | Users who ran a check with their own Gemini key, or saved one, that day |
| Global cap today | Free checks used today of `HOSTED_DAILY_GLOBAL_CAP`, percent, left, and how many users were turned away by the cap |
| Last 30 days | One line per day with the same numbers (days with no use are hidden) |

Storage (Script Properties):

| Key | Content | Kept |
| --- | --- | --- |
| `s.YYYYMMDD.oNN` | `{hashedId: own-key checks}` in 32 shards | Today only |
| `s.YYYYMMDD.kNN` | `{hashedId: 1}` own key saved | Today only |
| `s.YYYYMMDD.gNN` | `{hashedId: 1}` turned away by the global cap | Today only |
| `d.YYYYMMDD` | Daily totals `{a, f, o, hl, k, g}` (no ids) | 30 days |

At the first check, or the first stats view, of a new UTC day, earlier days' `q.*` and `s.*` counters are
folded into `d.YYYYMMDD` and deleted; summaries older than 30 days are pruned. Per-user (hashed-id) data
therefore never outlives its UTC day. Size: today's shards grow with users (a hashed id plus count is about
25 bytes; 32 shards hold tens of thousands of users within the 9 KB per-property limit), and 30 summaries
are a few KB, well inside the 500 KB store.

Stats writes use the script lock and are best effort: if the lock is busy, the user's check still runs and
that one stats event is skipped.

**Installs** are not counted here: Apps Script add-ons get no install event. Google shows install counts
(domain, seat and individual installs) and listing visits on the **Analytics** tab of the Google Workspace
Marketplace SDK in the Cloud console, and install events in Google Analytics if you opt in
([Get analytics about app usage](https://developers.google.com/workspace/marketplace/use-analytics)).
