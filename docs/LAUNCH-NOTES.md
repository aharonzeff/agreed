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
| `OWNER` (GitHub account or org) | `src/Config.gs` (`REPO_URL`, `SITE_URL`), `src/appsscript.json` (Help link, `openLinkUrlPrefixes`), README, site, SECURITY, CONTRIBUTING, issue template |
| `TEMPLATE_LINK` (view-only link to the template Apps Script project) | README, `docs/INSTALL.md` |
| Screenshot placeholders | `docs/screenshot-placeholder.png`, site control panel section |
| Logo | `src/appsscript.json` `logoUrl` currently points at Google's Calendar icon (fine for private copies, **not allowed** for a Marketplace listing). Upload `site/assets/logo.svg` as PNG and use that URL. |
| Copyright holder | `LICENSE` says "Meeting Invite contributors" |

## Making the template link (Option A install)

1. Create a fresh Apps Script project from this repo (clasp push from a clean account, or paste the files).
2. Don't put any key in it (the code never reads one from Script Properties anyway).
3. Share > General access > **Anyone with the link: Viewer**. Copy the link into README and docs/INSTALL.md.
4. Updating: push new code to the same template; users re-copy to get updates.

The template owner's email shows as the project owner to people who open it. Use a project-specific Google
account if that matters.

## Open decisions

1. GitHub account or org for the repo (and so the Pages URL).
2. Final name (above).
3. Domain + hosting: GitHub Pages works for the site now (`.github/workflows/pages.yml` deploys `site/`).
   A Marketplace listing later needs a **custom domain you verify in Google Search Console** (brand verification).
4. Whether to pursue the Marketplace listing (see MARKETPLACE.md, including the two review risks:
   asking users for an API key, and the Gemini API terms for EEA/UK/Swiss users and "not for consumer use").
5. Who owns the template project and the support inbox (GitHub issues is the default support channel).
