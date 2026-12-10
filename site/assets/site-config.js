/*
 * THE ONE PLACE TO EDIT BEFORE LAUNCH.
 *
 *  LAUNCHED: false  -> "Coming soon" state (use until Google has approved the Marketplace listing).
 *                      Install buttons say "Coming soon" and point to the "Host it yourself" page.
 *  LAUNCHED: true   -> every install button says "Install from Google Workspace Marketplace" and links
 *                      to MARKETPLACE_URL.
 *
 *  MARKETPLACE_URL is a PLACEHOLDER: the listing doesn't exist yet. After approval, copy the listing's
 *  address from workspace.google.com/marketplace and paste it here. If LAUNCHED is true while the URL is
 *  still the placeholder, the site stays in the "Coming soon" state (and tests/site.test.js fails).
 *
 * No keys or secrets belong in this file. It is public.
 */
window.AGREED_SITE = {
  LAUNCHED: false,
  MARKETPLACE_URL: 'https://workspace.google.com/marketplace/app/TODO-REPLACE-WITH-LISTING-URL'
};
