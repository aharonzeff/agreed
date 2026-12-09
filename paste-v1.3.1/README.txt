Agreed v1.3.1 — files to paste into the shared Apps Script template
(script ID 1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V).

1.3.0 added hosted mode and 1.3.1 adds private publisher usage stats, both for
the Marketplace edition. In the template both stay OFF (no HOSTED_GEMINI_KEY,
no OWNER_EMAIL Script Property), so copies behave as in 1.2.0.
Updating the template is optional; do it so new copies show v1.3.1.

If the template is still on 1.2.0, add TWO new files (+ > Script, name them exactly):

  Hosted.gs         <- paste from Hosted.gs.txt  (free daily checks, quotas)
  Stats.gs          <- paste from Stats.gs.txt   (publisher usage stats)

If the template is on 1.3.0 (already has Hosted.gs), add only Stats.gs.

Replace these files (changed in 1.3.0 or 1.3.1):

  Cards.gs          <- paste from Cards.gs.txt   (homepage + limit cards)
  Code.gs           <- paste from Code.gs.txt    (first card, consent, log redaction)
  Config.gs         <- paste from Config.gs.txt  (VERSION 1.3.1, HOSTED_* defaults)
  Core.gs           <- paste from Core.gs.txt    (quota + stats helpers)
  Gas.gs            <- paste from Gas.gs.txt     (own key first, then hosted)
  Panel.gs          <- paste from Panel.gs.txt   (welcome card, control panel, stats card)

Unchanged (no need to paste): Actions.gs, appsscript.json.

How: in the Apps Script editor, open each file, select all, paste the matching
.txt contents, then save. Do NOT add a Gemini key or any HOSTED_* / OWNER_EMAIL
Script Property to the template: the template must stay in bring-your-own-key mode.
These copies are UTF-8 and match src/ exactly (minus the .txt suffix).
