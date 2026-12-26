"""화면 리그레션 테스트. 준비: pip install playwright / npm run build / npm run serve
실행: python3 tests/browser/regression.py [주소]   (axe-core 경로는 AXE 환경 변수, 없으면 접근성 검사 생략)
테스트 케이스 설명은 docs/test-cases.md에 있습니다."""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright
B = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173').rstrip('/')
AXE = os.environ.get('AXE')
R = []
def tc(i, name, ok, detail=''):
    R.append((i, name, bool(ok), str(detail))); print(('PASS' if ok else 'FAIL'), i, name, '' if ok else f'-> {detail}', flush=True)
SYM = {'pass': '○ 통과', 'partial': '△ 일부 막힘', 'block': '× 막힘', 'unknown': '? 모름'}
VIEWS = [(320, 568), (360, 780), (375, 667), (390, 844), (430, 932), (768, 1024), (1280, 900)]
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
        await pg.goto(B + '/'); first = await pg.get_attribute('.stop-place-name a', 'href')
        slugs = await pg.evaluate("fetch('/q/').then(r=>r.text()).then(t=>[...new Set([...t.matchAll(/href=\"\\/q\\/([^\"/]+)\\//g)].map(m=>m[1]))])")
        bad = []
        pages = ['/', '/?view=result', '/q/', f'/q/{slugs[0]}/', first, '/facts/', '/about/', '/404.html']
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
            await pg.goto(f'{B}/?q={s}')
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
        await nojs.goto(B + '/'); J = "[...document.querySelectorAll('.stop-item')].map(e=>e.innerText.replace(/\\s+/g,' '))"
        a = [re.sub(r'\s+', ' ', t) for t in await nojs.locator('.stop-item').all_inner_texts()]
        await pg.goto(B + '/'); await pg.wait_for_timeout(300); c2 = await pg.evaluate(J)
        tc('B03', '자바스크립트를 꺼도 같은 코스가 보임(검색 노출)', [x.strip() for x in a] == [x.strip() for x in c2], next(((x, y) for x, y in zip(a, c2) if x.strip() != y.strip()), (len(a), len(c2))))

        # ---- 굴러가기
        await pg.goto(B + '/'); await pg.click('#btn-roll'); await pg.wait_for_timeout(700)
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
        await pg.route('**/data/q/*.json', fake); await pg.goto(B + f'/?q={chip}'); await pg.wait_for_timeout(500)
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
            await pg.goto(f'{B}/?q={q}&party={party}&ai={ai}' + (f'&mode={mode}' if mode else '')); await pg.wait_for_timeout(600)
            await roll(pg); before = (await T(), await pg.locator('.stop-item h3').all_inner_texts())
            await pg.click('#btn-action-share'); await pg.wait_for_timeout(200); t = await clip(); url = t.strip().split('\n')[-1]
            q2 = watch(await ctx.new_page()); await q2.goto(url); await q2.wait_for_timeout(900)
            after = (await T(q2), await q2.locator('.stop-item h3').all_inner_texts())
            top = await q2.evaluate("[Math.round(document.querySelector('.course-toolbar').getBoundingClientRect().top),document.querySelector('#course-summary').getBoundingClientRect().top<innerHeight/2]")
            seen.append((before == after, await q2.is_visible('#sticky-actions-wrap'), top, all(nm in t for nm in before[1]), 'view=result' in url)); await q2.close()
        tc('B09', '공유 링크를 열면 같은 코스의 결과 화면이 요약부터 보임', all(x[0] and x[1] and abs(x[2][0]) < 5 and x[2][1] and x[3] and x[4] for x in seen), seen)
        c3 = await b.new_context(viewport={'width': 375, 'height': 667}); await c3.add_init_script("navigator.share=d=>{window.__s=d;return Promise.reject(new DOMException('x','AbortError'))}")
        s3 = watch(await c3.new_page()); await s3.goto(B + '/?view=result'); await s3.wait_for_timeout(600); await s3.click('#btn-action-share'); d = await s3.evaluate('window.__s')
        tc('B10', '휴대폰 공유 창: 글과 주소를 따로 넘기고, 닫아도 오류 없음', d and '나들이 브리핑' in d['text'] and d['url'].endswith('view=result') and 'http' not in d['text'], d)

        # ---- 다시 묶기·물어보기·달력·복사
        await pg.goto(B + '/?party=wheelchair&view=result'); await pg.wait_for_timeout(600); await pg.click('#btn-action-pass-only'); await pg.wait_for_timeout(300)
        v = await pg.locator('.stop-verdict>span:first-child').all_inner_texts(); names = await pg.locator('.stop-item h3').all_inner_texts()
        await pg.click('#btn-exit-pass-only'); tc('B11', '통과한 곳만 다시 묶기: 모두 통과, 겹침 없음, 원래대로 돌아감', v and set(v) == {'○ 통과'} and len(set(names)) == len(names) and '다시 묶음' not in await T(), (v, names))
        await pg.goto(B + '/?view=result'); await pg.wait_for_timeout(600); await pg.click('#btn-action-ask'); await pg.wait_for_timeout(200)
        ask = await pg.locator('#ask-place-list a[href^="https://map.naver.com/p/search/"]').count(); await pg.click('#btn-copy-script'); await pg.wait_for_timeout(200); t = await clip(); await pg.keyboard.press('Escape')
        tc('B12', '모름인 곳에 물어보기: 지도 링크, 문장 복사, Esc로 닫힘', ask >= 1 and '유모차' in t and not await pg.is_visible('#ask-panel'), (ask, t))
        await pg.goto(B + '/?party=wheelchair'); await pg.wait_for_timeout(300); await pg.locator('[data-ask-copy]').first.click(); await pg.wait_for_timeout(200)
        tc('B13', '카드의 문장 복사는 고른 일행에 맞음', '휠체어로 방문' in await clip())
        await pg.goto(B + '/?view=result'); await pg.wait_for_timeout(600)
        async with pg.expect_download(timeout=5000) as dl: await pg.click('#btn-action-calendar')
        path = await (await dl.value).path(); ics = open(path, encoding='utf-8').read()
        tc('B14', '달력 파일이 열리고 화면은 그대로', 'BEGIN:VEVENT' in ics and 'RRULE:FREQ=WEEKLY' in ics and await pg.is_visible('#sticky-feedback'))
        await pg.goto(B + first); await pg.click('#btn-place-copy-inquiry'); await pg.wait_for_timeout(200)
        tc('B15', '장소 페이지의 문장 복사', await pg.inner_text('#place-copy-feedback') == '복사했어요')
        c4 = await b.new_context(viewport={'width': 375, 'height': 667}); await c4.add_init_script("Object.defineProperty(navigator,'clipboard',{value:undefined});document.execCommand=()=>false")
        s4 = await c4.new_page(); await s4.goto(B + '/?view=result'); await s4.wait_for_timeout(500); await s4.click('#btn-action-ask'); await s4.click('#btn-copy-script'); await s4.wait_for_timeout(200)
        tc('B16', '복사가 막힌 앱에서는 복사했다고 하지 않음', '못했어요' in await s4.inner_text('#ask-copy-feedback'))

        # ---- 느림·실패·순서
        chips = await pg.evaluate("fetch('/').then(r=>r.text()).then(t=>[...t.matchAll(/data-question-slug=\"([^\"]+)/g)].map(m=>m[1]))")
        async def slowfirst(route):
            if chips[1] in route.request.url: await asyncio.sleep(1.5)
            await route.continue_()
        await pg.route('**/data/q/*.json', slowfirst); await pg.goto(B + '/'); await pg.click(f'[data-question-slug="{chips[1]}"]'); await pg.click(f'[data-question-slug="{chips[2]}"]'); await pg.wait_for_timeout(2300)
        tc('B17', '질문을 빠르게 두 번 바꾸면 마지막에 고른 질문이 남음', f'q={chips[2]}' in pg.url and await pg.get_attribute(f'[data-question-slug="{chips[2]}"]', 'aria-pressed') == 'true', pg.url)
        await pg.goto(B + '/'); await pg.click(f'[data-question-slug="{chips[1]}"]'); await pg.click('[data-companion=elder]'); await pg.wait_for_timeout(2000)
        tc('B18', '불러오는 중 일행을 바꾸면 보던 코스가 유지됨', 'q=' not in pg.url and 'party=elder' in pg.url, pg.url)
        await pg.unroute('**/data/q/*.json')
        n0 = len(errs)
        await pg.route('**/data/q/*.json', lambda r: r.abort()); await pg.goto(B + f'/?q={chips[1]}&party=elder&view=result'); await pg.wait_for_timeout(500)
        e1 = await pg.is_visible('#state-error'); keep = f'q={chips[1]}' in pg.url; await pg.unroute('**/data/q/*.json'); await pg.click('#btn-retry-fetch'); await pg.wait_for_timeout(900)
        tc('B19', '연결 실패 → 안내와 다시 시도 → 공유받은 결과 화면까지', e1 and keep and not await pg.is_visible('#state-error') and await pg.is_visible('#sticky-actions-wrap'), (e1, keep, pg.url))
        async def slow(route): await asyncio.sleep(5); await route.continue_()
        await pg.route('**/data/q/*.json', slow); await pg.goto(B + '/'); await pg.click(f'[data-question-slug="{chips[1]}"]'); await pg.wait_for_timeout(4400); s1 = await pg.is_visible('#notice-slow'); await pg.wait_for_timeout(1500)
        tc('B20', '4초 넘게 느리면 안내, 다 오면 사라짐', s1 and not await pg.is_visible('#notice-slow') and f'q={chips[1]}' in pg.url)
        await pg.unroute('**/data/q/*.json')
        await pg.goto(B + '/?q=no-such-question&view=result'); await pg.wait_for_timeout(700)
        tc('B21', '이번 주에 없는 질문 링크: 막다른 화면 대신 안내와 기본 코스', '이번 주 측정에 없어요' in await pg.inner_text('#notice-slow') and await pg.locator('.stop-item').count() > 0 and await pg.is_enabled('#btn-roll'))
        del errs[n0:]  # 일부러 낸 연결 오류
        await pg.goto(B + '/?party=<script>&ai=zzz&mode=pass&q='); await pg.wait_for_timeout(300)
        tc('B22', '이상한 주소 값에도 첫 화면이 열림', await pg.locator('.stop-item').count() > 0)
        await pg.clock.install(time='2027-01-02T00:00:00+09:00') if hasattr(pg, 'clock') else None
        await pg.goto(B + '/'); await pg.clock.run_for(300)
        tc('B23', '갱신이 늦으면 지난 자료라고 알림', await pg.is_visible('#notice-stale') and '아직 받지 못했어요' in await pg.inner_text('#notice-stale'))

        # ---- 키보드·동작 줄이기·접근성
        k = watch(await ctx.new_page()); await k.goto(B + '/'); await k.focus('.ai-tab[aria-selected=true]'); a1 = await T(k); await k.keyboard.press('ArrowRight'); a2 = await T(k)
        tc('B24', 'AI 탭을 방향키로 바꿈', a1 != a2 and await k.evaluate("document.activeElement.getAttribute('aria-selected')") == 'true')
        c5 = await b.new_context(reduced_motion='reduce', viewport={'width': 375, 'height': 667}); r5 = watch(await c5.new_page()); await r5.goto(B + '/'); await r5.click('#btn-roll'); await r5.wait_for_timeout(100)
        tc('B25', '동작 줄이기: 애니메이션 없이 바로 결과', await r5.is_visible('#sticky-actions-wrap'))
        small = await k.evaluate("[...document.querySelectorAll('button,.question-chip,.site-nav a')].filter(e=>e.offsetParent&&!e.closest('[hidden]')).map(e=>[e.textContent.trim().slice(0,14),Math.round(e.getBoundingClientRect().height),Math.round(e.getBoundingClientRect().width)]).filter(x=>x[1]<24||x[2]<24)")
        tc('B26', '누르는 곳 최소 24px', not small, small[:5])
        if AXE:
            out = {}
            for path in ['/', '/?view=result', '/q/', f'/q/{slugs[0]}/', first, '/facts/', '/about/']:
                await k.goto(B + path); await k.wait_for_timeout(300); await k.add_script_tag(path=AXE)
                for v in await k.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']}).then(r=>r.violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes[0].html.slice(0,140),(v.nodes[0].any[0]||{}).message]))"): out.setdefault(v[0], []).append((path, *v[1:]))
            tc('B27', '접근성 자동 검사(WCAG 2.1 AA) 위반 없음', not out, json.dumps(out, ensure_ascii=False)[:1500])
        tc('B28', '전체 과정에서 콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    f = [r for r in R if not r[2]]; print(f'\n{len(R) - len(f)}/{len(R)} 통과'); sys.exit(1 if f else 0)
asyncio.run(main())
