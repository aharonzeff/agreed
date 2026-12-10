// Website checks: local links and anchors resolve, the launch switch is safe, no TODOs or secrets ship
// once LAUNCHED is true, every page has the install button wiring and the Contact Me button.
// Run: node tests/site.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const site = path.join(__dirname, '..', 'site');
const pages = fs.readdirSync(site).filter(f => f.endsWith('.html'));
const read = f => fs.readFileSync(path.join(site, f), 'utf8');
const cfgSrc = read('assets/site-config.js').replace(/^[\s\S]*?window\.AGREED_SITE\s*=\s*/, '').replace(/;\s*$/, '');
const cfg = Function('return (' + cfgSrc + ')')();
let ok = 0; const t = (n, f) => { f(); ok++; console.log('ok -', n); };

t('site has the expected pages', () => {
  ['index.html', 'self-host.html', 'privacy.html', 'terms.html'].forEach(p => assert.ok(pages.includes(p), 'missing ' + p));
  assert.strictEqual(read('CNAME').trim(), 'agreed.aharonzeff.com');
});
t('every local link, image, script and anchor resolves', () => {
  pages.forEach(p => {
    const html = read(p);
    const refs = [...html.matchAll(/\s(?:href|src|poster|srcset|data-mp4|data-webm)="([^"]+)"/g)].map(m => m[1]);
    refs.forEach(r => {
      if (/^(https?:|mailto:|tel:|data:|#?$)/.test(r)) return;
      const [file, hash] = r.split('#');
      const target = file || p;
      assert.ok(fs.existsSync(path.join(site, target)), p + ' -> missing file ' + r);
      if (hash && target.endsWith('.html')) assert.ok(new RegExp('id="' + hash + '"').test(read(target)), p + ' -> missing anchor ' + r);
    });
  });
});
t('launch switch: placeholder URL can never be live', () => {
  assert.strictEqual(typeof cfg.LAUNCHED, 'boolean');
  if (cfg.LAUNCHED) {
    assert.ok(/^https:\/\/workspace\.google\.com\/marketplace\/app\//.test(cfg.MARKETPLACE_URL), 'LAUNCHED needs the real listing URL');
    assert.ok(!/TODO|PLACEHOLDER/i.test(cfg.MARKETPLACE_URL), 'MARKETPLACE_URL is still the placeholder');
  }
});
t('no TODO marks ship once LAUNCHED is true (terms date, governing law, Draft)', () => {
  const todos = pages.filter(p => /class="todo"/.test(read(p)));
  if (cfg.LAUNCHED) assert.deepStrictEqual(todos, [], 'TODO marks left in: ' + todos.join(', '));
  else console.log('   (pre-launch: TODOs allowed in ' + (todos.join(', ') || 'no pages') + ')');
});
t('every page loads the launch config before site.js, has the Contact Me button, and links Privacy and Terms', () => {
  pages.forEach(p => {
    const h = read(p);
    assert.ok(h.indexOf('assets/site-config.js') > -1 && h.indexOf('assets/site-config.js') < h.indexOf('assets/site.js'), p + ' script order');
    assert.ok(/mailto:aharonzeff@gmail\.com\?subject=Agreed%20Gmail%20add-on/.test(h) && /Contact Me/.test(h), p + ' Contact Me');
    assert.ok(/href="privacy\.html"/.test(h) && /href="terms\.html"/.test(h), p + ' privacy/terms links');
    assert.ok(/data-install/.test(h), p + ' install button');
  });
});
t('install buttons carry both states and no hard-coded listing URL', () => {
  const idx = read('index.html');
  assert.ok(/data-state="soon"/.test(idx) && /data-state="live"/.test(idx));
  pages.forEach(p => assert.ok(!/workspace\.google\.com\/marketplace\/app/.test(read(p)), p + ' hard-codes a listing URL; use assets/site-config.js'));
});
t('the home page tells the one-click story and keeps the self-host path', () => {
  const idx = read('index.html');
  assert.ok(/Install from Google Workspace Marketplace/.test(idx));
  assert.ok(/10 free AI checks/.test(idx) && /own Gemini key/.test(idx));
  assert.ok(/Turn on Agreed/.test(idx) && /paid plan/.test(idx));
  assert.ok(/href="self-host\.html"/.test(idx));
  assert.ok(!/Install it free in about 5 minutes/.test(idx), 'old manual-install headline still on the home page');
  const sh = read('self-host.html');
  assert.ok(/script\.google\.com\/home\/projects\/1-0eXRCnHgzuLT9J8xvXI5YtZjzICqVAqzi0PGGo7Cg4kWqn9XP3XV69V/.test(sh), 'template link kept');
  assert.ok(/clasp push/.test(sh) && /install-video/.test(sh));
});
t('no keys, secrets or the work address anywhere on the site', () => {
  fs.readdirSync(site, { recursive: true }).filter(f => /\.(html|js|css|md|txt)$/.test(f)).forEach(f => {
    const s = fs.readFileSync(path.join(site, f), 'utf8');
    assert.ok(!/AIza[0-9A-Za-z_-]{30,}/.test(s), f + ' looks like it has an API key');
    assert.ok(!/fiveblocks/i.test(s), f + ' mentions the work address');
  });
});
console.log('\n' + ok + ' site tests passed');
