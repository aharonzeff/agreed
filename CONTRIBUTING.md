# Contributing

Thanks for helping! Bug reports, fixes, translations and docs are all welcome.

## Ground rules

- Be kind. Assume good intent.
- Never paste real email content, addresses or API keys into issues, PRs or tests. Use
  `example.com`, `acmecorp.com`, `globex.com` and obviously fake keys.
- Keep permissions narrow: a PR that adds an OAuth scope or a new outbound host needs a clear
  reason, README/PRIVACY updates, and maintainer approval.

## Setup

```bash
git clone https://github.com/OWNER/meeting-invite-for-gmail.git
cd meeting-invite-for-gmail
npm test
```

No dependencies: the tests are plain Node (18+). `tests/core.test.js` covers the pure logic in
`src/Core.gs`; `tests/smoke.test.js` loads every `.gs` file with stubbed Apps Script services and a
frozen clock (Tue 2026-12-01 12:00 UTC).

To try changes in Gmail, push to **your own** Apps Script project with clasp (see README), then
Deploy > Test deployments > Install.

## Code layout

| File | What lives there |
| --- | --- |
| `src/Config.gs` | `VERSION`, defaults, per-user `Settings` (UserProperties) |
| `src/Core.gs` | Pure logic, no Apps Script globals. Put anything testable here. |
| `src/Gas.gs` | Thin wrappers around Gmail, Calendar, UrlFetch, Cache, Properties |
| `src/Cards.gs` | Thread cards and the invite form |
| `src/Panel.gs` | First-run setup card and control panel, plus their handlers |
| `src/Actions.gs` | Invite form handlers |
| `src/Code.gs` | Triggers and the analysis pipeline |

## Pull requests

1. Add or update a test that fails without your change.
2. `npm test` passes.
3. UI text: short, friendly, no jargon; cards must fit a phone (one action per row where possible).
4. User-visible change? Add a line under an "Unreleased" heading in `CHANGELOG.md`.
5. Releases: maintainers bump `VERSION` (src/Config.gs), `package.json` and `CHANGELOG.md` together.

By contributing you agree your contribution is licensed under the MIT License.
