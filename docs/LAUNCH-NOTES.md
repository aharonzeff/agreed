# Launch notes (for the maintainer, not for users)

## Name

**Agreed** is the chosen name (Dec 3, 2026). Tagline: "From 'works for me' to a calendar invite in one tap."

Google trademarks (Gmail, Google, Meet, Calendar) can't be in the name or icon of a Marketplace listing.
Earlier options considered: Locked In, Thread2Invite, and the placeholder "Meeting Invite" (too generic).

To rename again: `APP_NAME` in `src/Config.gs`, `addOns.common.name` in `src/appsscript.json`, the site, README.

## Placeholders to replace once decided

| Placeholder | Where |
| --- | --- |
| ~~`TEMPLATE_LINK`~~ **Done (Dec 3, 2026):** https://script.google.com/home/projects/1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V | `README.md`, `docs/INSTALL.md`, `site/index.html` |
| ~~Screenshot placeholders~~ **Done (Dec 3, 2026):** control panel in Gmail is `site/assets/settings-panel.png` (and `.webp`). | `site/index.html` (`#control-panel`)
| ~~Logo~~ **Done (Dec 3, 2026):** `logoUrl` is `https://agreed.aharonzeff.com/assets/addon-logo.png` (from `site/assets/logo.svg`; moved from aharonzeff.github.io on Dec 9, 2026). For the Marketplace copy it must become the listing icon's `https://lh3.googleusercontent.com/` URL. | `src/appsscript.json` |
| ~~Copyright holder~~ **Done:** `LICENSE` says Aharon Zeff, 2026 | `LICENSE` |

## Making the template link (Option A install)

1. Create a fresh Apps Script project from this repo (clasp push from a clean account, or paste the files).
2. Don't put any key in it (the code never reads one from Script Properties anyway).
3. Share > General access > **Anyone with the link: Viewer**. Copy the link into README and docs/INSTALL.md.
4. Updating: push new code to the same template; users re-copy to get updates. Keep it identical to `src/` and never add a key.

The template owner's email shows as the project owner to people who open it. Use a project-specific Google
account if that matters.

## Decisions (Dec 3, 2026)

- Name: **Agreed** (chosen Dec 3, 2026; was briefly published as Meeting Invite).
- Repo: https://github.com/aharonzeff/agreed (public). Site: https://agreed.aharonzeff.com/ (GitHub Pages with a custom domain; the old https://aharonzeff.github.io/agreed/ redirects there).
- License holder: Aharon Zeff. Template owner: aharonzeff@gmail.com.
- Template (Anyone with the link: Viewer, the 8 files from `src/`, no keys): https://script.google.com/home/projects/1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V
- Not going to the Marketplace yet.
