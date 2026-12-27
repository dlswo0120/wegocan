"""README에 넣는 휴대폰 화면(375x667). npm run serve 뒤에 python3 scripts/screens.py"""
import asyncio
from playwright.async_api import async_playwright
B = 'http://localhost:4173'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--lang=ko-KR'], env={'LANGUAGE': 'ko_KR', 'LANG': 'ko_KR.UTF-8'})
        pg = await b.new_page(viewport={'width': 375, 'height': 667}, device_scale_factor=2, locale='ko-KR')
        async def shot(n, sel=None, off=0):
            if sel: await pg.evaluate("([s,o])=>scrollTo(0,document.querySelector(s).getBoundingClientRect().top+scrollY-o)", [sel, off])
            await pg.wait_for_timeout(250); await pg.screenshot(path=f'docs/screens/{n}.png')
        await pg.goto(B + '/'); await pg.wait_for_timeout(1900); await shot('1-home'); await shot('2-feed', '.plan-stop:nth-child(2)', 10)
        await shot('4-order', '.order-fact', 0)
        await pg.clock.install(); await pg.reload(); await pg.click('#feed-open'); await pg.click('#feed-main'); await pg.clock.run_for(18 * 60 * 1000 + 7000)
        await pg.evaluate("document.querySelector('#feed-sensor').textContent=''"); await shot('3-flip')
        await b.close()
asyncio.run(main())
