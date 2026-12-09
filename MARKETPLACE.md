# Publishing to the Google Workspace Marketplace (true one-click install)

Today people install their own copy (see [docs/INSTALL.md](docs/INSTALL.md)). A public Marketplace listing
would give a real **Install** button in Gmail and on workspace.google.com/marketplace. This is what it takes.
Sources are Google's own docs, linked inline, read on December 2, 2026.

## Short answer

| Question | Answer |
| --- | --- |
| Are our Gmail scopes restricted? | **No.** `gmail.addons.current.message.readonly` is **sensitive**, not restricted ([Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)). `gmail.addons.execute` is the add-on runtime scope. |
| Is a CASA security assessment needed? | **No**, as long as we stay off restricted scopes. The annual security assessment is required "for restricted scopes only" ([Verification requirements](https://support.google.com/cloud/answer/13464321), section 5). |
| Is OAuth verification needed? | **Yes**: brand verification plus **sensitive scope verification**, because of `gmail.addons.current.message.readonly` and `calendar.events` (reading calendar events is Google's own example of a sensitive scope, see [Sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)). |
| How long? | Google's estimates: brand verification 2-3 business days, sensitive scope verification about 10 business days ([OAuth verification FAQ](https://support.google.com/cloud/answer/13463817)); then Marketplace app review "typically takes several days" ([App review](https://developers.google.com/workspace/marketplace/about-app-review)). Realistically plan **3-5 weeks** including back-and-forth. Estimates are not guaranteed. |
| Cost | No Google fee is documented for sensitive-scope verification or Marketplace listing. Costs are a domain (for the verified homepage) and time. |

## Step by step

1. **Standard Google Cloud project.** The Apps Script project must be moved off its default Cloud project:
   "If you intend to publish a script project to the Marketplace as an add-on, it must have its own standard project"
   ([Google Cloud projects for Apps Script](https://developers.google.com/apps-script/guides/cloud-platform-projects)).
   Create one (e.g. `agreed-prod`), set it in Apps Script > Project Settings, and enable the Google Calendar API
   and the Marketplace SDK there. Use separate projects for testing and production.
2. **OAuth consent screen (Google Auth Platform).** User type **External**, publishing status **In production**
   (an Internal or Testing consent screen is a listed reason for rejection, see [App review](https://developers.google.com/workspace/marketplace/about-app-review)).
   Add exactly the scopes in `src/appsscript.json`: the manifest, consent screen and Marketplace SDK scopes must match.
3. **Brand verification** ([Verification requirements](https://support.google.com/cloud/answer/13464321)):
   - Homepage on a **domain you own and verify in Google Search Console**. It must describe the app and link the privacy policy.
     A `*.github.io` address can't be verified as yours, so this needs a custom domain: **agreed.aharonzeff.com** (chosen Dec 9, 2026; CNAME `agreed` → `aharonzeff.github.io` in Cloudflare, DNS only).
   - Privacy policy on the same domain, linked from the homepage and the consent screen (ours: `site/privacy.html`).
   - App name and logo that don't use Google trademarks, and up-to-date project contacts.
4. **Sensitive scope verification:**
   - A justification per scope, including why a narrower scope won't work (see the scope table below).
   - A **demo video** (YouTube, unlisted is fine) showing the full OAuth grant with the consent screen in English, and each
     scope being used: reading the open thread, creating the invite, the Gemini call.
   - Limited Use compliance (no ads, no selling, no human reading). Our PRIVACY.md already states this.
5. **Marketplace SDK > App configuration:** visibility **Public** (this can't be changed later, see
   [How to publish](https://developers.google.com/workspace/marketplace/how-to-publish)), Google Workspace add-on,
   the Apps Script deployment ID of a **versioned** deployment, installation settings (individual + admin install).
6. **Store listing** ([Create a listing](https://developers.google.com/workspace/marketplace/create-listing)):
   - Name (50 characters max, unique, no version, matches the consent screen and manifest; not vague or too generic).
   - Short description (200 characters max) and a different detailed description (under 16,000 characters).
   - Icons **32x32 and 128x128** PNG (square, transparent background, in color, no Google trademarks).
   - Card banner **220x140**.
   - At least one screenshot (1280x800 recommended), showing the Gmail integration.
   - Terms of service URL, privacy policy URL, support URL (GitHub issues is fine), and optional setup URL (our install page).
   - The manifest `logoUrl` must be identical to the listing icon and start with `https://lh3.googleusercontent.com/`
     ([review criteria](https://developers.google.com/workspace/marketplace/about-app-review)). **Today's manifest uses a
     Google Calendar icon from gstatic as a placeholder. Replace it before submitting.**
7. **Submit for review.** Fix whatever the review document lists and resubmit.

## Scope justification draft

| Scope | Classification | Justification | Why narrower won't work |
| --- | --- | --- | --- |
| `gmail.addons.execute` | Add-on runtime | Required to run as a Gmail add-on. | No alternative. |
| `gmail.addons.current.message.readonly` | Sensitive | Read the thread the user has open, to find the agreed meeting time and the participants. | `gmail.addons.current.message.metadata` has no message bodies (the time is in the body). `gmail.addons.current.message.action` (non-sensitive) only works after the user taps a button, which would drop the automatic card on open; it's a possible future trade-off (one extra tap), but it would not remove sensitive verification because `calendar.events` stays sensitive. |
| `calendar.events` | Sensitive | Create the invite the user confirms (with a Meet link) and read nearby events to warn about duplicates. | `calendar.events.owned` could be evaluated; `calendar.events.readonly` can't create events; `calendar.app.created` only covers secondary calendars the app creates, not the user's primary calendar. |
| `script.external_request` | Apps Script | Call `https://generativelanguage.googleapis.com/` (the only allowlisted host) with the user's own key. | Needed for any outbound HTTPS call. Check its classification in the Cloud console when adding it to Data Access. |
| `userinfo.email` | Non-sensitive (basic sign-in info) | Know the user's own address so they aren't invited to their own meeting, and show the signed-in account in the control panel. | None narrower. |

## Things that could trip the review (decide before submitting)

1. **"Users don't have to input credentials after signing in to their Google Account."** This is in the
   Marketplace UX criteria ([App review](https://developers.google.com/workspace/marketplace/about-app-review)).
   Asking users to paste a Gemini API key could be read as a second credential. Options: argue it's an optional
   third-party service key (similar to other bring-your-own-key add-ons), or offer a no-key mode (the manual invite form).
   A hosted AI backend would remove this question but brings back the cost and data-handling problem we avoided.
2. **Gemini API terms.** Google's [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms) say the API is
   "for developers building with Google AI models for professional or business purposes, not for consumer use", users must
   be 18+, and "You may use only Paid Services when making API Clients available to users in the European Economic Area,
   Switzerland, or the United Kingdom." With bring-your-own-key, each user is the API customer, but a public listing aimed at
   everyone should get a quick legal read on these clauses (or require billing-enabled keys for EEA/CH/UK users).
3. **Name and logo:** no "Gmail", "Google", "Meet" or "Calendar" in the name or icon
   ([Marketplace branding guidelines](https://developers.google.com/workspace/marketplace/terms/branding)).
   "Agreed" is short and names the moment; still confirm it is not already taken and is not judged too generic.
4. **Unverified period:** until verification completes, external users see the unverified-app screen and the project is
   capped at 100 users in total ([When is verification not needed](https://support.google.com/cloud/answer/13464323)).

## Shortcuts that exist today

- **Workspace admins** can install an *unverified* Marketplace app for their whole domain; Google discloses the unverified
  status but grants access to installed users ([When is verification not needed](https://support.google.com/cloud/answer/13464323)).
  Useful for one company (e.g. a pilot) before public approval.
- **Private listing:** a Workspace organization can publish privately to its own users immediately, without public review
  ([How to publish](https://developers.google.com/workspace/marketplace/how-to-publish)). Only for that organization.
- **Fewer than 100 users:** an unverified app may be used by up to 100 users who click through the warning (same source).
