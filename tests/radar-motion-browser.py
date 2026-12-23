"""Run against the local app and deterministic radar feeds on a touch-sized viewport.
Requires Python Playwright. Local assets and weather requests are routed in-process.
Optional CHROME_BIN points to a Chromium installation.
"""
import asyncio
import base64
import os
from pathlib import Path
from urllib.parse import urlsplit
from datetime import datetime, timezone
from playwright.async_api import async_playwright

PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==')

async def run():
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox'])
        for width,height,mobile in [(393,852,True),(1366,820,False)]:
            page=await browser.new_page(viewport={'width':width,'height':height},device_scale_factor=1,
                                        is_mobile=mobile,has_touch=mobile,service_workers='block')
            slow=False
            failing=False
            requested=[]
            observed=[]
            async def remote(route):
                url=route.request.url
                cors={'Access-Control-Allow-Origin':'*'}
                if url.startswith('https://frocast.test/'):
                    path=Path(__file__).resolve().parents[1]/'public'/(urlsplit(url).path.lstrip('/') or 'index.html')
                    if not path.is_file():
                        await route.fulfill(status=404,body='')
                    elif os.getenv('EXPECT_BASELINE')=='1' and path.name=='radar.js':
                        from subprocess import check_output
                        await route.fulfill(body=check_output(['git','show','HEAD:public/radar.js'],cwd=path.parent.parent),content_type='text/javascript')
                    else:
                        await route.fulfill(path=path)
                elif url.endswith('refd_1080.json'):
                    now=datetime.now(timezone.utc).replace(minute=0,second=0,microsecond=0)
                    await route.fulfill(json={'model_init_utc':now.strftime('%Y-%m-%dT%H:00:00Z')},headers=cors)
                elif 'hrrr::REFD-F' in url or 'hrrr%3A%3AREFD-F' in url:
                    requested.append(url)
                    if slow:
                        await asyncio.sleep(.85)
                    if failing:
                        await route.fulfill(status=503,body='',headers=cors)
                    else:
                        await route.fulfill(body=PNG,content_type='image/png',headers=cors)
                elif 'exportImage?' in url:
                    observed.append(url)
                    if slow: await asyncio.sleep(.85)
                    await route.fulfill(body=PNG,content_type='image/png',headers=cors)
                elif 'tile.openstreetmap.org' in url:
                    await route.fulfill(body=PNG,content_type='image/png',headers=cors)
                else:
                    await route.fulfill(status=503,body='',headers=cors)
            await page.route('**/*',remote)
            await page.goto('https://frocast.test/#radar',wait_until='domcontentloaded')
            # The reported lag is observed radar pan/zoom, not Futurecast playback.
            if os.getenv('EXPECT_BASELINE')!='1':
                await page.wait_for_function("document.querySelector('.wr-buffered-radar')?.naturalWidth > 0")
                await page.wait_for_function("document.querySelector('.wr-vector').getAttribute('data-map-zoom')==='7'")
                previous_image=await page.locator('.wr-buffered-radar').get_attribute('src')
                before=len(observed)
                view=page.locator('.wr-view')
                box=await view.bounding_box()
                cx=box['x']+box['width']*.4;cy=box['y']+box['height']*.4
                if mobile:
                    cdp=await page.context.new_cdp_session(page)
                    await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':cx,'y':cy,'id':1}]})
                    await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':cx+90,'y':cy+30,'id':1}]})
                    await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                else:
                    await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+90,cy+30,steps=8);await page.mouse.up()
                await page.wait_for_timeout(200)
                assert len(observed)==before, 'small buffered drag should not reload radar'
                slow=True
                await page.locator('.wr-in').click()
                await page.wait_for_timeout(150)
                assert await page.locator('.wr-buffered-radar').get_attribute('src')==previous_image
                assert 'Previous radar imagery shown' in await page.locator('.wr-status').inner_text()
                await page.wait_for_function("(src)=>document.querySelector('.wr-buffered-radar')?.src!==src",arg=previous_image)
                await page.locator('.wr-home').click()
                slow=False
            await page.locator('.wr-product').select_option('futurecast')
            await page.wait_for_function("document.querySelector('.wr-layer img.wr-forecast-tile')?.naturalWidth > 0")
            await page.wait_for_timeout(450)
            initial=await page.locator('.wr-frame-time').get_attribute('datetime')
            assert initial, 'first forecast must have a valid time'
            slow=True
            baseline=os.getenv('EXPECT_BASELINE')=='1'
            await page.locator('.wr-range').evaluate("(el)=>{el.value='1';el.dispatchEvent(new Event('input',{bubbles:true}));}")
            await page.wait_for_timeout(180)
            retained=await page.locator('.wr-layer img').count()
            assert bool(retained)!=baseline, ('old imagery during fetch',width,retained)
            if not baseline:
                assert 'Previous imagery' in await page.locator('.wr-status').inner_text()
                assert await page.locator('.wr-frame-time').get_attribute('datetime')==initial
            await page.wait_for_function("(stamp)=>{const t=document.querySelector('.wr-frame-time');return !t.hidden&&t.dateTime!==stamp;}",arg=initial,timeout=8000)
            await page.wait_for_timeout(350)
            view=page.locator('.wr-view')
            box=await view.bounding_box()
            cx=box['x']+box['width']*.4
            cy=box['y']+box['height']*.4
            before=len(requested)
            pin_left=await page.locator('.wr-pin').evaluate("el=>parseFloat(el.style.left)")
            cdp=await page.context.new_cdp_session(page) if mobile else None
            if mobile:
                async def touch(kind,pts):
                    await cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
                await touch('touchStart',[(cx,cy)])
                for delta in [15,55,100,145]:
                    await touch('touchMove',[(cx+delta,cy+25)])
            else:
                await page.mouse.move(cx,cy)
                await page.mouse.down()
                await page.mouse.move(cx+145,cy+25,steps=8)
            assert len(requested)==before, ('new weather request mid-drag', width,before,len(requested))
            assert await page.locator('.wr-pan').evaluate("(el)=>el.style.transform.includes('translate3d')")
            if mobile:
                await touch('touchEnd',[])
            else:
                await page.mouse.up()
            # An already-cached viewport can replace the translated frame immediately.
            # In either case the station marker must end at the dragged coordinates.
            await page.wait_for_function(
                "before => Math.abs(parseFloat(document.querySelector('.wr-pin').style.left)-before-145) <= 2",
                arg=pin_left, timeout=3000)
            await page.wait_for_timeout(1250)
            assert not await page.locator('.wr-pan').evaluate("(el)=>Boolean(el.style.transform)")
            assert await page.locator('.wr-layer img').count()
            if mobile and not baseline:
                await touch('touchStart',[(cx-25,cy),(cx+25,cy)])
                await touch('touchMove',[(cx-60,cy),(cx+60,cy)])
                await page.wait_for_function("document.querySelector('.wr-pan').style.transform.includes('scale(2.4)')")
                await touch('touchEnd',[])
                await page.wait_for_function("document.querySelector('.wr-vector').getAttribute('data-map-zoom')==='8'")
                await page.wait_for_timeout(1100)
                assert await page.locator('.wr-layer img').count()
            if not baseline:
                previous=await page.locator('.wr-frame-time').get_attribute('datetime')
                assert previous
                failing=True
                await page.locator('.wr-range').evaluate("(el)=>{el.value='2';el.dispatchEvent(new Event('input',{bubbles:true}));}")
                await page.wait_for_function("document.querySelector('.wr-status').textContent.includes('imagery unavailable')")
                assert await page.locator('.wr-layer img').count(), 'keep previous frame on tile failure'
                assert 'Previous imagery shown' in await page.locator('.wr-status').inner_text()
                assert await page.locator('.wr-frame-time').get_attribute('datetime') == previous, 'never show a failed frame as loaded'
            print(f'{width}×{height}: frame while loading = {retained} tiles; pan and frame timestamp passed')
            await page.close()
        await browser.close()

asyncio.run(run())
