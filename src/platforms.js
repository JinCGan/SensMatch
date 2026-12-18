'use strict';

const providers={
  steam:{name:'Steam'},
  epic:{name:'Epic Games',client:'Epic Games Launcher',login:'https://www.epicgames.com/id/login'},
  ea:{name:'EA',client:'EA app',login:'https://myaccount.ea.com/'}
};
function platformTabs(which) {
  return `<div class="segments providers" role="group" aria-label="游戏平台">
    ${Object.entries(providers).map(([id,p])=>`<button data-provider="${id}" aria-pressed="${which===id}">${p.name}</button>`).join('')}
  </div>`;
}
function connectTabs(which) {
  for(const tab of document.querySelectorAll('[data-provider]')) tab.onclick=()=>{
    if(steamBusy || tab.dataset.provider===which) return;
    $('modal').onclose?.();
    if(tab.dataset.provider==='steam') showSteam();
    else platformPanel(tab.dataset.provider);
  };
}
const platformCache={};
function platformPanel(id) {
  const p=providers[id];
  let snapshot=db.platforms?.[id] || {selected:[],added:[],excluded:[]};
  let names=platformCache[id] || snapshot.selected;
  let busy=false, waiting=false, disposed=false;
  openModal('账号与游戏库',`
    ${platformTabs(id)}
    <div id="clientArea">
      <h3>${p.name} 账号</h3>
      <p>在 ${p.client} 中登录，返回这里自动扫描本机安装记录。SensMatch 不接收账号密码，也不会获取云端完整游戏库。</p>
      <div class="clientButtons">
        <button id="launchClient" class="secondary" ${desktop?'':'disabled'}>${icon('link')}登录 ${p.name}</button>
        <button id="scanClient" class="secondary" ${desktop?'':'disabled'}>${icon('folder')}扫描已安装游戏</button>
      </div>
      <a id="visitClient" href="${p.login}" target="_blank" rel="noopener noreferrer">前往 ${p.name} 官网登录 ↗</a>
      <p class="clientNote">${desktop?'已登录客户端可直接扫描。网页登录不会同步本机清单。':'扫描需双击 SensMatch.exe，当前可手动添加。'}</p>
      <div id="clientFeedback" role="status"></div>
      <details id="clientManual"><summary>补充未安装或未识别的游戏</summary>
        <label for="clientNames">从平台库复制游戏名，每行一款</label>
        <textarea id="clientNames" rows="3" maxlength="16000" placeholder="例如 Apex Legends"></textarea>
        <button id="appendClient" class="secondary wide">添加到目标游戏</button>
      </details>
      <div class="sectionHead"><h3 id="clientCount"></h3><button id="removeClient">断开</button></div>
      <div id="clientItems"></div>
      <small>自动选择已识别的射击游戏，其他游戏可手动勾选。同一游戏的多个平台共用一个目标和校准。断开仅移除此平台列表。</small>
    </div>
    <div class="targetsFooter"><button id="openTargets" class="primary wide">查看目标游戏 ${icon('right')}</button></div>`,'medium');
  const alive=()=>!disposed && $('modal').open && !!$('clientArea');
  const note=(s,warn=false)=>{
    if(!alive()) return;
    $('clientFeedback').textContent=s;
    $('clientFeedback').className=warn?'warn':'good';
  };
  const busyState=flag=>{
    busy=flag;
    for(const el of document.querySelectorAll('#clientArea button,#clientItems input')) el.disabled=flag;
    if(!desktop) $('launchClient').disabled=$('scanClient').disabled=true;
  };
  function entries() {
    const list=new Map();
    for(const name of [...names,...snapshot.added]) {
      const key=steam.identity({name});
      if(!list.has(key)) list.set(key,name);
    }
    return [...list.values()];
  }
  function save() {
    db.platforms??={};
    db.platforms[id]=snapshot;
    refreshSteamLabel();
    persist();
  }
  const count=()=>{
    $('clientCount').textContent='已选 '+snapshot.selected.length+' 款 · 合并后共 '+allSelected().length+' 款';
    $('removeClient').hidden=!db.platforms?.[id];
  };
  function list() {
    count();
    const selected=new Set(snapshot.selected.map(name=>steam.identity({name})));
    const rows=entries();
    $('clientItems').innerHTML=rows.map((name,i)=>`<label class="steamItem"><input type="checkbox" data-idx="${i}" ${selected.has(steam.identity({name}))?'checked':''}>
      <span>${esc(name)}</span><small>${steam.shooter(name)?'FPS / TPS':'手动'}</small></label>`).join('');
    $('clientItems').onchange=e=>{
      const name=rows[e.target.dataset.idx], key=steam.identity({name});
      if(!name || busy)return;
      snapshot.selected=snapshot.selected.filter(n=>steam.identity({name:n})!==key);
      snapshot.excluded=snapshot.excluded.filter(n=>n!==key);
      if(e.target.checked) snapshot.selected.push(name);
      else snapshot.excluded.push(key);
      save();
      count();
    };
  }
  async function scan() {
    if(!alive() || busy)return;
    waiting=false;
    busyState(true);
    note('正在读取安装清单…');
    try {
      const result=await desktop.request('platformGames',{platform:id});
      if(!alive()) return;
      const games=result.names.map(steam.clean).filter(Boolean);
      if(!games.length) return note('未找到可用的本机安装记录。已保留原列表，可以展开下方选项手动添加。',true);
      names=platformCache[id]=games;
      const known=new Set([...snapshot.selected,...snapshot.added,...allSelected()].map(n=>steam.identity(typeof n==='string'?{name:n}:n)));
      snapshot.selected=entries().filter(name=>{
        const key=steam.identity({name});
        return !snapshot.excluded.includes(key) && (steam.shooter(name)||known.has(key));
      });
      save();
      list();
      note('已读取 '+games.length+' 项本机安装记录。');
    } catch(err) { note(err.message,true); }
    finally { if(alive())busyState(false); }
  }
  function onReturn() { if(waiting && alive() && !busy) scan(); }
  window.addEventListener('focus',onReturn);
  function dispose() { disposed=true; window.removeEventListener('focus',onReturn); }
  $('modal').onclose=dispose;
  connectTabs(id);
  $('launchClient').onclick=async()=>{
    busyState(true);
    note('正在启动 '+p.client+'…');
    try {
      await desktop.request('openClient',{platform:id});
      if(!alive())return;
      waiting=true;
      note('请在客户端确认登录，再返回此窗口。若客户端已打开，可直接点「扫描已安装游戏」。');
    } catch(err) {note(err.message,true);}
    finally {if(alive())busyState(false);}
  };
  $('scanClient').onclick=scan;
  $('appendClient').onclick=()=>{
    const input=$('clientNames');
    const fresh=input.value.split(/\r?\n/).map(steam.clean).filter(Boolean);
    if(!fresh.length) return note('请先输入游戏名称。',true);
    const keys=new Set(fresh.map(name=>steam.identity({name})));
    snapshot.added=[...new Set([...snapshot.added,...fresh])];
    snapshot.excluded=snapshot.excluded.filter(k=>!keys.has(k));
    snapshot.selected.forEach(name=>keys.add(steam.identity({name})));
    snapshot.selected=entries().filter(name=>keys.has(steam.identity({name})));
    input.value='';
    $('clientManual').open=false;
    save();
    list();
    note('已添加并合并重复游戏。');
  };
  $('removeClient').onclick=()=>{
    waiting=false;
    delete db.platforms[id];
    delete platformCache[id];
    names=[];
    snapshot={selected:[],added:[],excluded:[]};
    refreshSteamLabel();
    persist();
    list();
    note('已移除此平台的游戏列表，其他平台和已存校准不受影响。');
  };
  $('openTargets').onclick=()=>{dispose();chooseGame('b');};
  list();
}
