"""Offline application checks, using an isolated temporary browser profile."""
import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
args = argparse.ArgumentParser()
args.add_argument('--html', type=Path, default=ROOT / 'SensMatch.html')
args.add_argument('--channel', default='msedge')
args.add_argument('--modules', type=Path, default=Path.home() / 'AppData/Local/Temp/sensmatch-checks-py')
opts = args.parse_args()
sys.path.insert(0, str(opts.modules))
from playwright.sync_api import sync_playwright


def verify(browser):
    page = browser.new_page(offline=True, viewport={'width': 1224, 'height': 795})
    page.set_default_timeout(3000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    # Avoid changing the user's system clipboard.
    page.add_init_script("Object.defineProperty(navigator, 'clipboard', {value: {writeText: async t => { window.copied = t; }}})")
    page.goto(opts.html.absolute().as_uri())
    click = page.click
    fill = page.fill
    value = page.input_value
    text = page.inner_text
    sens = lambda: text('.numbers > div:first-child strong')

    def choose(k, query):
        click('#'+k+'Game')
        fill('#search', query)
        page.locator('.gameOption').first.click()

    def snap(name):
        page.screenshot(path=str(ROOT / 'qa' / (name + '.png')), full_page=True)

    def check_logos(selector, expected):
        logos = page.locator(selector)
        assert logos.count() == len(expected), selector
        loaded = logos.evaluate_all("""async images => Promise.all(images.map(async img => {
            await img.decode();
            return [img.dataset.logo, img.naturalWidth, img.naturalHeight, img.src.startsWith('data:image/')];
        }))""")
        assert [x[0] for x in loaded] == expected, loaded
        assert all(w == h and w >= 96 and inline for _,w,h,inline in loaded), loaded

    try:
        keys = ['cs2','val','apex','ow','delta','r6','cod','pubg','pubg','fn','mr']
        check_logos('.pickGame img', keys[:2])
        snap('preview')
        click('#bGame')
        check_logos('.gameOption img', keys)
        snap('game-picker')
        fill('#search','APX')
        check_logos('.gameOption img',['apex'])
        click('#close')
        for i,key in enumerate(keys):
            click('#bGame')
            page.locator('.gameOption').nth(i).click()
            check_logos('#bGame img',[key])
        click('#reset')
        print('PASS offline logos for 11 presets, 10 games, picker, switch and abbreviation search')
        assert sens() == '0.393'
        assert '41.55' in text('.summary')
        assert page.is_disabled('#bRatio')
        click('#copySens')
        assert page.evaluate('window.copied') == '0.393'
        click('#copy')
        assert '无畏契约' in page.evaluate('window.copied')
        fill('#aDpi', '1600')
        assert value('#bDpi') == '1600'
        click('#linkDpi')
        fill('#bDpi', '800')
        assert sens() == '0.786'
        fill('#aSens', '')
        assert page.is_disabled('#copy') and page.is_disabled('#batch')
        assert page.locator('.numbers').count() == 0
        fill('#aSens', '1.25')
        click('#center')
        center = float(sens())
        click('#screen')
        page.focus('#portion')
        page.keyboard.press('End')
        assert text('#portionText') == '100%'
        assert center < float(sens()) < 0.786
        click('#reset')
        choose('b', 'apex')
        assert value('#bFov') == '90'
        click('#auto')
        fill('#bFov', '120')
        assert page.is_disabled('#save')
        fill('#bFov', '110')
        page.select_option('#bStep', '0.01')
        assert sens() == '1.25'
        click('#swap')
        assert value('#aFov') == '110' and value('#aSens') == '1.25'
        assert 'Apex' in text('#aGame')
        print('PASS modes, DPI, invalid input, copy payload, auto/manual FOV, swap')
        click('#save')
        fill('#profileName', '<b>保存测试</b>')
        click('#confirmSave')
        page.reload()
        assert 'Apex' in text('#aGame')
        click('#reset')
        click('#profiles')
        assert '<b>保存测试</b>' in text('#modalBody')
        click('[data-load]')
        assert value('#aFov') == '110'
        click('#profiles')
        click('[data-delete]')
        click('[data-delete]')
        assert page.locator('[data-load]').count() == 0
        click('#close')
        click('#reset')
        click('#batch')
        assert page.locator('tbody tr').count() == 11
        check_logos('tbody img', keys)
        snap('all-games')
        click('#copyAll')
        assert len(page.evaluate('window.copied').splitlines()) == 13
        page.locator('tbody button', has_text='三角洲').click()
        assert float(value('#bMdc')) == 1.33
        initial = float(sens())
        fill('#bHs', '2')
        assert abs(float(sens()) - initial / 2) <= 0.011
        choose('a', '绝地求生 · FPP')
        fill('#aSens', '50')
        assert '22.86' in text('.summary')
        click('#more')
        assert '中心微调' in text('#modalBody')
        page.keyboard.press('Escape')
        print('PASS restore, escape user text, delete, batch, Delta, PUBG, details')
        click('#reset')
        click('#calibrate')
        fill('#customName', '半圈测试')
        fill('#calSens', '1.25')
        fill('#calAngle', '180')
        fill('#calCm', '20.78181818')
        click('#limits summary')
        click('#allowFov')
        snap('calibration')
        click('#applyCal')
        assert page.locator('#bGame .customBadge').count() == 1
        assert '半圈测试' in text('#bGame')
        assert float(sens()) == 1.25
        assert value('#bFov') == '106'
        page.reload()
        assert page.locator('#bGame .customBadge').count() == 1
        assert '半圈测试' in text('#bGame')
        click('#aGame')
        click('#create')
        click('#manualYaw')
        fill('#customName', '系数测试')
        fill('#calYaw', '0.07')
        fill('#calSens', '0.35')
        click('#measureView')
        fill('#calEdge', '25')
        assert '超出' in text('#calMessage')
        fill('#calEdge', '6')
        assert '92.6' in text('#calMessage')
        click('#applyCal')
        assert value('#aFov') == '92.6'
        assert '系数测试' in text('#aGame')
        assert abs(float(sens())-0.35*0.07/0.022) < 0.00051
        click('#help')
        click('#explain')
        assert '换算原理' in text('#modalTitle')
        click('#close')
        click('#reset')
        click('#profiles')
        assert page.locator('[data-remove]').count() == 2
        for _ in range(2):
            page.locator('[data-remove]').first.click()
            page.locator('[data-remove]').first.click()
        assert page.locator('[data-remove]').count() == 0
        click('#close')
        print('PASS distance calibration, direct yaw, custom profiles, help')
        for width in [320, 375, 620, 768, 941, 1024, 1240, 1440]:
            page.set_viewport_size({'width': width, 'height': 790})
            for mode in ['turn','screen']:
                click('#'+mode)
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width,mode)
        assert not errors, errors
        print('PASS 8 widths, 0 external requests, 0 console errors')
    except Exception:
        snap('interaction-failure')
        print('Errors:', errors, 'Modal:', text('#modalTitle') if page.is_visible('#modal') else '-')
        raise
    finally:
        page.close()


if __name__ == '__main__':
    (ROOT / 'qa').mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=opts.channel, headless=True)
        verify(browser)
        browser.close()
