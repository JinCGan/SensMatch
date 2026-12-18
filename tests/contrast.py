"""Extract actual text and icon pairs instead of permutations of unrelated CSS tokens."""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path.home() / 'AppData/Local/Temp/sensmatch-checks-py'))
from playwright.sync_api import sync_playwright

EXTRACT = r"""
() => {
    const ctx = document.createElement("canvas").getContext('2d');
    function color(value) {
        ctx.clearRect(0,0,1,1);
        ctx.fillStyle=value;
        ctx.fillRect(0,0,1,1);
        return '#'+Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3), v=>v.toString(16).padStart(2,'0')).join('');
    }
    const rows=[];
    const tree = document.querySelector('dialog[open]') || document.body;
    for (const el of tree.querySelectorAll('*')) {
        if (!el.getClientRects().length || getComputedStyle(el).visibility==='hidden') continue;
        const ui = el.matches('svg.icon');
        const text = [...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
        if (!ui && !text && !el.matches('input[type=number],input[type=text],input[type=search],select')) continue;
        if(el.matches('style,script,option')) continue;
        const foreground = getComputedStyle(el).color;
        let bg=el;
        while(bg && getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)') bg=bg.parentElement;
        if(!bg) throw Error('unresolved background');
        const name = n=>n.id||n.getAttribute('class')||n.tagName;
        rows.push({fg:color(foreground),bg:color(getComputedStyle(bg).backgroundColor),
            fg_name:name(el),bg_name:name(bg),role:ui?'ui':'body'});
    }
    return rows;
}
"""
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,channel='msedge')
    page=browser.new_page(offline=True)
    page.goto((ROOT/'SensMatch.html').as_uri())
    unique={}
    for trigger in [None,'#steam','#bGame','#aGame','#calibrate','#batch','#save','#help','#more','#profiles']:
        if trigger:
            page.click(trigger)
        for pair in page.evaluate(EXTRACT):
            unique.setdefault((pair['fg'],pair['bg'],pair['role']),pair)
        if trigger:
            page.keyboard.press('Escape')
    browser.close()
(ROOT/'qa/pairs.json').write_text(json.dumps({'pairs':list(unique.values())},ensure_ascii=False,indent=2),encoding='utf8')
print(len(unique),'unique rendered pairs')
