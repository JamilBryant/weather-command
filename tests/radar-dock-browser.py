"""Checks the compact Radar dock at phone and desktop widths."""
import asyncio
import base64
from time import time
import os
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
STYLES = ('radar-screen.css', 'radar-screen.js')
BASELINE_REF = os.getenv('BASELINE_REF')
BEFORE = {name: subprocess.check_output(['git', 'show', f'{BASELINE_REF}:public/{name}'], cwd=ROOT) for name in STYLES} if BASELINE_REF else {}
RAW = 'KSDF 201151Z 24004KT 10SM CLR M02/M06 A3025'

async def sample(browser, width, height, touch, baseline):
    page = await browser.new_page(viewport={'width': width, 'height': height}, is_mobile=touch,
                                  has_touch=touch, color_scheme='dark', service_workers='block')

    async def route_request(route):
        url = urlsplit(route.request.url)
        path = ROOT / 'public' / (url.path.lstrip('/') or 'index.html')
        if url.path.endswith('/query') and 'radar_base_reflectivity_time' in url.path:
            now=int(time()*1000)
            await route.fulfill(json={'features':[{'attributes':{'objectid':i+1,'idp_validtime':now-i*300000,'idp_subset':'CONUS'}} for i in range(8)]},headers={'Access-Control-Allow-Origin':'*'})
        elif url.path.endswith('/exportImage'):
            png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==')
            await route.fulfill(body=png,content_type='image/png',headers={'Access-Control-Allow-Origin':'*'})
        elif url.hostname != 'frocast.test' or not path.is_file():
            await route.fulfill(status=503, body='')
        elif baseline and path.name in BEFORE:
            mime='text/css' if path.suffix=='.css' else 'application/javascript'
            await route.fulfill(body=BEFORE[path.name], content_type=mime)
        else:
            await route.fulfill(path=path)

    await page.route('**/*', route_request)
    await page.goto('https://frocast.test/#radar', wait_until='domcontentloaded')
    dock = page.locator('#radarMap .wr-meta')
    await dock.locator('.wr-screen-footer').wait_for(state='visible')
    await dock.locator('.wr-play').wait_for(state='visible')
    await dock.locator('.wr-frame-time').wait_for(state='visible')
    btn = dock.locator('.wr-dock-details')
    metar = dock.locator('#radarMetarToggle')
    box=await dock.bounding_box()
    if not baseline:
        if touch:
            assert await btn.get_attribute('aria-expanded')=='false'
            assert await metar.is_hidden()
            assert await dock.locator('.wr-layer-key').is_hidden()
            assert await dock.locator('.wr-status').is_visible(), 'weather feed failure should remain visible'
            for selector in ['.wr-mode[data-mode=futurecast]', '.wr-status', '.wr-screen-credit', '.wr-range', '.wr-latest']:
                await dock.locator(selector).wait_for(state='visible')
            assert await dock.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
            assert (await btn.bounding_box())['height'] >= 44
            await btn.tap()
            assert await btn.get_attribute('aria-expanded')=='true'
            assert await metar.is_visible()
            await metar.tap()
            assert await dock.locator('#radarMetarDetails').is_visible()
            await btn.tap()
            assert await dock.locator('#radarMetarDetails').is_hidden()
            assert await metar.is_hidden()
            await btn.tap()
            assert (await metar.get_attribute('aria-expanded'))=='false'
        else:
            assert await btn.is_hidden()
            assert await metar.is_visible()
    if width==393 and (file:=os.getenv("DOCK_PREVIEW")) and not baseline:
        await btn.tap()
        await page.screenshot(path=file)
    await page.close()
    return box['height']

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.getenv('CHROME_BIN'), args=['--no-sandbox'])
        for width,height,touch in [(320,700,True),(393,852,True),(1366,820,False)]:
            before=await sample(browser,width,height,touch,True) if BEFORE else None
            after=await sample(browser,width,height,touch,False)
            if before and touch:
                assert after <= before-45, (width,before,after)
            if before and not touch:
                assert abs(after-before)<=2, (width,before,after)
            print(f'{width}px: height {before}px → {after}px; controls verified')
        await browser.close()

asyncio.run(main())
