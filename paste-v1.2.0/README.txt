Agreed v1.2.0 — files to paste into the shared Apps Script template
(script ID 1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V).

Replace these 8 files in the template (every src file changed in 1.2.0):

  appsscript.json   <- paste from appsscript.json.txt  (name, logoUrl, Help link)
  Actions.gs        <- paste from Actions.gs.txt
  Cards.gs          <- paste from Cards.gs.txt
  Code.gs           <- paste from Code.gs.txt
  Config.gs         <- paste from Config.gs.txt        (APP_NAME, VERSION, URLs)
  Core.gs           <- paste from Core.gs.txt
  Gas.gs            <- paste from Gas.gs.txt
  Panel.gs          <- paste from Panel.gs.txt

How: in the Apps Script editor, open each file, select all, paste the matching
.txt contents, then save. Do not add a Gemini key or change Script Properties.
These copies are UTF-8 and match src/ exactly (minus the .txt suffix).
