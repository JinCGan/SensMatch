"""Steam/Codex end-to-end checks. No real credentials or personal data in fixtures."""
import argparse
import json
import subprocess
import sys
from pathlib import Path
from urllib import request, error

ROOT=Path(__file__).resolve().parents[1]
TEMP=Path.home()/'AppData/Local/Temp'
args=argparse.ArgumentParser(description=__doc__)
args.add_argument('--modules',type=Path,default=TEMP/'sensmatch-checks-py')
args.add_argument('--channel',default='msedge')
args.add_argument('--local',action='store_true',help='Read real local Steam manifests without sending them anywhere.')
args.add_argument('--axe',type=Path,default=TEMP/'sensmatch-checks-js/node_modules/axe-core/axe.min.js')
opts=args.parse_args()
sys.path.insert(0,str(opts.modules))
from playwright.sync_api import sync_playwright

HTML=(ROOT/'SensMatch.html').as_uri()
FIXTURE={'response':{'games':[
    {'appid':730,'name':'Counter-Strike 2'},
    {'appid':440,'name':'Team Fortress 2','playtime_forever':120},
    {'appid':123456,'name':'Test <b>TPS</b>','tagids':[3814]},
    {'appid':123459,'name':'Non-shooter','tagids':[1774]},
    {'appid':123450,'name':'No tags'},
]}}
DATA=dict(game='Team Fortress 2',appid=440,model='linear',yaw=0.022,
          yawSource='https://example.org/yaw',axis='h43',fov=75,fovMin=75,fovMax=90,
          fovStep=None,fovSource='https://example.org/fov',sensSource='',
          note='测试数据，非实际检索结果。')
KEY='a'*32
ID='76561197960265729'
STORE="JSON.parse(localStorage.getItem('sensmatch.local.1'))"


def layout(page,label):
    for width in (320,390,768,1280):
        page.set_viewport_size({'width':width,'height':820})
        assert page.evaluate("""() => [document.documentElement,...document.querySelectorAll('#modalBody,#steamItems')].every(n=>n.scrollWidth<=n.clientWidth+1)"""), (label,width)
    if opts.axe.is_file():
        if not page.evaluate("!!window.axe"):
            page.evaluate('(function(){'+opts.axe.read_text(encoding='utf8')+'})()')
        issues=page.evaluate("""async () => (await axe.run(document.querySelector('#modal'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes[0].target])""")
        assert not issues,(label,issues)
    page.locator('#modal').screenshot(path=str(ROOT/'qa'/('test-'+label+'.png')))


