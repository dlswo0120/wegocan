"""화면 리그레션 테스트. 준비: pip install playwright / npm run build / npm run serve
실행: python3 tests/browser/regression.py [주소]   (axe-core 경로는 AXE 환경 변수, 없으면 접근성 검사 생략)
테스트 케이스 설명은 docs/test-cases.md에 있습니다."""
import asyncio, json, os, re, sys, urllib.parse
from playwright.async_api import async_playwright
B = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173').rstrip('/')
AXE = os.environ.get('AXE')
R = []
def tc(i, name, ok, detail=''):
    R.append((i, name, bool(ok), str(detail))); print(('PASS' if ok else 'FAIL'), i, name, '' if ok else f'-> {detail}', flush=True)
SYM = {'pass': '○ 통과', 'partial': '△ 일부 막힘', 'block': '× 막힘', 'unknown': '? 모름'}
VIEWS = [(320, 568), (360, 780), (375, 667), (390, 844), (430, 932), (768, 1024), (1280, 900)]
REGIONS = ['seoul', 'gyeonggi', 'gangwon', 'chungcheong', 'jeolla', 'daegu', 'busan', 'jeju']
NOSHARE = "delete Navigator.prototype.share"

async def roll(pg):
    if await pg.is_visible('#sticky-actions-wrap'): return True
    await pg.click('#btn-roll')
    for _ in range(80):
        await pg.wait_for_timeout(300)
        if await pg.is_visible('#sticky-actions-wrap'): return True
        t = await pg.inner_text('#btn-roll')
        if '이어서' in t or '끝까지' in t: await pg.click('#btn-roll')
    return False

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errs = []
        def watch(pg):
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            return pg
        ctx = await b.new_context(viewport={'width': 375, 'height': 667}, permissions=['clipboard-read', 'clipboard-write'], has_touch=True)
        await ctx.add_init_script(NOSHARE)
        pg = watch(await ctx.new_page())
        clip = lambda q=pg: q.evaluate('navigator.clipboard.readText()')
        T = lambda q=pg: q.inner_text('#course-toolbar-title')

        # ---- 화면 크기
        await pg.goto(B + '/roll/'); first = await pg.get_attribute('.stop-place-name a', 'href')
        slugs = await pg.evaluate("fetch('/q/').then(r=>r.text()).then(t=>[...new Set([...t.matchAll(/href=\"\\/q\\/([^\"/]+)\\//g)].map(m=>m[1]))])")
        bad = []
        pages = ['/', '/roll/', '/roll/?view=result', '/q/', f'/q/{slugs[0]}/', first, '/facts/', '/about/', '/help/', '/404.html', '/baby/'] + [f'/baby/{r}/' for r in REGIONS]
        for w, h in VIEWS:
            v = watch(await b.new_page(viewport={'width': w, 'height': h}))
            for path in pages:
                await v.goto(B + path); await v.wait_for_timeout(150)
                o = await v.evaluate("""()=>{const W=innerWidth,out=[];if(document.documentElement.scrollWidth>W)out.push('가로 스크롤');
                  document.querySelectorAll('h1,h2,h3,p,a,button,li,td,th,span').forEach(e=>{const r=e.getBoundingClientRect();if(!r.width||r.right<=W+1)return;let q=e.parentElement;while(q){if(/auto|scroll/.test(getComputedStyle(q).overflowX))return;q=q.parentElement}if(!e.classList.contains('skip-link'))out.push(e.textContent.trim().slice(0,20))});return out.slice(0,3)}""")
                if o: bad.append((w, path, o))
            await v.close()
        tc('B01', f'화면 {len(VIEWS)}종 × 페이지 {len(pages)}종: 잘림·가로 스크롤 없음', not bad, bad[:5])

        bad = []
        for w in (320, 375, 430):
            v = await b.new_page(viewport={'width': w, 'height': 700})
            for path in [f'/q/{s}/' for s in slugs]:
                await v.goto(B + path)
                o = await v.evaluate("()=>{const t=document.querySelector('.table-wrap');const c=[...t.querySelectorAll('td,th')].filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>innerWidth);return [t.scrollWidth-t.clientWidth,c.slice(0,2).map(e=>e.textContent.trim().slice(0,20))]}")
                if o[0] > 0 or o[1]: bad.append((w, path, o))
            await v.close()
        tc('B29', f'비교표 {len(slugs)}개: 휴대폰에서 옆으로 밀지 않아도 판정 3칸이 다 보임', not bad, (len(bad), bad[:4]))

        # ---- 전체 조합
        bad = []; n = 0
        for s in slugs:
            d = await pg.evaluate("s=>fetch('/data/q/'+s+'.json').then(r=>r.json())", s)
            await pg.goto(f'{B}/roll/?q={s}')
            await pg.wait_for_function("t=>document.querySelector('#course-toolbar-title').textContent.startsWith(t)", arg=d['text'], timeout=8000)
            got = await pg.evaluate("""async()=>{const out=[];for(const c of ['baby','wheelchair','elder']){document.querySelector(`[data-companion=${c}]`).click();
              for(const t of document.querySelectorAll('.ai-tab')){if(t.disabled){out.push([c,t.dataset.modelId,null]);continue}t.click();
              out.push([c,t.dataset.modelId,[...document.querySelectorAll('.stop-item')].map(e=>[e.querySelector('h3').textContent,e.querySelector('.stop-verdict>span').textContent,e.querySelector('.stop-verdict-note').textContent,!!e.querySelector('[data-ask-copy]'),e.querySelector('h3 a').getAttribute('href')]),document.querySelector('#course-summary-text').textContent])}}return out}""")
            ans = {a['model']: a['places'] for a in d['answers']}
            for row in got:
                n += 1; c, m, stops = row[:3]
                if stops is None:
                    if m in ans: bad.append((s, c, m, '탭이 꺼짐'))
                    continue
                exp = [d['places'][k] for k in ans.get(m, [])[:8]]
                if [x[0] for x in stops] != [e['name'] for e in exp]: bad.append((s, c, m, '장소 다름')); continue
                cnt = {k: 0 for k in SYM}
                for x, e in zip(stops, exp):
                    v = e['verdicts'][c]['verdict']; cnt[v] += 1
                    if x[1] != SYM[v]: bad.append((s, c, m, x[0], x[1]))
                    if x[3] != (v == 'unknown'): bad.append((s, c, m, x[0], '물어보기 줄'))
                    route = any(r['text'].startswith('출입 경로:') for r in e['verdicts'][c]['reasons'])
                    if '걸림이 없다' in x[2] and not route: bad.append((s, c, m, x[0], x[2]))
                    if '정보에 기록이 없음' in x[2] and e['baby']: bad.append((s, c, m, x[0], x[2]))
                if not row[3].replace('\n', ' ').endswith(f"○{cnt['pass']}△{cnt['partial']}×{cnt['block']}?{cnt['unknown']}"): bad.append((s, c, m, row[3]))
        tc('B02', f'질문 {len(slugs)}개 × 일행 3 × AI 6 = {n}가지 조합이 자료와 같음', not bad, bad[:5])

        # ---- 첫 HTML과 스크립트 화면
        nojs = await (await b.new_context(java_script_enabled=False, viewport={'width': 375, 'height': 667})).new_page()
        await nojs.goto(B + '/roll/'); J = "[...document.querySelectorAll('.stop-item')].map(e=>e.innerText.replace(/\\s+/g,' '))"
        a = [re.sub(r'\s+', ' ', t) for t in await nojs.locator('.stop-item').all_inner_texts()]
        await pg.goto(B + '/roll/'); await pg.wait_for_timeout(300); c2 = await pg.evaluate(J)
        tc('B03', '자바스크립트를 꺼도 같은 코스가 보임(검색 노출)', [x.strip() for x in a] == [x.strip() for x in c2], next(((x, y) for x, y in zip(a, c2) if x.strip() != y.strip()), (len(a), len(c2))))

        # ---- 굴러가기
        await pg.goto(B + '/roll/'); await pg.click('#btn-roll'); await pg.wait_for_timeout(700)
        t1 = await pg.inner_text('#btn-roll'); await pg.click('#btn-roll'); t2 = await pg.inner_text('#btn-roll'); y1 = await pg.inner_text('#sticky-status-line'); await pg.wait_for_timeout(1500)
        still = not await pg.is_visible('#sticky-actions-wrap')
        tc('B04', '굴러가는 중 멈추고, 멈춘 채로 있음', t1 == '잠시 멈추기' and t2 == '굴러가기' and still, (t1, t2))
        tc('B05', '이어서 끝까지 가면 다음 할 일 4개', await roll(pg) and await pg.locator('.next-action-btn').count() == 4)
        await pg.click('[data-companion=wheelchair]'); tc('B06', '끝난 뒤 일행을 바꾸면 처음 상태로', await pg.is_visible('#btn-roll') and 'party=wheelchair' in pg.url)
        await pg.click('[data-companion=baby]'); await pg.click('#btn-roll'); await pg.wait_for_timeout(300)
        await pg.click('[data-companion=elder]'); await pg.wait_for_timeout(2500)
        tc('B07', '굴러가는 도중 일행을 바꿔도 꼬이지 않음', await pg.inner_text('#btn-roll') == '굴러가기' and await pg.locator('.stop-item.is-active').count() == 0)

        # ---- 막힘(지금 자료에는 없어서 만들어 넣음)
        async def fake(route):
            r = await route.fetch(); j = await r.json(); k = j['answers'][0]['places']
            for x in k[1:2]: j['places'][x]['verdicts']['baby'] = {'verdict': 'block', 'reasons': [{'ok': False, 'text': '출입 경로: 계단만 있어 휠체어 접근 불가'}]}
            for a_ in j['answers']: a_['places'] = k[:4]
            await route.fulfill(json=j)
        chip = await pg.get_attribute('[data-question-slug]:nth-child(2)', 'data-question-slug')
        await pg.route('**/data/q/*.json', fake); await pg.goto(B + f'/roll/?q={chip}'); await pg.wait_for_timeout(500)
        await pg.click('#btn-roll')
        for _ in range(20):
            await pg.wait_for_timeout(300)
            if '이어서' in await pg.inner_text('#btn-roll'): break
        paused = await pg.inner_text('#btn-roll'); done = await roll(pg); await pg.click('#btn-action-share'); await pg.wait_for_timeout(200); t = await clip()
        tc('B08', '막힘에서 멈추고 이어서 갈 수 있음, 공유 글에 막힌 이유', '이어서 굴러가기 (2곳 남음)' == paused and done and '× 막힘 1곳' in t and '계단만 있어' in t and '빼고 가는 게' in t, (paused, t[:200]))
        await pg.unroute('**/data/q/*.json')

        # ---- 공유
        seen = []
        for q, party, ai, mode in [(slugs[1], 'baby', '', ''), (slugs[1], 'wheelchair', '', 'pass'), (chip, 'elder', 'openai/gpt-6-luna', '')]:
            await pg.goto(f'{B}/roll/?q={q}&party={party}&ai={ai}' + (f'&mode={mode}' if mode else '')); await pg.wait_for_timeout(600)
            await roll(pg); before = (await T(), await pg.locator('.stop-item h3').all_inner_texts())
            await pg.click('#btn-action-share'); await pg.wait_for_timeout(200); t = await clip(); url = t.strip().split('\n')[-1]
            q2 = watch(await ctx.new_page()); await q2.goto(url); await q2.wait_for_timeout(900)
            after = (await T(q2), await q2.locator('.stop-item h3').all_inner_texts())
            top = await q2.evaluate("[Math.round(document.querySelector('.course-toolbar').getBoundingClientRect().top),document.querySelector('#course-summary').getBoundingClientRect().top<innerHeight/2]")
            seen.append((before == after, await q2.is_visible('#sticky-actions-wrap'), top, all(nm in t for nm in before[1]), 'view=result' in url)); await q2.close()
        tc('B09', '공유 링크를 열면 같은 코스의 결과 화면이 요약부터 보임', all(x[0] and x[1] and abs(x[2][0]) < 5 and x[2][1] and x[3] and x[4] for x in seen), seen)
        c3 = await b.new_context(viewport={'width': 375, 'height': 667}); await c3.add_init_script("navigator.share=d=>{window.__s=d;return Promise.reject(new DOMException('x','AbortError'))}")
        s3 = watch(await c3.new_page()); await s3.goto(B + '/roll/?view=result'); await s3.wait_for_timeout(600); await s3.click('#btn-action-share'); d = await s3.evaluate('window.__s')
        tc('B10', '휴대폰 공유 창: 글과 주소를 따로 넘기고, 닫아도 오류 없음', d and '나들이 브리핑' in d['text'] and d['url'].endswith('view=result') and 'http' not in d['text'], d)

        # ---- 다시 묶기·물어보기·달력·복사
        await pg.goto(B + '/roll/?party=wheelchair&view=result'); await pg.wait_for_timeout(600); await pg.click('#btn-action-pass-only'); await pg.wait_for_timeout(300)
        v = await pg.locator('.stop-verdict>span:first-child').all_inner_texts(); names = await pg.locator('.stop-item h3').all_inner_texts()
        await pg.click('#btn-exit-pass-only'); tc('B11', '통과한 곳만 다시 묶기: 모두 통과, 겹침 없음, 원래대로 돌아감', v and set(v) == {'○ 통과'} and len(set(names)) == len(names) and '다시 묶음' not in await T(), (v, names))
        await pg.goto(B + '/roll/?view=result'); await pg.wait_for_timeout(600); await pg.click('#btn-action-ask'); await pg.wait_for_timeout(200)
        ask = await pg.locator('#ask-place-list a[href^="https://map.naver.com/p/search/"]').count(); await pg.click('#btn-copy-script'); await pg.wait_for_timeout(200); t = await clip(); await pg.keyboard.press('Escape')
        tc('B12', '모름인 곳에 물어보기: 지도 링크, 문장 복사, Esc로 닫힘', ask >= 1 and '유모차' in t and not await pg.is_visible('#ask-panel'), (ask, t))
        await pg.goto(B + '/roll/?party=wheelchair'); await pg.wait_for_timeout(300); await pg.locator('[data-ask-copy]').first.click(); await pg.wait_for_timeout(200)
        tc('B13', '카드의 문장 복사는 고른 일행에 맞음', '휠체어로 방문' in await clip())
        await pg.goto(B + '/roll/?view=result'); await pg.wait_for_timeout(600)
        async with pg.expect_download(timeout=5000) as dl: await pg.click('#btn-action-calendar')
        path = await (await dl.value).path(); ics = open(path, encoding='utf-8').read()
        tc('B14', '달력 파일이 열리고 화면은 그대로', 'BEGIN:VEVENT' in ics and 'RRULE:FREQ=WEEKLY' in ics and await pg.is_visible('#sticky-feedback'))
        await pg.goto(B + first); await pg.click('#btn-place-copy-inquiry'); await pg.wait_for_timeout(200)
        tc('B15', '장소 페이지의 문장 복사', await pg.inner_text('#place-copy-feedback') == '복사했어요')
        c4 = await b.new_context(viewport={'width': 375, 'height': 667}); await c4.add_init_script("Object.defineProperty(navigator,'clipboard',{value:undefined});document.execCommand=()=>false")
        s4 = await c4.new_page(); await s4.goto(B + '/roll/?view=result'); await s4.wait_for_timeout(500); await s4.click('#btn-action-ask'); await s4.click('#btn-copy-script'); await s4.wait_for_timeout(200)
        tc('B16', '복사가 막힌 앱에서는 복사했다고 하지 않음', '못했어요' in await s4.inner_text('#ask-copy-feedback'))

        # ---- 느림·실패·순서
        chips = await pg.evaluate("fetch('/roll/').then(r=>r.text()).then(t=>[...t.matchAll(/data-question-slug=\"([^\"]+)/g)].map(m=>m[1]))")
        async def slowfirst(route):
            if chips[1] in route.request.url: await asyncio.sleep(1.5)
            await route.continue_()
        await pg.route('**/data/q/*.json', slowfirst); await pg.goto(B + '/roll/'); await pg.click(f'[data-question-slug="{chips[1]}"]'); await pg.click(f'[data-question-slug="{chips[2]}"]'); await pg.wait_for_timeout(2300)
        tc('B17', '질문을 빠르게 두 번 바꾸면 마지막에 고른 질문이 남음', f'q={chips[2]}' in pg.url and await pg.get_attribute(f'[data-question-slug="{chips[2]}"]', 'aria-pressed') == 'true', pg.url)
        await pg.goto(B + '/roll/'); await pg.click(f'[data-question-slug="{chips[1]}"]'); await pg.click('[data-companion=elder]'); await pg.wait_for_timeout(2000)
        tc('B18', '불러오는 중 일행을 바꾸면 보던 코스가 유지됨', 'q=' not in pg.url and 'party=elder' in pg.url, pg.url)
        await pg.unroute('**/data/q/*.json')
        n0 = len(errs)
        await pg.route('**/data/q/*.json', lambda r: r.abort()); await pg.goto(B + f'/roll/?q={chips[1]}&party=elder&view=result'); await pg.wait_for_timeout(500)
        e1 = await pg.is_visible('#state-error'); keep = f'q={chips[1]}' in pg.url; await pg.unroute('**/data/q/*.json'); await pg.click('#btn-retry-fetch'); await pg.wait_for_timeout(900)
        tc('B19', '연결 실패 → 안내와 다시 시도 → 공유받은 결과 화면까지', e1 and keep and not await pg.is_visible('#state-error') and await pg.is_visible('#sticky-actions-wrap'), (e1, keep, pg.url))
        async def slow(route): await asyncio.sleep(5); await route.continue_()
        await pg.route('**/data/q/*.json', slow); await pg.goto(B + '/roll/'); await pg.click(f'[data-question-slug="{chips[1]}"]'); await pg.wait_for_timeout(4400); s1 = await pg.is_visible('#notice-slow'); await pg.wait_for_timeout(1500)
        tc('B20', '4초 넘게 느리면 안내, 다 오면 사라짐', s1 and not await pg.is_visible('#notice-slow') and f'q={chips[1]}' in pg.url)
        await pg.unroute('**/data/q/*.json')
        await pg.goto(B + '/roll/?q=no-such-question&view=result'); await pg.wait_for_timeout(700)
        tc('B21', '이번 주에 없는 질문 링크: 막다른 화면 대신 안내와 기본 코스', '이번 주 측정에 없어요' in await pg.inner_text('#notice-slow') and await pg.locator('.stop-item').count() > 0 and await pg.is_enabled('#btn-roll'))
        del errs[n0:]  # 일부러 낸 연결 오류
        await pg.goto(B + '/roll/?party=<script>&ai=zzz&mode=pass&q='); await pg.wait_for_timeout(300)
        tc('B22', '이상한 주소 값에도 첫 화면이 열림', await pg.locator('.stop-item').count() > 0)
        await pg.clock.install(time='2027-01-20T00:00:00+09:00') if hasattr(pg, 'clock') else None
        await pg.goto(B + '/roll/'); await pg.clock.run_for(300)
        tc('B23', '갱신이 늦으면 지난 자료라고 알림', await pg.is_visible('#notice-stale') and '아직 받지 못했어요' in await pg.inner_text('#notice-stale'))

        # ---- 수유 시간 코스
        z = watch(await ctx.new_page()); names = lambda: z.locator('.plan-stop h3').all_inner_texts()
        async def submit(at=None, last=None, gap=None, hours=None):
            if at: await z.fill('[name=at]', at)
            if last: await z.fill('[name=last]', last)
            if gap: await z.select_option('[name=gap]', str(gap))
            if hours: await z.select_option('[name=hours]', str(hours))
            await z.evaluate('document.activeElement.blur()'); await z.wait_for_timeout(120)
        nojs = await b.new_context(java_script_enabled=False, viewport={'width': 375, 'height': 667}); nj = await nojs.new_page(); bad = []
        norm = lambda t: re.sub(r'\s+', ' ', re.sub('다른 곳으로 바꾸기|먹인 시각이 달랐다면|15분 일찍|15분 늦게|폰을 엎으면 수유 시작|들면 끝나고, 남은 코스를 다시 짜요', '', t)).strip()
        for r in REGIONS:
            await nj.goto(f'{B}/baby/{r}/'); t0 = norm(await nj.inner_text('#plan-result'))
            await z.goto(f'{B}/baby/{r}/'); await z.wait_for_selector('#plan-actions:not([hidden])'); t1 = norm(await z.inner_text('#plan-result'))
            if t0 != t1 or '수유' not in t0: bad.append((r, t0[:80], t1[:80]))
        tc('B30', '수유 코스 8개 지역: 자바스크립트 없이도 내용이 있고, 켠 화면과 같음', not bad, bad[:2])
        bad = []
        for r in REGIONS:
            await z.goto(f'{B}/baby/{r}/')
            for at, last, gap, hrs in [('09:30', '08:50', 120, 8), ('13:10', '11:00', 240, 4), ('11:00', '10:20', 150, 6)]:
                await submit(at, last, gap, hrs)
                band = await z.locator('.day-band-feed').all_inner_texts(); cards = await z.locator('.plan-feed-time').all_inner_texts()
                want = [x.split('\n')[-1] for x in band]; have = [c[:5] for c in cards]
                q = f'at={at.replace(":", "%3A")}&last={last.replace(":", "%3A")}&gap={gap}&hours={hrs}'
                if want != have or q not in z.url or not (await names()): bad.append((r, at, want, have, z.url))
                n1 = await names(); await z.reload(); await z.wait_for_timeout(150)
                if n1 != await names() or await z.input_value('[name=at]') != at: bad.append((r, 'reload'))
        tc('B31', '시간을 바꾸면 띠·시간표·주소가 맞고, 새로고침해도 같은 코스', not bad, bad[:3])
        await z.goto(B + '/baby/seoul/'); bad = []; gone = []
        for _ in range(6):
            n0_ = (await names())[0]; k_ = await z.get_attribute('[data-swap]', 'data-swap'); await z.locator('[data-swap]').first.click(); await z.wait_for_timeout(80); gone.append(n0_)
            if set(gone) & set(await names()) or await z.evaluate('document.activeElement.id') != 'plan-title': bad.append((gone, await names()))
        await z.evaluate("document.querySelector('.plan-more').open=true"); await z.select_option('[name=must]', label=await z.evaluate("n=>[...document.querySelectorAll('[name=must] option')].find(o=>o.textContent.startsWith(n)).textContent", gone[0])); await z.wait_for_timeout(100)
        back = gone[0] in await names(); await z.click('#plan-reset'); await z.wait_for_timeout(80)
        tc('B32', '다른 곳으로 바꾸기: 뺀 곳이 다시 안 나옴, 다시 고르면 돌아옴, 처음 코스로 되돌리기', not bad and back and '?' not in z.url and gone[0] in await names(), (bad[:2], back))
        await submit('10:00', '12:00'); n1 = await z.inner_text('#plan-result'); await z.goto(B + '/baby/seoul/?at=10:00&last=03:00'); n2 = await z.inner_text('#plan-result')
        await z.goto(B + '/baby/seoul/?at=10:00&last=06:00'); n3 = await z.inner_text('#plan-result')
        tc('B33', '맞지 않는 수유 시각은 바로잡고 알림, 이미 수유 때가 지난 출발도 알림', '늦어서 도착 1시간 전(09:00)' in n1 and '6시간 넘게' in n2 and '09:00' in n2 and '출발 전에 한 번' not in n1 and '출발 전에 한 번 먹이면' in n3, (n1[:200], n2[:200], n3[:200]))
        bad = []
        for q in ['?at=<script>&last=zz&gap=-1&hours=1e9&must=<img src=x onerror=alert(1)>&no=,,%00', '?at=99:99', '?no=' + ','.join(['x'] * 500)]:
            await z.goto(B + '/baby/busan/' + q); await z.wait_for_timeout(100)
            if not await names() or await z.locator('#plan-result img').count(): bad.append(q[:30])
        tc('B34', '이상한 주소 값에도 코스가 열림', not bad, bad)
        await z.goto(B + '/baby/daegu/'); await submit('10:30', '09:00', 150, 6); await z.click('#plan-share'); await z.wait_for_timeout(200); txt = await clip(z); link = txt.split('코스 보기: ')[-1].strip(); n1 = await names(); fb = await z.inner_text('#plan-feedback')
        await z.goto(link); await z.wait_for_timeout(300); y = await z.evaluate("document.querySelector('#plan-title').getBoundingClientRect().top")
        tc('B35', '보내기: 글과 링크가 복사되고, 받은 사람은 같은 코스를 결과 위치에서 봄', '복사했어요' in fb and '출처: GenRank.com' in txt and n1 == await names() and all(x in txt for x in n1) and -5 <= y < 200, (fb, y, txt[:200]))
        href = await z.get_attribute('#plan-ics', 'href'); res = await z.request.get(B + href); ics = await res.text(); feeds = await z.locator('.plan-feed-time').count()
        nowdays = await z.evaluate("()=>[document.querySelector('#plan-date').value,document.querySelector('#plan-date').min]")
        await z.fill('#plan-date', '2020-01-01'); await z.dispatch_event('#plan-date', 'change'); await z.wait_for_timeout(80)
        b400 = [(await z.request.get(B + '/api/alarm' + q)).status for q in ['', '?region=seoul', '?region=__proto__&date=2027-01-01', '?region=seoul&date=2027-02-31', '?region=seoul&date=2027-01-01%0d%0aX']]
        tc('B36', '달력: 화면과 같은 수유 수와 알림, 지난 날짜 막음, 틀린 요청은 거절', res.status == 200 and 'text/calendar' in res.headers['content-type'] and feeds > 0 and ics.count('BEGIN:VALARM') == feeds and all(x.replace(',', '\\,') in ics.replace('\r\n ', '') for x in n1) and nowdays[0].replace('-', '') in ics and nowdays[0] > nowdays[1] and await z.input_value('#plan-date') == nowdays[0] and b400 == [400] * 5, (res.status, feeds, nowdays, b400))
        await z.goto(B + '/roll/'); await z.click('.baby-entry'); await z.click('.question-scroller a[href="/baby/jeju/"]'); await z.locator('.plan-stop h3 a').first.click(); lab = await z.inner_text('.inline-btn--marker'); await z.click('.inline-btn--marker'); await z.wait_for_timeout(200)
        want = await z.evaluate("document.querySelector('[name=must]').selectedOptions[0].textContent.replace(' (수유실 있음)','')")
        tc('B37', '첫 화면 → 지역 → 장소 → 그 장소를 넣은 코스로 이어짐', want in await names() and want in lab, (want, lab, z.url))
        await z.goto(B + '/baby/seoul/'); await z.focus('[name=gap]'); await z.keyboard.press('ArrowDown'); await z.wait_for_timeout(100); g = await z.input_value('[name=gap]')
        tc('B38', '키보드만으로 간격을 바꾸고 코스를 짬, 결과를 화면 읽기에 알림', g == '210' and 'gap=210' in z.url and '수유' in await z.text_content('#plan-live'), (g, z.url))
        small = await z.evaluate("[...document.querySelectorAll('button,.question-chip,summary,input[type=time],input[type=date],select,.stop-meta a')].filter(e=>e.offsetParent&&!e.closest('[hidden]')).map(e=>[e.textContent.trim().slice(0,14),Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<(x[0].startsWith('네이버')||x[0].startsWith('GenRank')?20:36))")
        tc('B39', '수유 코스에서 누르는 곳 크기', not small, small[:5])

        c6 = await b.new_context(viewport={'width': 375, 'height': 667}); st = watch(await c6.new_page()); await st.goto(B + '/baby/seoul/'); h0 = await st.is_visible('#baby-stale')
        nw = await st.evaluate('BABY.nextWeek'); await st.clock.set_fixed_time(nw + 'T00:00:00+09:00'); await st.reload(); h1 = await st.is_visible('#baby-stale')
        await st.evaluate('0'); c7 = await b.new_context(viewport={'width': 375, 'height': 667}); st = watch(await c7.new_page()); await st.clock.set_fixed_time('2027-06-01T00:00:00+09:00'); await st.goto(B + '/baby/seoul/')
        tc('B40', '수유 코스도 갱신이 늦으면 지난 자료라고 알리고, 평소에는 알리지 않음', not h0 and not h1 and await st.is_visible('#baby-stale') and '아직 받지 못했어요' in await st.inner_text('#baby-stale'), (h0, h1))

        await z.goto(B + '/baby/seoul/'); before = await names(); y0 = await z.evaluate('scrollY')
        await z.select_option('[name=gap]', '120'); await z.wait_for_timeout(80); s1 = await z.inner_text('#plan-result .page-lead'); await z.fill('[name=at]', '11:00'); await z.fill('[name=last]', '10:30'); await z.locator('[name=last]').blur(); await z.wait_for_timeout(80); s2 = await z.inner_text('#plan-result .page-lead')
        await z.locator('[data-swap]').first.click(); await z.wait_for_timeout(80); s3 = await z.inner_text('#plan-result .page-lead')
        tc('B41', '버튼을 안 눌러도 고른 조건이 바로 반영되고, 장소를 바꿔도 조건이 유지됨', '2시간 간격' in s1 and '11:00부터' in s2 and '10:30, 2시간 간격' in s2 and '10:30, 2시간 간격' in s3 and await z.input_value('[name=at]') == '11:00', (s1, s2, s3))

        # ---- 첫 화면·먹인 시각·저장
        await z.evaluate('localStorage.clear()'); await z.goto(B + '/'); await z.wait_for_timeout(1900)
        r = await z.evaluate("()=>{const g=s=>document.querySelector(s).getBoundingClientRect();return [g('#plan-title').bottom,g('.day-band-road').bottom,innerHeight,document.querySelector('#saved-course').hidden]}")
        tc('B42', '첫 화면(아이폰 SE3 크기): 스크롤 없이 고르는 칸, 결과, 물결 길까지 보임', r[1] <= r[2] and r[3], r)
        ok_old = True
        for old, has in [(f'/?q={slugs[3]}&view=result', slugs[3]), ('/?party=wheelchair', '휠체어')]:
            await z.goto(B + old); await z.wait_for_url('**/roll/**'); await z.wait_for_selector('.stop-item'); await z.wait_for_timeout(400)
            ok_old = ok_old and (has in z.url or 'party=wheelchair' in z.url) and await z.locator('.stop-item').count() > 0
        await z.goto(B + '/'); nd = await z.evaluate("[...document.querySelectorAll('.plan-stop')].filter(e=>/\\d+년 \\d+월 \\d+일 측정/.test(e.innerText)&&e.querySelector('a[href^=\"https://www.genrank.com\"]')).length===document.querySelectorAll('.plan-stop').length")
        tc('B50', '첫 화면 장소 카드마다 GenRank.com 링크와 측정 날짜가 있음', nd)
        tc('B43', '예전에 공유한 링크는 옮긴 화면으로 이어짐', ok_old, z.url)
        bad = []
        for rg in REGIONS:
            await z.goto(f'{B}/baby/{rg}/'); t0 = (await z.locator('.plan-feed-time').all_inner_texts())
            y0 = await z.evaluate("document.querySelector('.plan-fed [data-d=\"15\"]').getBoundingClientRect().top"); await z.locator('.plan-fed [data-d="15"]').first.click(); await z.wait_for_timeout(100)
            t1 = (await z.locator('.plan-feed-time').all_inner_texts()); u = z.url; note = await z.inner_text('#plan-result'); foc = await z.evaluate("document.activeElement.dataset.d")
            await z.reload(); await z.wait_for_timeout(120); t2 = (await z.locator('.plan-feed-time').all_inner_texts())
            m = lambda t: int(t[:2]) * 60 + int(t[3:5])
            if m(t1[0]) != m(t0[0]) + 15 or '먹였어요' not in t1[0] or 'fed=' not in u or t1 != t2 or '다시 짰어요' not in note or foc != '15' or await z.locator('.plan-feed--no').count(): bad.append((rg, t0, t1, t2, foc))
        tc('B44', '"15분 늦게": 8개 지역에서 남은 코스가 다시 짜이고, 새로고침해도 같고, 초점이 유지됨', not bad, bad[:2])
        await z.goto(B + '/baby/seoul/'); await z.locator('.plan-fed [data-d="-15"]').last.click(); await z.wait_for_timeout(80); href = await z.get_attribute('#plan-ics', 'href'); ics = await (await z.request.get(B + href)).text()
        cards = [c[:5] for c in await z.locator('.plan-feed-time').all_inner_texts()]; utc = [f"{int(c[:2]) - 9:02d}{c[3:5]}00Z" for c in cards]
        tc('B45', '먹인 시각을 바꾼 코스가 달력에도 그대로', 'fed=' in href and all(x in ics for x in utc), (cards, href))
        await z.goto(B + '/'); s0 = await z.is_visible('#saved-course'); st1 = await z.inner_text('#saved-course') if s0 else ''; await z.click('#saved-course a'); await z.wait_for_timeout(150); same = [c[:5] for c in await z.locator('.plan-feed-time').all_inner_texts()] == cards
        await z.goto(B + '/'); await z.click('#saved-course button'); gone2 = not await z.is_visible('#saved-course'); await z.reload(); gone2 = gone2 and not await z.is_visible('#saved-course')
        tc('B46', '짠 코스가 휴대폰에 남아 첫 화면에서 이어 보고, 지울 수 있음', s0 and '코스' in st1 and same and gone2, (st1, same, gone2))
        c8 = await b.new_context(viewport={'width': 375, 'height': 667}, reduced_motion='reduce'); dy = watch(await c8.new_page()); await dy.clock.set_fixed_time('2026-12-28T11:50:00+09:00'); await dy.goto(B + '/baby/seoul/?date=2026-12-28'); v1 = await dy.locator('[data-now]:visible').count()
        await dy.locator('[data-now]:visible').click(); await dy.wait_for_timeout(100); f0 = await dy.locator('.plan-feed-time').first.inner_text(); await dy.clock.set_fixed_time('2026-12-28T13:30:00+09:00'); await dy.goto(B + '/'); card = await dy.inner_text('#saved-course')
        await dy.goto(B + '/baby/seoul/?date=2026-12-29'); v2 = await dy.locator('[data-now]:visible').count()
        tc('B47', '나들이 날에만 "지금 먹였어요"가 나오고, 첫 화면이 다음 수유까지 남은 시간을 알려 줌', v1 == 1 and f0.startswith('11:50 먹였어요') and '오늘 코스' in card and '다음 수유까지' in card and v2 == 0, (v1, f0, card, v2))
        for junk in ['{', '{"region":"<img src=x>","feeds":[],"stops":[]}', '{"region":"seoul"}', '[]', 'null']:
            await z.evaluate("j=>localStorage.setItem('wegocan.course',j)", junk); await z.goto(B + '/'); await z.wait_for_timeout(60)
        tc('B48', '저장된 값이 깨져 있어도 첫 화면이 열림', await z.locator('.plan-stop').count() > 0 and not await z.is_visible('#saved-course'))
        await z.evaluate('localStorage.clear()'); bad = []
        q0 = await b.new_page(viewport={'width': 320, 'height': 568})
        for rg in REGIONS:
            for qs in ['', '?gap=120&hours=8', '?at=16:00&last=12:30&gap=120&hours=4', '?at=09:00&last=08:30&gap=150&hours=8']:
                await q0.goto(f'{B}/baby/{rg}/{qs}'); await q0.wait_for_timeout(60)
                o = await q0.evaluate("()=>{const B=(e)=>e.getBoundingClientRect();const f=[...document.querySelectorAll('.day-band-feed b')].map(B);const out=f.filter(r=>r.right>innerWidth||r.left<0).length;let hit=0;f.forEach((a,i)=>f.slice(i+1).forEach(c=>{if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)hit++}));const n=[...document.querySelectorAll('.day-band-names span')].map(B);let nh=0;n.forEach((a,i)=>{if(n[i+1]&&a.right>n[i+1].left)nh++;if(a.width<30||a.left<0||a.right>innerWidth)nh++});return [out,hit,nh]}")
                if o != [0, 0, 0]: bad.append((rg, qs, o))
        await q0.close()
        tc('B49', '가장 좁은 화면(320px)에서도 깃발과 이름이 잘리거나 겹치지 않음: 8개 지역 × 조건 4가지', not bad, bad[:5])

        # ---- 폰을 엎으면 수유 시작
        TILT = "([b,g])=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:b,gamma:g}))"
        async def feedpage(when, url, extra=None):
            c = await b.new_context(viewport={'width': 375, 'height': 667}, has_touch=True, is_mobile=True, reduced_motion='reduce')
            await c.grant_permissions(['accelerometer', 'gyroscope', 'magnetometer'])  # 폰에서 '허용'을 누른 상태
            if extra: await c.add_init_script(extra)
            f = watch(await c.new_page()); await f.clock.install(time=when); await f.goto(B + url); await f.wait_for_selector('#feed-open:not([hidden])'); return f
        async def tilt(f, bt, ms, g=0):
            for _ in range(ms // 100): await f.evaluate(TILT, [bt, g]); await f.clock.run_for(100)
        dstate = lambda f: f.get_attribute('#feed-mode', 'data-state')
        f = await feedpage('2026-12-28T11:52:00+09:00', '/baby/seoul/?date=2026-12-28'); await f.click('#feed-open'); await tilt(f, 15, 500); s0 = await dstate(f)
        await tilt(f, 178, 1500); s1 = await dstate(f); await f.clock.run_for(38 * 60 * 1000); await tilt(f, -177, 500); s2 = await dstate(f); await tilt(f, 30, 1000); s3 = await dstate(f)
        ttl = await f.inner_text('#feed-title'); body = await f.inner_text('#feed-text'); await f.click('#feed-main'); card = await f.locator('.plan-feed-time').first.inner_text(); cnt = await f.locator('.plan-feed--no').count(); u = f.url
        await f.reload(); await f.wait_for_selector('#feed-open:not([hidden])'); card2 = await f.locator('.plan-feed-time').first.inner_text()
        tc('B51', '나들이 날: 엎으면 시작, 들면 끝, 걸린 시간만큼 남은 코스가 바뀌고 주소에도 남음', [s0, s1, s2, s3] == ['ready', 'feeding', 'feeding', 'done'] and ttl.startswith('38분') and '남은 코스를 다시' in body and card.startswith('11:52 먹였어요 · 38분') and card == card2 and 'took=38' in u and cnt == 0, (s0, s1, s2, s3, ttl, body, card, u))
        f = await feedpage('2026-12-28T13:00:00+09:00', '/'); u0 = f.url; c0 = await f.locator('.plan-stop h3').all_inner_texts(); await f.click('#feed-open'); await tilt(f, 178, 1500); await f.clock.run_for(12 * 60 * 1000); await tilt(f, 5, 1000); body = await f.inner_text('#feed-text'); at = await f.input_value('[name=at]'); last = await f.input_value('[name=last]'); d = await f.input_value('#plan-date')
        await f.click('#feed-sub'); undone = c0 == await f.locator('.plan-stop h3').all_inner_texts() and await f.input_value('[name=at]') == '10:00' and f.url == u0
        tc('B52', '낮에 처음 온 사람: 방금 먹인 시각부터 세어 지금 나가는 코스를 짜고, 되돌리기가 됨', '지금 나가면' in body and last == '13:00' and at == '13:45' and d == '2026-12-28' and undone, (body, at, last, d, undone))
        f = await feedpage('2026-12-28T22:00:00+09:00', '/'); await f.click('#feed-open'); await f.click('#feed-main'); await f.clock.run_for(5000); await f.click('#feed-main'); body = await f.inner_text('#feed-text'); t = await f.inner_text('#feed-title')
        tc('B53', '밤에 단추로 해 보기: 연습이라고 밝히고 오류가 없음', '나들이할 시간이 아니라서' in body and '1분 안 되게' in t, (t, body))
        f = await feedpage('2026-12-28T11:52:00+09:00', '/baby/seoul/?date=2026-12-28'); await f.click('#feed-open'); await tilt(f, 178, 1500); await f.clock.run_for(10 * 60 * 1000); await f.reload(); await f.wait_for_selector('#feed-open.is-feeding'); lb = await f.inner_text('#feed-open'); await f.clock.run_for(5 * 60 * 1000); await f.click('#feed-open'); tm = await f.inner_text('#feed-time'); await f.click('#feed-main'); t = await f.inner_text('#feed-title')
        await f.click('#feed-main'); gone = await f.evaluate("localStorage.getItem('wegocan.feeding')")
        tc('B54', '수유 중에 화면이 꺼지거나 새로고침해도 시간이 이어짐', '수유 중' in lb and tm.startswith('15:') and t.startswith('15분') and gone is None, (lb, tm, t, gone))
        f = await feedpage('2026-12-28T11:52:00+09:00', '/baby/seoul/', "window.DeviceOrientationEvent=class extends Event{static requestPermission(){return Promise.resolve('denied')}}"); await f.click('#feed-open'); await f.wait_for_timeout(100); deny = await f.inner_text('#feed-sensor'); await f.keyboard.press('Escape'); await f.wait_for_timeout(50); foc = await f.evaluate('document.activeElement.id'); opened = await f.evaluate("document.querySelector('#feed-mode').open")
        f2 = await feedpage('2026-12-28T11:52:00+09:00', '/baby/seoul/', "delete window.DeviceOrientationEvent"); await f2.click('#feed-open'); await f2.wait_for_timeout(100); nos = await f2.inner_text('#feed-sensor')
        tc('B55', '센서를 허락하지 않거나 없어도 단추로 쓸 수 있다고 알리고, Esc로 닫으면 제자리로', '허락하지 않아' in deny and '기기에서는' in nos and foc == 'feed-open' and not opened, (deny, nos, foc))
        f = await feedpage('2026-12-28T11:52:00+09:00', '/'); await f.click('#feed-open'); r1 = await f.evaluate("()=>{const d=document.querySelector('#feed-mode');return [d.scrollHeight<=innerHeight,d.getBoundingClientRect().width===innerWidth,[...d.querySelectorAll('button')].every(b=>b.getBoundingClientRect().bottom<=innerHeight)]}")
        if AXE:
            await f.add_script_tag(path=AXE); v = await f.evaluate("axe.run(document.querySelector('#feed-mode'),{runOnly:['wcag2a','wcag2aa','wcag21aa']}).then(r=>r.violations.map(v=>v.id))")
        else: v = []
        tc('B56', '수유 모드가 작은 화면에 다 들어오고 접근성 문제가 없음', r1 == [True, True, True] and not v, (r1, v))
        # ---- 느림·실패·끊김
        c9 = await b.new_context(viewport={'width': 375, 'height': 667}); e = await c9.new_page(); await e.route('**/plan.js', lambda r: r.abort()); await e.goto(B + '/'); await e.wait_for_timeout(300); m1 = await e.inner_text('#load-notice'); still_ = await e.locator('.plan-stop').count()
        e2 = await c9.new_page(); await e2.clock.install(); await e2.route('**/baby.js', lambda r: None); await e2.goto(B + '/', wait_until='commit'); await e2.wait_for_selector('#load-notice', state='attached'); await e2.clock.run_for(4500); m2 = await e2.inner_text('#load-notice')
        e3 = await c9.new_page(); await e3.goto(B + '/'); await e3.wait_for_timeout(300); m3 = await e3.is_visible('#load-notice'); await c9.set_offline(True); await e3.wait_for_timeout(100); m4 = await e3.inner_text('#load-notice'); await e3.click('#plan-ics'); await e3.wait_for_timeout(200); m5 = await e3.inner_text('#plan-feedback'); await c9.set_offline(False); await e3.wait_for_timeout(100); m6 = await e3.is_visible('#load-notice')
        tc('B57', '첫 화면: 파일을 못 받거나, 늦거나, 인터넷이 끊기면 알리고 예시 코스는 남음', '불러오지 못했어요' in m1 and '다시 불러오기' in m1 and still_ > 0 and '느려요' in m2 and not m3 and '끊겼어요' in m4 and '끊겨' in m5 and not m6, (m1, m2, m3, m4, m5, m6))
        e4 = await c9.new_page(); await e4.route('**/api/alarm*', lambda r: r.fulfill(status=500, body='x')); await e4.goto(B + '/baby/busan/'); await e4.wait_for_timeout(200); await e4.click('#plan-ics'); await e4.wait_for_timeout(200); m7 = await e4.inner_text('#plan-feedback'); ks = await e4.evaluate('BABY.places.map(p=>p.k).slice(0,20).join(",")')
        await e4.goto(B + '/baby/jeju/'); n_ = await e4.evaluate("BABY.places.map(p=>p.k).join(',')"); await e4.goto(B + '/baby/jeju/?no=' + urllib.parse.quote(n_)); await e4.wait_for_timeout(150); m8 = await e4.inner_text('#plan-result')
        tc('B58', '달력 서버가 실패하면 알림, 결과가 비면 이유와 되돌리는 방법을 알림', '만들지 못했어요' in m7 and '되돌리거나' in m8 and await e4.is_visible('#plan-reset'), (m7, m8[:120]))
        # ---- 안 될 때 페이지: 적힌 문구가 실제 화면에 그대로 뜨는지
        h = await c9.new_page(); await h.goto(B + '/help/'); rows = await h.evaluate("[...document.querySelectorAll('.help-list li')].map(l=>[l.querySelector('.notice-banner').textContent,l.querySelector('a').getAttribute('href')])"); bad = []
        for says, href in rows:
            await h.goto(B + href); await h.wait_for_timeout(400)
            if 'calendar' in href: await h.click('#plan-ics'); await h.wait_for_timeout(500); got = await h.inner_text('#plan-feedback')
            elif 'empty' in href: got = (await h.inner_text('#plan-title')) + '. ' + (await h.inner_text('#plan-result .page-lead'))
            else: got = await h.inner_text('#load-notice') if await h.is_visible('#load-notice') else ''
            if says not in got: bad.append((href, got[:80]))
        await h.goto(B + '/baby/seoul/?try=empty'); await h.click('text=처음 코스 보기'); await h.wait_for_timeout(300); back = await h.locator('.plan-stop').count()
        await h.goto(B + '/?try=fail'); await h.click('#load-retry'); await h.wait_for_timeout(400); gone = not await h.is_visible('#load-notice')
        tc('B59', '"안 될 때"에 적은 안내 5가지가 실제 화면에 그대로 뜨고, 되돌리는 단추가 듣는다', len(rows) == 5 and not bad and back > 0 and gone, (len(rows), bad, back, gone))

        # ---- 키보드·동작 줄이기·접근성
        k = watch(await ctx.new_page()); await k.goto(B + '/roll/'); await k.focus('.ai-tab[aria-selected=true]'); a1 = await T(k); await k.keyboard.press('ArrowRight'); a2 = await T(k)
        tc('B24', 'AI 탭을 방향키로 바꿈', a1 != a2 and await k.evaluate("document.activeElement.getAttribute('aria-selected')") == 'true')
        c5 = await b.new_context(reduced_motion='reduce', viewport={'width': 375, 'height': 667}); r5 = watch(await c5.new_page()); await r5.goto(B + '/roll/'); await r5.click('#btn-roll'); await r5.wait_for_timeout(100)
        tc('B25', '동작 줄이기: 애니메이션 없이 바로 결과', await r5.is_visible('#sticky-actions-wrap'))
        small = await k.evaluate("[...document.querySelectorAll('button,.question-chip,.site-nav a')].filter(e=>e.offsetParent&&!e.closest('[hidden]')).map(e=>[e.textContent.trim().slice(0,14),Math.round(e.getBoundingClientRect().height),Math.round(e.getBoundingClientRect().width)]).filter(x=>x[1]<24||x[2]<24)")
        tc('B26', '누르는 곳 최소 24px', not small, small[:5])
        if AXE:
            out = {}
            for path in ['/', '/roll/', '/roll/?view=result', '/q/', f'/q/{slugs[0]}/', first, '/facts/', '/about/', '/help/', '/baby/', '/baby/seoul/', '/baby/jeju/?at=16:00&last=09:30&gap=120&hours=4']:
                await k.goto(B + path); await k.wait_for_timeout(300); await k.add_script_tag(path=AXE)
                for v in await k.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']}).then(r=>r.violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes[0].html.slice(0,140),(v.nodes[0].any[0]||{}).message]))"): out.setdefault(v[0], []).append((path, *v[1:]))
            tc('B27', '접근성 자동 검사(WCAG 2.1 AA) 위반 없음', not out, json.dumps(out, ensure_ascii=False)[:1500])
        tc('B28', '전체 과정에서 콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    f = [r for r in R if not r[2]]; print(f'\n{len(R) - len(f)}/{len(R)} 통과'); sys.exit(1 if f else 0)
asyncio.run(main())
