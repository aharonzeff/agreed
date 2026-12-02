"""Renders site/ and saves desktop + mobile screenshots to screenshots-site/ (needs playwright + chrome)."""
import pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
out = root / 'screenshots-site'; out.mkdir(exist_ok=True)
pages = {'index': root / 'site' / 'index.html', 'privacy': root / 'site' / 'privacy.html'}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, path in pages.items():
        for label, vp, mobile in [('desktop', {'width': 1440, 'height': 900}, False), ('mobile', {'width': 390, 'height': 844}, True)]:
            ctx = b.new_context(viewport=vp, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
            pg = ctx.new_page(); pg.goto(path.as_uri()); pg.wait_for_timeout(300)
            if name == 'index':
                pg.screenshot(path=str(out / f'{name}-{label}-top.png'))
            pg.screenshot(path=str(out / f'{name}-{label}-full.png'), full_page=True)
            sw = pg.evaluate('document.documentElement.scrollWidth'); cw = pg.evaluate('document.documentElement.clientWidth')
            print(name, label, 'horizontal overflow!' if sw > cw else 'no horizontal overflow', sw, cw)
            ctx.close()
    b.close()
