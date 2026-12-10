# Privacy

_Last updated: [publish date]. Draft for the Google Workspace Marketplace edition._

Agreed is a Gmail add-on that finds the meeting time agreed in an email thread and prefills a Google
Calendar invite. It is made by Aharon Zeff ("I", "me"). This policy covers both ways to use Agreed:

- **Agreed from the Google Workspace Marketplace** (the one-click install). It includes free daily AI
  checks that I pay for, and you can add your own Gemini API key instead.
- **Your own copy** of the open-source template (the original install). It always uses your own key.

The short version: Agreed reads only the thread you have open, sends it to Google's Gemini API to find the
meeting time, and shows you a prefilled invite. **It doesn't store your emails, doesn't sell or share them,
doesn't use them for ads, and nobody reads them.** Nothing goes on your calendar until you tap **Send invite**.

## What Agreed reads

Through the Gmail add-on permission, Agreed reads **only the thread open in Gmail while its side panel is
open**. Through the Calendar permission, it reads events on your calendar around a proposed time (to warn you
about duplicates) and creates the one event you confirm. It also reads your own email address (so you aren't
invited to your own meeting).

## What is sent to Google's Gemini API, and why

To find the meeting time, Agreed sends this to Google's Gemini API (`generativelanguage.googleapis.com`):

- the thread's subject and its latest messages (up to 6): senders, recipients, dates and the text, with
  quoted history trimmed and each message cut to 1,500 characters,
- the closing lines (up to 300 characters) of each sender's first message, which is usually a signature and
  helps with their time zone,
- your email address, your organization name if you entered one, today's date and your time zone.

Nothing else is sent, and nothing is sent to me or anyone other than Google.

**Marketplace edition, free checks.** Before Agreed reads any thread, it shows you what it sends and asks you
to tap **Turn on Agreed**. You can turn this off any time in the control panel. Free checks run on my **paid**
Gemini API account. Under [Google's Gemini API terms](https://ai.google.dev/gemini-api/terms), for paid use
Google doesn't use prompts or responses to improve its products, processes them as my data processor under its
Data Processing Addendum, and logs them for a limited period only to detect abuse and for legal requirements.

**Your own key** (either edition). The request goes from your Google account to Gemini with your key, and
your key's terms apply: with a **paid** key, the same as above; with a **free** key, Google may use the text
to improve its products and people may review it, so a free key isn't recommended for work or sensitive email.
Users in the European Economic Area, Switzerland or the UK should use a paid key.

## What is stored, and for how long

| What | Where | How long |
| --- | --- | --- |
| Your settings (meeting length, time zone, reminder, organization name, other addresses, model), your Gemini key if you add one, whether you turned Agreed on, a monthly count of checks, dismissed threads | Your own Google account (Apps Script user properties); I can't see them | Until you delete them (**Control panel > Reset all settings**) |
| The result of reading a thread (the times found, not the email) | Your own Apps Script cache | Up to 6 hours |
| A count of your free checks today, filed under a one-way code (a SHA-256 hash of your address with a secret salt), never your address | The add-on's script properties | Deleted on the first check of the next day (UTC), after being added to that day's totals |
| Technical logs (status, counts, error types). Email content, subjects, addresses and times are replaced with "[redacted]" | My Google Cloud project (Cloud Logging) | Up to 30 days (Cloud Logging default) |

Agreed keeps no copy of your emails or calendar. Your Gemini key, if you add one, is shown only masked
(last 4 characters).

## Calendar

Agreed creates an event only when you tap **Send invite**. Google Calendar then emails the invitation to the
guests, as it does for any event you create. Calendar information used for the duplicate warning stays in
your account.

## Sharing

I don't sell, rent or share your data. The only transfer is the Gemini request described above, which is
needed for the feature you see. I don't use your data for advertising, credit decisions, or to train AI models.

## Google user data and Limited Use

Agreed's use and transfer of information received from Google APIs adheres to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy)
and the [Google Workspace user data and developer policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy),
including the Limited Use requirements. Data is used only to provide Agreed's visible features: finding the
meeting time and creating the invite you confirm. No human reads it, except with your explicit permission to
look at a specific problem you report, for security (for example, investigating abuse), or where the law
requires it.

## Your choices and deleting your data

- **Turn off AI reading:** Control panel > Turn off AI reading. Nothing more is sent until you turn it on again.
- **Delete your settings and key:** Control panel > Reset all settings.
- **Uninstall:** on Agreed's Google Workspace Marketplace page, or in Gmail from the add-on menu > Manage add-ons. To remove the
  permission too, visit [your Google Account's third-party connections](https://myaccount.google.com/connections).
- The daily free-check count is deleted automatically the next day. Before that, it is added to a daily totals summary (number of users, checks, users at the limit, users on their own key), with no codes or addresses; the publisher sees these totals in a private stats view, and they are deleted after 30 days. Logs expire within 30 days.
- To ask about or delete anything else, email me at [aharonzeff@gmail.com](mailto:aharonzeff@gmail.com?subject=Agreed%20privacy).

## Age

Agreed is for people 18 and older, as Google's Gemini API terms require.

## Changes

If this policy changes, I'll update the date at the top and describe important changes in the
[changelog](https://github.com/aharonzeff/agreed/blob/main/CHANGELOG.md).

## Contact

Aharon Zeff · [aharonzeff@gmail.com](mailto:aharonzeff@gmail.com?subject=Agreed%20privacy) ·
[Report a problem](https://github.com/aharonzeff/agreed/issues) (please don't paste email content or keys).