def exercise(browser):
    page=browser.new_page()
    page.set_default_timeout(5500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    click=page.click
    page.goto(HTML)
    click('#steam')
    assert not page.locator('#scanLocal').count()
    page.set_input_files('#steamFiles',{'name':'owned.json','mimeType':'application/json','buffer':json.dumps(FIXTURE).encode()})
    page.wait_for_selector('[data-app="440"]')
    assert page.locator('.steamItem input:checked').count()==3
    assert page.locator('.steamItem b').count()==0
    click('[data-app="123459"]')
    click('[data-app="123456"]')
    click('#openTargets')
    assert page.locator('.gameOption').count()==13
    page.fill('#search','440')
    click('.gameOption')
    assert page.is_disabled('#lookup')
    assert page.input_value('#calSens')==page.input_value('#calFov')==''
    page.fill('#calSens','1.25')
    page.fill('#calCm','41.56')
    page.select_option('#calAxis','h43')
    page.fill('#calFov','90')
    click('#applyCal')
    assert 'Team Fortress 2' in page.inner_text('#bGame')
    page.reload()
    assert page.evaluate(STORE+'.custom[0].steamId')==440
    click('#batch')
    assert page.locator('tbody tr').count()==12
    assert '1 款待校准' in page.inner_text('#batchPending')
    click('#close')
    click('#steam')
    click('#disconnect')
    assert page.evaluate(STORE+'.steam===undefined')
    assert page.evaluate(STORE+'.custom.length')==1
    assert 'Team Fortress 2' in page.inner_text('#bGame')
    page.close()
    assert not errors,errors
    print('PASS offline JSON, manual overrides, pending -> measured -> saved, reload and disconnect')


def simulate(browser):
    page=browser.new_page()
    page.set_default_timeout(6000)
    calls=[]
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    def respond(route):
        payload=route.request.post_data_json
        action=payload['action']
        calls.append(action)
        data=None
        if action=='openClient': data={'opened':True}
        if action=='platformGames':
            data={'names':['Apex Legends™','Battlefield V','Fortnite'] if payload['platform']=='epic' else ['Apex 英雄','战地5','Battlefield 1']}
        if action=='accountStatus': data={'state':'empty'}
        if action=='activeId': data={'steamid':ID}
        if action=='resolveId':
            assert payload['slug']=='Demo_123' and payload['key']==KEY
            data={'steamid':ID}
        if action=='owned':
            assert payload['key']==KEY and payload['steamid']==ID and payload['remember']
            data={**FIXTURE['response'],'account':{'state':'saved','ending':ID[-4:]},'saveFailed':False}
        if action=='catalog':
            assert payload['ids']==[123450] and 'key' not in payload
            data={'games':[{'appid':123450,'tagids':[1663]}]}
        if action=='lookup':
            assert set(payload)=={'action','game','appid','token'}
            if payload['appid'] is None:
                route.fulfill(json={'ok':False,'error':'模拟网络错误'},headers={'Access-Control-Allow-Origin':'null'})
                return
            assert payload['game']==DATA['game'] and payload['appid']==440
            data=DATA
        route.fulfill(json={'ok':True,'data':data},headers={'Access-Control-Allow-Origin':'null'})
    page.route('http://127.0.0.1:45678/**',respond)
    page.goto(HTML+'#sm=45678.'+'a1'*32)
    click=page.click
    click('#steam')
    click('[data-source="account"]')
    click('#steamGuide summary')
    assert page.locator('#steamGuide a').count()==2
    layout(page,'steam-guide')
    click('#steamGuide summary')
    click('#detectSteam')
    page.wait_for_selector('#steamId:enabled')
    assert page.input_value('#steamId')==ID
    page.fill('#steamId','https://steamcommunity.com/id/Demo_123/')
    page.fill('#steamKey',KEY)
    click('#resolveSteam')
    page.wait_for_selector('#steamId:enabled')
    assert page.input_value('#steamId')==ID and page.input_value('#steamKey')==KEY
    click('#syncOwned')
    page.wait_for_selector('[data-app="123450"]:checked')
    assert not page.locator('#steamKey,#steamId').count()
    assert ID[-4:] in page.inner_text('#steamAccount')
    stored=page.evaluate('JSON.stringify(localStorage)')
    assert all(x not in stored for x in [KEY,ID,'Non-shooter','playtime_forever','a1'*32])
    assert page.locator('.steamItem input:checked').count()==4
    summary=page.locator('#steamSummary').inner_text()
    assert '已选 4' in summary and '3 款待校准' in summary
    layout(page,'steam')
    click('#openTargets')
    layout(page,'targets')
    page.fill('#search','440')
    click('.gameOption')
    assert 'lookup' not in calls
    page.fill('#calSens','2')
    page.fill('#calCm','25')
    click('#lookup')
    page.wait_for_selector('#useLookup')
    assert page.input_value('#calYaw')==''
    layout(page,'sources')
    click('#useLookup')
    assert page.input_value('#calCm')=='25' and page.input_value('#calYaw')==''
    assert page.input_value('#calFov')=='75' and page.input_value('#calAxis')=='h43'
    assert not page.is_checked('#allowFov')
    page.keyboard.press('Escape')
    click('#bGame')
    page.fill('#search','440')
    click('.gameOption')
    click('#lookup')
    click('#useLookup')
    assert page.input_value('#calYaw')=='0.022'
    page.fill('#calSens','2')
    click('#applyCal')
    assert page.evaluate(STORE+'.custom[0].sources.length')==2
    click('#calibrate')
    page.fill('#customName','Test')
    click('#lookup')
    page.wait_for_selector('#lookupResult .warn')
    assert '网络错误' in page.inner_text('#lookupResult')
    assert 'catalog' in calls and calls.count('owned')==1
    click('#close')
    click('#steam')
    click('[data-provider="epic"]')
    layout(page,'epic')
    click('#launchClient')
    page.wait_for_selector('#scanClient:enabled')
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.wait_for_selector('#clientItems input:checked')
    assert page.locator('#clientItems input:checked').count()==3
    click('[data-provider="ea"]')
    click('#scanClient')
    page.wait_for_selector('#clientItems input:checked')
    click('#clientManual summary')
    page.fill('#clientNames','Battlefield V Definitive Edition\nTeam Fortress 2')
    click('#appendClient')
    layout(page,'ea')
    click('#openTargets')
    page.fill('#search','Apex')
    assert page.locator('.gameOption').count()==1
    assert 'Epic / EA' in page.inner_text('.gameOption')
    page.fill('#search','战地5')
    assert page.locator('.gameOption').count()==1
    click('.gameOption')
    assert 'Epic / EA' in page.inner_text('.lookupGame')
    assert 'undefined' not in page.inner_text('#modalBody')
    page.fill('#calSens','1')
    page.fill('#calCm','40')
    page.select_option('#calAxis','horizontal')
    page.fill('#calFov','90')
    click('#applyCal')
    page.reload()
    click('#steam')
    click('[data-provider="epic"]')
    click('#removeClient')
    click('#openTargets')
    page.fill('#search','战地5')
    assert page.locator('.gameOption').count()==1
    assert '待校准' not in page.inner_text('.gameOption')
    page.fill('#search','Team Fortress')
    assert page.locator('.gameOption').count()==1
    assert 'Steam / EA' in page.inner_text('.gameOption')
    print('PASS Epic and EA flow, merged presets, calibration, persisted identities and independent disconnect')
    assert not errors,errors
    page.close()
    print('PASS simulated account, tag lookup, review, offline error, sensitive fields and layout')


def account_flow(page,endpoint):
    # The native test host only accepts synthetic logins against a mock library
    # and writes to a new temp directory. Account detection stays on loopback.
    click=page.click
    click('#steam')
    click('[data-source="account"]')
    click('#detectSteam')
    page.wait_for_selector('#steamId:enabled')
    detected=page.input_value('#steamId')
    if detected:
        assert len(detected)==17 and detected.isdigit()
        print('PASS local detection returned a 17-digit ID')
    else:
        assert page.is_visible('#steamStatus.warn')
        print('PASS no active client, manual lookup fallback')
    page.fill('#steamId','https://steamcommunity.com/profiles/'+ID+'/')
    page.fill('#steamKey',KEY)
    assert page.is_checked('#rememberSteam')
    click('#syncOwned')
    page.wait_for_selector('#syncSaved:enabled')
    assert ID[-4:] in page.inner_text('#steamAccount')
    assert page.locator('#steamKey').count()==0
    page.reload()
    click('#steam')
    page.wait_for_selector('#syncSaved:enabled')
    with page.expect_request(lambda r:r.url==endpoint and r.post_data_json['action']=='savedOwned') as sync:
        click('#syncSaved')
    assert set(sync.value.post_data_json)=={'token','action'}
    page.wait_for_selector('#syncSaved:enabled')
    assert '已更新' in page.inner_text('#steamStatus')
    assert page.locator('[data-app="440"]:checked').count()==1
    click('#editAccount')
    page.fill('#steamId','76561197960265730')
    page.fill('#steamKey','b'*32)
    click('#syncOwned')
    page.wait_for_selector('#steamStatus.warn')
    assert page.input_value('#steamKey')==''
    click('#cancelEdit')
    assert ID[-4:] in page.inner_text('#steamAccount')
    click('#editAccount')
    page.fill('#steamId','76561197960265730')
    page.fill('#steamKey','d'*32)
    page.uncheck('#rememberSteam')
    click('#syncOwned')
    page.wait_for_selector('#syncSaved:enabled')
    assert ID[-4:] in page.inner_text('#steamAccount')
    click('#editAccount')
    page.fill('#steamId','76561197960265730')
    page.fill('#steamKey','d'*32)
    click('#syncOwned')
    page.wait_for_selector('#syncSaved:enabled')
    assert '5730' in page.inner_text('#steamAccount')
    stored=page.evaluate('JSON.stringify([localStorage,sessionStorage,history.state])')
    assert not any(s in stored for s in [ID,'76561197960265730',KEY,'d'*32])
    click('#forgetAccount')
    click('#keepAccount')
    click('#forgetAccount')
    click('#confirmForget')
    page.wait_for_selector('#steamId:enabled')
    assert page.locator('[data-app="440"]:checked').count()==1
    page.reload()
    click('#steam')
    page.wait_for_selector('#steamId:enabled')
    assert page.input_value('#steamId')==page.input_value('#steamKey')==''
    print('PASS Windows account save, reload, keyless request, failed edit, one-time login, replace and forget')


def live(browser):
    with subprocess.Popen([str(ROOT/'dist/checks.exe'),'--bridge'],stdout=subprocess.PIPE,text=True) as app:
        try:
            fragment=app.stdout.readline().strip()
            assert fragment.startswith('#sm=')
            port,token=fragment[4:].split('.')
            endpoint='http://127.0.0.1:'+port+'/sensmatch/'
            opener=request.build_opener(request.ProxyHandler({}))
            for origin,cap in [('null','invalid'),('https://example.org',token)]:
                req=request.Request(endpoint,data=json.dumps(dict(token=cap,action='ping')).encode(),
                                    headers={'Origin':origin,'Content-Type':'text/plain'})
                try:
                    opener.open(req,timeout=4)
                    raise AssertionError('Untrusted request accepted')
                except error.HTTPError as e:
                    assert e.code==403
            page=browser.new_page()
            page.set_default_timeout(8000)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda r:errors.append('unexpected HTTP') if r.url.startswith('http') and r.url!=endpoint else None)
            page.goto(HTML+fragment)
            assert not page.evaluate('location.hash')
            page.click('#steam')
            page.click('#scanLocal')
            page.wait_for_selector("#steamStatus.warn,#steamStatus:has-text('已读取')")
            assert not page.is_visible('#steamStatus.warn'),page.inner_text('#steamStatus')
            count=page.locator('.steamItem input:checked').count()
            assert count>0
            print('PASS native file launch, origin/session validation, local scan, selected',count)
            with page.expect_response(lambda r:r.url==endpoint and r.request.post_data_json['action']=='installed'):
                page.reload()
            page.click('#steam')
            page.wait_for_selector('#scanLocal:enabled')
            assert page.locator('.steamItem input:checked').count()==count
            page.click('#openTargets')
            assert 'Steam' in page.locator('.gameOption').first.inner_text()
            images=page.locator('img[data-steam-icon]')
            assert images.evaluate_all("async els=>Promise.all(els.map(el=>el.decode())).then(()=>els.every(el=>el.naturalWidth>0))")
            assert 'data:image' not in page.evaluate('JSON.stringify(localStorage)')
            print('PASS transient Steam icon decode, count',images.count())
            page.click('#close')
            account_flow(page,endpoint)
            page.close()
            assert not errors,errors
            app.wait(timeout=12)
            print('PASS auto-refresh, only loopback traffic, bridge exit')
        finally:
            if app.poll() is None: app.terminate()


with sync_playwright() as p:
    browser=p.chromium.launch(channel=opts.channel,headless=True)
    try:
        if opts.local: live(browser)
        exercise(browser)
        simulate(browser)
    finally:
        browser.close()
