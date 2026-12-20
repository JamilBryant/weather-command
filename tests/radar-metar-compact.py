"""Exercise the Radar METAR control in Chromium; set BASELINE_REF to compare visuals."""
import asyncio
import os
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
STYLES = ('radar-screen.css', 'frocast-design.css')
BASELINE_REF = os.getenv('BASELINE_REF')
BEFORE = {name: subprocess.check_output(['git', 'show', f'{BASELINE_REF}:public/{name}'], cwd=ROOT) for name in STYLES} if BASELINE_REF else {}
RAW = 'KSDF 201151Z 24004KT 10SM CLR M02/M06 A3025'

async def sample(browser, width, height, touch, baseline):
    page = await browser.new_page(viewport={'width': width, 'height': height}, is_mobile=touch, has_touch=touch,
                                  color_scheme='dark', service_workers='block')

    async def route_request(route):
        url = urlsplit(route.request.url)
        path = ROOT / 'public' / (url.path.lstrip('/') or 'index.html')
        if url.hostname != 'frocast.test' or not path.is_file():
            await route.fulfill(status=503, body='')
        elif baseline and path.name in BEFORE:
            await route.fulfill(body=BEFORE[path.name], content_type='text/css')
        else:
            await route.fulfill(path=path)

    await page.route('**/*', route_request)
    await page.goto('https://frocast.test/#radar', wait_until='domcontentloaded')
    btn = page.locator('#radarMap #radarMetarToggle')
    if not baseline and width <= 650:
        await page.locator('.wr-dock-details').click()
    await btn.wait_for(state='visible')
    await page.evaluate('''raw => {
      document.querySelector('#deiceRawMetar').textContent=raw;
      document.querySelector('#deiceStationName').textContent='KSDF · Louisville Muhammad Ali International Airport';
      document.querySelector('#temperature').textContent='28°';
      document.querySelector('#status').dataset.observationStatus='fresh';
    }''', RAW)
    dimensions = await btn.evaluate('''el=>{
      const r=el.getBoundingClientRect();
      const parent=el.parentElement.getBoundingClientRect();
      const p=getComputedStyle(el,'::before');
      return {width:r.width,height:r.height,visual:r.height-(parseFloat(p.top)||0)-(parseFloat(p.bottom)||0),
              right:r.right,screen:innerWidth,available:parent.width};
    }''')
    if not baseline:
        assert (await btn.get_attribute('aria-expanded')) == 'false'
        assert dimensions['height'] >= 44 and dimensions['right'] <= dimensions['screen']
        assert await btn.get_by_text('METAR', exact=False).is_visible()
        if touch:
            await btn.tap(position={'x': 18, 'y': 3})
        else:
            await btn.focus()
            await btn.press('Enter')
        assert await btn.get_attribute('aria-expanded') == 'true'
        assert RAW in await page.locator('#radarMetarRaw').inner_text()
        await btn.click()
        assert await page.locator('#radarMetarDetails').is_hidden()
    await page.close()
    return dimensions

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.getenv('CHROME_BIN'), args=['--no-sandbox'])
        for width,height,touch in [(320,700,True),(393,852,True),(1366,820,False)]:
            before=await sample(browser,width,height,touch,True) if BEFORE else None
            after=await sample(browser,width,height,touch,False)
            assert after['visual'] < after['height'], (width,after)
            if touch:
                assert abs(after['width']-after['available']) <= 1, (width,after)
            else:
                assert after['width'] <= 300, (width,after)
            if before:
                assert touch or after['width'] <= before['width'], (width,before,after)
            prev = f"{before['width']:.0f}×{before['visual']:.0f} → " if before else ''
            print(f"{width}px: {prev}{after['width']:.0f}×{after['visual']:.0f} visual, {after['height']:.0f}px target; opens and closes")
        await browser.close()

asyncio.run(main())
