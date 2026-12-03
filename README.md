# Agreed for Gmail

**You agreed on a time over email. Now turn it into a calendar invite in one tap.**

Agreed is a free, open-source Gmail add-on. Open a thread where you and someone
settled on a time ("Tuesday 2pm ET works!") and the add-on reads the thread, works out the
date, time and time zone, and shows a ready-to-send Google Calendar invite with everyone on
the thread as guests. Check it, tap **Send invite**, done. It also works in the Gmail apps
for Android and iPhone.

<p align="center"><img src="docs/media/demo-desktop.gif" alt="Demo: an email says Monday 9:00 AM works for me; Agreed prefills the invite and sends it" width="760"></p>
<p align="center"><img src="docs/media/demo-phone.gif" alt="The same flow in the Gmail phone app" width="240"></p>

<sub>Higher quality: [desktop MP4](https://aharonzeff.github.io/agreed/assets/demo-desktop.mp4) · [phone MP4](https://aharonzeff.github.io/agreed/assets/demo-phone.mp4). All people and addresses in the demo are fictional.</sub>

## What it does

- **Finds the agreed time** in the open thread, including "Monday 7/12 9:30" style dates
  (US or day/month order, it checks the weekday), "tomorrow at 3", ranges and time zones like "ET".
- **Prefills an editable invite**: title, date, time, time zone, length, guests, description.
- **Google Meet or In person.** Google Meet is the default and every invite gets its own new Meet
  link. Choose In person and add a location instead.
- **Several times offered?** Tap the one you want.
- **No double-booking by accident**: warns when the meeting is already on your calendar, when
  the time moved, or when the time zone looks off.
- **Control panel**: your account, Gemini key (masked) with Change / Test / Remove, key status,
  model, version and what's new, usage this month, defaults (meeting length, time zone that
  follows your calendar, reminder, your organization's name), help links and Reset.
- **Private by design**: no server, no account. Emails go from your Google account straight
  to Google's Gemini API with **your own key, free or paid**. Nothing goes to the add-on's author either way.
  On a free key, Google may use the email text to improve its products and people may review it;
  on a paid key (billing on) it doesn't. See [Free or paid key](#free-or-paid-key) and [PRIVACY.md](PRIVACY.md).
- Nothing is created until you tap **Send invite**. The add-on never sends email itself;
  Google Calendar sends the invitations.

## What you need

- A Google account (personal Gmail or Google Workspace).
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey): free (no credit card) or paid (billing on).
- 5 minutes on a computer for the first install (after that it also works on your phone).

## Install (5 minutes, no coding)

