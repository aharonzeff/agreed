# Launch notes (for the maintainer, not for users)

## Name

"Meeting Invite" is a placeholder: it's generic (the Marketplace review rejects vague or generic names)
and close to Google's own wording. Google trademarks (Gmail, Google, Meet, Calendar) can't be in the name
or icon of a Marketplace listing. Options:

1. **Agreed** (tagline: "From 'works for me' to a calendar invite in one tap"). Short, says the moment it's for.
2. **Locked In** (tagline: "Lock in the time you agreed over email"). Friendly, memorable.
3. **Thread2Invite** (tagline: "Turn an email thread into a calendar invite"). Literal, easy to search.

Check name availability on the Marketplace, GitHub and the domain before choosing.
To rename: `APP_NAME` in `src/Config.gs`, `addOns.common.name` in `src/appsscript.json`, the site, README.

## Placeholders to replace once decided

| Placeholder | Where |
| --- | --- |
| ~~`TEMPLATE_LINK`~~ **Done (Dec 3, 2026):** https://script.google.com/d/1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V/edit | `README.md`, `docs/INSTALL.md`, `site/index.html` |
| Screenshot placeholders | `docs/screenshot-placeholder.png`, site control panel section |
| Logo | `src/appsscript.json` `logoUrl` currently points at Google's Calendar icon (fine for private copies, **not allowed** for a Marketplace listing). Upload `site/assets/logo.svg` as PNG and use that URL. |
| ~~Copyright holder~~ **Done:** `LICENSE` says Aharon Zeff, 2026 | `LICENSE` |

## Making the template link (Option A install)

1. Create a fresh Apps Script project from this repo (clasp push from a clean account, or paste the files).
2. Don't put any key in it (the code never reads one from Script Properties anyway).
3. Share > General access > **Anyone with the link: Viewer**. Copy the link into README and docs/INSTALL.md.
4. Updating: push new code to the same template; users re-copy to get updates. Keep it identical to `src/` and never add a key.

The template owner's email shows as the project owner to people who open it. Use a project-specific Google
account if that matters.

## Decisions (Dec 3, 2026)

- Name: Meeting Invite.
- Repo: https://github.com/aharonzeff/meeting-invite (public). Site: https://aharonzeff.github.io/meeting-invite/ (GitHub Pages).
- License holder: Aharon Zeff. Template owner: aharonzeff@gmail.com.
- Template (Anyone with the link: Viewer, the 8 files from `src/`, no keys): https://script.google.com/d/1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V/edit
- Not going to the Marketplace yet.
