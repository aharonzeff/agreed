"""Regenerates site/privacy.html from PRIVACY.md (run: python3 scripts/build-privacy.py)."""
import markdown, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
body = markdown.markdown((root / 'PRIVACY.md').read_text(), extensions=['tables'])
body = body.replace('<h1>Privacy</h1>', '<h1>Privacy policy</h1>')
html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Privacy policy · Meeting Invite for Gmail</title>
<meta name="description" content="How Meeting Invite handles your email: it goes only from your Google account to Google's Gemini API with your own key. Nothing goes to the author.">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/style.css">
</head>
<body>
<header class="nav"><div class="wrap">
  <a class="brand" href="index.html"><img src="assets/logo.svg" alt="">Meeting Invite</a>
  <nav aria-label="Main"><a href="index.html#how">How it works</a><a href="index.html#faq">FAQ</a><a class="btn primary small" href="index.html#install">Install</a></nav>
</div></header>
<main class="legal" id="main">
{body}
<p><a href="index.html">← Back to Meeting Invite</a></p>
</main>
<footer><div class="wrap"><div>© 2026 Meeting Invite contributors · MIT License</div><div><a href="index.html">Home</a> · <a href="https://github.com/OWNER/meeting-invite-for-gmail">GitHub</a></div></div></footer>
</body>
</html>
"""
(root / 'site' / 'privacy.html').write_text(html)
print('wrote site/privacy.html')