**[Watch the 1-minute install](https://aharonzeff.github.io/agreed/#install-video)** on the website.

The full click-by-click guide, with screenshots placeholders and troubleshooting, is in
**[docs/INSTALL.md](docs/INSTALL.md)**. In short:

1. Open the **template project** (signed in to the Google account you use for Gmail).
   **[Open the Agreed template](https://script.google.com/home/projects/1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V)** (view-only; owned by aharonzeff@gmail.com).
2. Click **Make a copy** (top right).
3. In your copy: **Deploy > Test deployments > Install > Done**.
4. Refresh Gmail, open any email, and click the **Agreed** icon in the right-hand side panel.
   Approve access. Google shows "Google hasn't verified this app" because the copy is your own
   private project: click **Advanced > Go to … (unsafe)** and **Allow**.
5. Follow the setup card: get a key in Google AI Studio, paste it, pick **Key type** (Free key or
   Paid key), and tap **Save & test key**.

Prefer not to copy someone else's project, or the link doesn't open for you? Use the
**paste-the-files** fallback in [docs/INSTALL.md](docs/INSTALL.md#option-b-paste-the-files-no-link-needed).

### Option: install with clasp (developers)

```bash
npm install -g @google/clasp
clasp login                       # once; also turn on https://script.google.com/home/usersettings > Google Apps Script API
git clone https://github.com/aharonzeff/agreed.git
cd agreed
clasp create --type standalone --title "Agreed" --rootDir src
clasp push                        # uploads src/*.gs and src/appsscript.json
clasp open                        # then Deploy > Test deployments > Install
```

`clasp create` writes `.clasp.json` with your script id. It is git-ignored; never commit it.
To connect an existing project instead, copy `.clasp.json.example` to `.clasp.json` and paste your script id.

## Permissions (OAuth scopes) and why

| Scope | Why it's needed |
| --- | --- |
| `gmail.addons.execute` | Required for any Gmail add-on to run inside Gmail. |
| `gmail.addons.current.message.readonly` | Read **only the thread you have open** while the add-on is open, to find the agreed time. It can't read your other mail, send mail, or change anything. |
| `calendar.events` | Create the invite you confirm, and look for events near that time so it can warn about duplicates. Also tells the add-on your calendar's time zone. |
| `script.external_request` | Call Google's Gemini API (`generativelanguage.googleapis.com`, the only allowed host) with your key. |
| `userinfo.email` | Know which address is yours, so you are not added as your own guest and the control panel can show the signed-in account. |

Not requested: full Gmail access, sending mail, Drive, Contacts, or broad `cloud-platform` access.


## Free or paid key

Each user picks a key type on the setup card and in the control panel. **Nothing goes to the add-on's
author either way.** The choice is informational (the key works the same); it shows what Google may do
with the email text sent to Gemini, per [Google's Gemini API terms](https://ai.google.dev/gemini-api/terms) and
[pricing page](https://ai.google.dev/gemini-api/docs/pricing):

| Key type | What it means |
| --- | --- |
| **Free key** | Google may use the email text sent to Gemini to improve its products, and people may review it. Not recommended for work or sensitive email. |
| **Paid key (billing on)** | Google doesn't use your data to improve its products. Recommended for work email. |

A key is paid when its Google Cloud project has active billing ([how to turn it on](https://ai.google.dev/gemini-api/docs/billing), or step 5 of
[docs/INSTALL.md](docs/INSTALL.md)). In the EEA, Switzerland and the UK,
Google's terms allow only paid use, so use a paid key there. Unset = treated as free, with the warning shown.

## Cost

The add-on is free. Gemini is free on Google's free tier (with per-minute and per-day limits). If
you turn on billing for your key, a typical check costs a fraction of a cent (about a dollar or two
a month for heavy use). See the FAQ on the website.

## Development

```bash
npm test        # node tests/core.test.js && node tests/smoke.test.js
```

- `src/Core.gs`: pure logic (date reconciliation, validation, titles, error mapping). Unit-tested in Node.
- `src/Gas.gs`: thin adapters for Gmail, Calendar, UrlFetch, Cache, Properties.
- `src/Cards.gs`, `src/Panel.gs`: the card UI (invite form, setup card, control panel).
- `src/Actions.gs`, `src/Code.gs`: button handlers and triggers.
- `src/Config.gs`: `VERSION`, defaults, per-user settings.
- `tests/smoke.test.js` loads every `.gs` file with stubbed Apps Script services and runs the
  main flows with a frozen clock.

Releasing: bump `VERSION` in `src/Config.gs`, `version` in `package.json` and add a
`CHANGELOG.md` entry (the tests fail if they disagree).

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [PRIVACY.md](PRIVACY.md)
and [MARKETPLACE.md](MARKETPLACE.md) (what a one-click public listing would need).

## Credits

The [install walkthrough](https://aharonzeff.github.io/agreed/#install-video) on the website has narration (Microsoft Edge neural TTS, voice en-US-AvaNeural) and an original CC0 instrumental bed. Details: [site/assets/CREDITS.md](site/assets/CREDITS.md).

## License

[MIT](LICENSE)

Not affiliated with or endorsed by Google. Gmail, Google Calendar, Google Meet and Gemini are
trademarks of Google LLC.
