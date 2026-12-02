# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private
vulnerability reporting: **Security > Report a vulnerability** on this repository
(https://github.com/OWNER/meeting-invite-for-gmail/security/advisories/new).
We aim to reply within 7 days.

Please include the version (Control panel > Account > Version), steps to reproduce, and impact.
Never include real email content or a working API key.

## Supported versions

Only the latest release (the `VERSION` in `src/Config.gs` on `main`) gets fixes. Because each user
runs their own copy, update by re-copying the template or pulling and `clasp push`-ing the latest code.

## How the add-on protects you

- **No backend.** Code runs in your own Google Apps Script project. The only outside service it can
  call is `https://generativelanguage.googleapis.com/` (enforced by `urlFetchWhitelist` in the manifest).
- **Your key stays yours.** The Gemini key is stored in your Apps Script *user* properties, sent only in
  the `x-goog-api-key` header to Google (never in a URL), never logged, and shown only masked
  (last 4 characters). The code never reads a key from Script Properties, so a shared or copied project
  can't carry someone else's key.
- **Narrow permissions.** Only the open thread can be read (`gmail.addons.current.message.readonly`);
  no permission to send mail or read other mail. See the scope table in the README.
- **Prompt injection.** Email text is untrusted. The model is told to ignore instructions inside emails,
  its answer must match a strict JSON schema, guests are limited to addresses that really appear in
  the thread headers, and nothing is written until you review the form and tap **Send invite**.
- **Logs** (Apps Script > Executions, visible only to you) contain short diagnostics capped at 200
  characters per field and never the key.

## Hardening tips for users

- In Google AI Studio / Google Cloud, restrict your key to the **Generative Language API**.
- Rotate the key if you think it leaked: create a new one, paste it in Control panel > Change key,
  then delete the old one in AI Studio.
- Turn on billing for the key if your mail is confidential (see PRIVACY.md).

## Maintainers

- Never commit `.clasp.json`, `.clasprc.json` or any key. CI fails if a clasp file or a string that
  looks like a Google API key is committed.
- Changes to `oauthScopes`, `urlFetchWhitelist` or `openLinkUrlPrefixes` need a second reviewer and a
  matching update to the README scope table and PRIVACY.md.
