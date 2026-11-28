"""Integration test against the deployed API; creates and deletes its own session."""
import json, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
API='https://wdjczwktcqnhvkqvmjia.supabase.co/functions/v1/czynnik-sessions'
def api(action,**kw):
    req=urllib.request.Request(API,json.dumps(dict(action=action,**kw)).encode(),{'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(req,timeout=30))
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
    tc=browser.new_context(); teacher=tc.new_page(); errors=[]
    teacher.on('pageerror',lambda e:errors.append(str(e)))
    teacher.goto('http://localhost:8765')
    teacher.locator('#className').fill('TEST klasa 6a')
    teacher.locator('#createForm button').click()
    teacher.locator('#codeText').wait_for()
    teacher.wait_for_function("document.querySelector('#codeText').textContent.length>0",timeout=30000)
    private=teacher.url; from urllib.parse import parse_qs
    creds=parse_qs(private.split('#')[1]); auth={'id':creds['teacher'][0],'token':creds['token'][0]}
    try:
        link=teacher.locator('#studentLink').input_value()
        assert '#join=' in link and auth['token'] not in link
        assert teacher.locator('#qr svg').count()==1
        # Student context has no teacher browser storage.
        sc=browser.new_context(viewport={'width':390,'height':844}); student=sc.new_page()
        student.on('pageerror',lambda e:errors.append(str(e)))
        student.goto(link);student.locator('#playerName').fill('Uczeń <test>')
        student.locator('#joinForm button').click()
        frame=student.frame_locator('#gameFrame');frame.locator('#factorBtn').wait_for()
        factors=['Aktywność fizyczna','Sen','Trening sportowy','Korzystanie z ekranów','Budowa ciała']
        for i in range(10):
            term=frame.locator('#term').inner_text()
            frame.locator('#factorBtn' if term in factors else '#variableBtn').click()
            frame.locator('#next1').click()
        for idx in [1,0,2,0,1]:
            frame.locator('#options2 button').nth(idx).click();frame.locator('#next2').click()
        frame.locator('#ownVariable').fill('Liczba godzin snu w ciągu nocy')
        for cb in frame.locator('[data-check]').all():cb.check()
        student.locator('#finish').click()
        student.wait_for_function("document.querySelector('#saveStatus').textContent.includes('Wynik wysłany')",timeout=30000)
        r=api('report',**auth);result=r['players'][0]['czynnik_attempts'][0]['result']
        assert result['score']==15 and result['finished'] and len(result['answers'])==15,result
        assert result['ownVariable']=='Liczba godzin snu w ciągu nocy'
        assert all(result['checks'])
        teacher.locator('#refresh').click();teacher.wait_for_function("document.querySelector('#results').textContent.includes('Zakończono')")
        assert teacher.locator('#results').inner_text().count('Uczeń <test>')==1
        teacher.locator('[data-player]').click();assert teacher.locator('#detailBody').inner_text().count('Liczba godzin snu w ciągu nocy')>0
        teacher.locator('#closeDetail').click()
        with teacher.expect_download() as dl:teacher.locator('#export').click()
        csv=open(dl.value.path(),encoding='utf-8-sig').read();assert 'Uczeń <test>' in csv and 'Własna zmienna' in csv
        teacher.emulate_media(media='print');teacher.pdf(path='/tmp/czynnik-report-test.pdf');teacher.emulate_media(media='screen')
        # No teacher credentials => no report, close or delete.
        for action in ['report','close','delete']:
            try:api(action,id=auth['id'],token='wrong-token');raise AssertionError('Access leaked')
            except urllib.error.HTTPError as e:assert e.code==400
        # Replay is a distinct attempt; original game controls still work.
        frame.locator('#restart').click();frame.locator('#factorBtn').click()
        student.wait_for_timeout(1800)
        r=api('report',**auth);assert len(r['players'][0]['czynnik_attempts'])==2
        api('close',**auth,closed=True)
        try:api('join',code=r['code'],name='Blocked');raise AssertionError('Closed join allowed')
        except urllib.error.HTTPError:pass
        assert not errors,errors
        print('PASS: teacher/QR, isolated student, 15 correct answers, stage 3, saved finish, live results, CSV, print/PDF, access isolation, replay, closed session, no JS errors')
    finally:api('delete',**auth)
    browser.close()
