Agreed v1.3.0 — files to paste into the shared Apps Script template
(script ID 1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V).

1.3.0 adds hosted mode for the Marketplace edition. In the template it stays OFF
(there is no HOSTED_GEMINI_KEY Script Property), so copies behave as in 1.2.0.
Updating the template is optional; do it so new copies show v1.3.0.

Add ONE new file (+ > Script, name it exactly "Hosted"):

  Hosted.gs         <- paste from Hosted.gs.txt  (new: free daily checks, quotas)

Replace these files (changed in 1.3.0):

  Cards.gs          <- paste from Cards.gs.txt   (homepage + limit cards)
  Code.gs           <- paste from Code.gs.txt    (first card, consent, log redaction)
  Config.gs         <- paste from Config.gs.txt  (VERSION 1.3.0, HOSTED_* defaults)
  Core.gs           <- paste from Core.gs.txt    (quota helpers)
  Gas.gs            <- paste from Gas.gs.txt     (own key first, then hosted)
  Panel.gs          <- paste from Panel.gs.txt   (welcome/consent card, control panel)

Unchanged in 1.3.0 (no need to paste): Actions.gs, appsscript.json.

How: in the Apps Script editor, open each file, select all, paste the matching
.txt contents, then save. Do NOT add a Gemini key or any HOSTED_* Script
Property to the template: the template must stay in bring-your-own-key mode.
These copies are UTF-8 and match src/ exactly (minus the .txt suffix).
