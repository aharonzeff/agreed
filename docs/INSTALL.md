# Install Agreed (no coding)

Time: about 5 minutes, on a computer (Chrome, Edge, Firefox or Safari). After that it also works in the
Gmail app on your phone. You need a Google account and a Gemini API key, free or paid (step 5 shows how and what the difference is).

**Option A** (copy the template) is the main way and takes a few clicks. **Option B** (paste the files)
is the fallback: it gives the same result without opening anyone else's project.

> Why not one click? A true one-click install needs a public Google Workspace Marketplace listing, which
> requires Google's app verification and review (see [MARKETPLACE.md](../MARKETPLACE.md)). Until then,
> each person installs their own private copy. A nice side effect: the code runs in your account only.

---

## Option A: copy the template (recommended)

Prefer to watch? The [1-minute install video](https://aharonzeff.github.io/agreed/#install-video) on the website walks through the same steps.

**1. Open the template project.**
Click the template link: **[Agreed template](https://script.google.com/d/1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V/edit)**
(view-only, owned by aharonzeff@gmail.com; it contains only the files in [`src/`](../src) and no keys).
If it doesn't open for you, use [Option B](#option-b-paste-the-files-no-link-needed).
Make sure you're signed in to the Google account you use for Gmail (check the avatar top right).
It opens the Apps Script editor in read-only mode.

**2. Make your own copy.**
In the left bar, click **ⓘ Overview**. At the top right of the Overview page, click **Make a copy**
(the icon with two pages). A new tab opens with **"Copy of Agreed"**. That copy is yours.
_(Optional: click the title and rename it "Agreed".)_

**3. Install it into your Gmail.**
In your copy, click the blue **Deploy** button (top right) > **Test deployments**.
In the dialog, click **Install**, then **Done** at the bottom.
_(Do this in your copy, not the template. "Test deployment" is Google's name for an add-on you run
from your own project; it is not a trial and does not expire.)_

**4. Open it in Gmail and approve access.**
Go to Gmail and refresh the page. Open any email. In the right-hand side panel, click the
**Agreed** icon (a calendar). If you don't see the side panel, click the small **‹** arrow at the
bottom right of Gmail to show it.
Click **Authorize access**, pick your account, and you'll see **"Google hasn't verified this app"**.
That's expected: the app is your own private copy that Google hasn't reviewed. Click **Advanced**,
then **Go to Copy of Agreed (unsafe)**, review the permissions, and click **Allow**.
The README explains each permission.

**5. Add your Gemini key (free or paid).**
First decide which kind of key you want. **Nothing goes to the add-on's author either way**; the
difference is what Google may do with the email text the add-on sends to Gemini
([Gemini API terms](https://ai.google.dev/gemini-api/terms), [pricing](https://ai.google.dev/gemini-api/docs/pricing)):

| Key type | What it means |
| --- | --- |
| **Free key** | Google may use the email text sent to Gemini to improve its products, and people may review it. Not recommended for work or sensitive email. |
| **Paid key (billing on)** | Google doesn't use your data to improve its products. Recommended for work email. |

In the EEA, Switzerland or the UK, Google's terms allow only paid use, so use a paid key there.

*Get a free key:*
1. On the setup card, tap **Open Google AI Studio ↗** (https://aistudio.google.com/apikey), sign in and click
   **Create API key**. Copy the key (it usually starts with `AIza`). No credit card needed.

*Get a paid key (billing on)* (Google's guide: [Gemini API billing](https://ai.google.dev/gemini-api/docs/billing)):
1. Create a key as above (or use one you have).
2. In AI Studio open the [Projects](https://aistudio.google.com/projects) or
   [API keys](https://aistudio.google.com/api-keys) page and click **Set up billing** in the
   *Billing Tier* column of that key's project.
3. Pick your country, add your contact details and payment method (or choose an existing billing
   account), then prepay credit (Google asks for a minimum of $5) or pick Postpay if offered.
4. Check the project now shows a paid tier on the Projects page (or the
   [Billing page](https://aistudio.google.com/billing)). The same key is now a paid key.

*Then, in the add-on:*
1. Paste the key into **Gemini API key**.
2. Under **Key type**, choose **Free key** or **Paid key (billing on)**. If you skip it, the add-on
   treats the key as free and shows the free-key warning. The key works the same either way; you can
   change the type later in **⚙ Control panel > Gemini API key > Save key type**.
3. Tap **Save & test key**. You'll see **Setup complete**. Done!

**6. Use it.**
Open a thread where a time was agreed or offered. The card shows a prefilled invite. Check it, then tap
**Send invite**. On your phone: open the thread in the Gmail app, scroll to the bottom, and tap the
Agreed icon.

---

## Option B: paste the files (fallback, no link needed)

1. Go to https://script.google.com and click **New project**. Rename it "Agreed".
2. Click **⚙ Project Settings** (left bar) and tick **Show "appsscript.json" manifest file in editor**.
3. Back in **Editor** (`< >` icon), open `appsscript.json` and replace everything with the contents of
   [`src/appsscript.json`](../src/appsscript.json).
4. For each file in [`src/`](../src) (`Config.gs`, `Core.gs`, `Gas.gs`, `Cards.gs`, `Panel.gs`,
   `Actions.gs`, `Code.gs`): click **+ > Script**, type the name without `.gs`, and paste the contents.
   Delete the empty `Code.gs` content first and paste ours into it.
5. Click **Save** (💾). Check **Services** in the left bar lists **Calendar**. If not, click **+**, choose
   **Google Calendar API**, and click **Add**.
6. Continue from **step 3** of Option A (Deploy > Test deployments > Install).

---

## Updating

Your copy doesn't update by itself. To update, either make a fresh copy of the template and install it
(then uninstall the old one: old copy > Deploy > Test deployments > **Uninstall**), or paste the new files
over the old ones (Option B). Your key and settings stay in your account either way; if a new copy asks
again, paste your key once more.

## Uninstalling

Open your copy > **Deploy > Test deployments > Uninstall > Done**. To also delete your saved key and
settings first, open the add-on's **Control panel > Reset all settings**. You can then delete the project
from https://script.google.com and delete the key in Google AI Studio.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| No icon in Gmail | Refresh Gmail. Show the side panel (‹ at bottom right). Check you installed from your copy, signed in to the same account. |
| "This app is blocked" or your admin message | Your Google Workspace admin restricts unreviewed apps or Apps Script. Ask them to allow it (Admin console > Security > Access and data control > API controls), or use a personal Gmail account. |
| "Gemini key problem" | Control panel > Change key, paste a fresh key from AI Studio. |
| "Gemini usage limit reached" | Free keys have per-minute and per-day limits. Wait and tap Re-check, or turn on billing for the key in AI Studio (step 5), then set Key type to Paid in the control panel. |
| "Gemini is busy" | Google's service is overloaded for a moment. Tap Re-check. Happens more on free keys. |
| Wrong time zone | Control panel > Defaults > Time zone. "Follow my Google Calendar" uses your calendar's zone. |
| Nothing found but there is a time | Tap Re-check. Or use **Create invite by hand**. |

Google's own reference for this install method: [Install an unpublished add-on](https://developers.google.com/workspace/add-ons/how-tos/testing-workspace-addons#install_an_unpublished_add-on)
and the [Make a copy steps in Google's Apps Script samples](https://developers.google.com/apps-script/samples/automations/vacation-calendar#create_the_apps_script_project).
