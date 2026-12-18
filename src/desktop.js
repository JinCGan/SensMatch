'use strict';

const desktop=(()=>{
  const fresh=!!location.hash;
  const ticket=location.protocol==='file:' && (location.hash || history.state?.sm || '');
  const match=typeof ticket==='string' && /^#sm=(\d{1,5})\.([a-f0-9]{64})$/.exec(ticket);
  if(!match || Number(match[1])>65535) return null;
  const endpoint='http://127.0.0.1:'+match[1]+'/sensmatch/';
  // Retain refresh support for this history entry. Never persist the session
  // capability with application settings or transmit it as a URL parameter.
  try { history.replaceState({sm:ticket},'',location.href.split('#')[0]); } catch {}
  const encode=(action,args)=>JSON.stringify({...args,action,token:match[2]});
  async function request(action,args={}) {
    let response;
    try {
      const http=await fetch(endpoint,{method:'POST',credentials:'omit',redirect:'error',
        referrerPolicy:'no-referrer',body:encode(action,args),
        signal:AbortSignal.timeout(action==='lookup'?165000:35000)});
      if(!http.ok) throw new Error();
      response=await http.json();
    } catch {
      throw new Error('本机连接中断。请重新双击 SensMatch.exe，若浏览器询问，请允许访问本机网络。');
    }
    if(!response.ok) throw new Error(response.error || '本机服务未返回数据。');
    return response.data;
  }
  const ping=()=>request('ping').catch(()=>{});
  const timer=setInterval(ping,30000);
  async function fitOnLaunch() {
    const hello=await ping();
    if(!fresh || !hello?.windowTag || !/^[0-9a-f]{12}$/.test(hello.windowTag)) return;
    const title=document.title;
    const measure=()=>request('fitWindow',{
      viewportWidth:innerWidth, viewportHeight:innerHeight, scale:devicePixelRatio,
      contentHeight:Math.ceil(document.querySelector('main').getBoundingClientRect().bottom)
    });
    try {
      await document.fonts.ready;
      document.title=title+' [SM-'+hello.windowTag+']';
      // First establish the two-column width, then measure wrapped text and
      // optional game controls after Chromium finishes resizing.
      if(!await measure())return;
      await new Promise(resolve=>setTimeout(resolve,200));
      await measure();
    } finally { document.title=title; }
  }
  fitOnLaunch().catch(()=>{});
  addEventListener('pagehide',event=>{
    if(event.persisted) return;
    clearInterval(timer);
    navigator.sendBeacon(endpoint,encode('close',{}));
  });
  return {request};
})();

// Artwork is transient and comes only from the native Steam cache reader.
const steamArtwork=new Map();
function rememberIcons(items) {
  steamArtwork.clear();
  for(const g of items) if(typeof g.artwork==='string' && /^data:image\/(?:jpeg|x-icon);base64,[a-zA-Z0-9+/=]+$/.test(g.artwork))
    steamArtwork.set(g.appid,g.artwork);
  for(const key of ['a','b']) {
    const game=gameBy(state[key].id);
    if(game?.steamId && $(key+'Game')) $(key+'Game').innerHTML=gameLabel(game)+icon('down');
  }
}
document.addEventListener('error',event=>{
  if(event.target.matches?.('img[data-steam-icon]')) {
    const fallback=document.createElement('span');
    fallback.className='badge customBadge';
    fallback.innerHTML=icon('plus');
    event.target.replaceWith(fallback);
  }
},true);

let steamInventory=null, steamBusy=false, steamMessage='', steamWarning=false;
let steamPage='local', steamFilter='', catalogStop=false;
const sourceNames={local:'本机安装',account:'Steam 账号',file:'文件导入'};
const steamSelected=()=>db.steam?.selected || [];
const allSelected=()=>steam.merge(steamSelected(),db.platforms);
const targetList=()=>steam.targets(allSelected(),[...db.custom,...games]);

function setupLibrary() {
  if(db.steam && (!Array.isArray(db.steam.selected) || !Object.hasOwn(sourceNames,db.steam.source))) delete db.steam;
  steamPage=desktop ? db.steam?.source || 'local' : 'file';
  $('steam').onclick=showSteam;
  refreshSteamLabel();
  if(db.steam?.source==='local' && desktop) scanLocal(true);
}
function refreshSteamLabel() {
  const count=allSelected().length;
  $('steam').querySelector('span').textContent='游戏库'+(count?' · '+count:'');
  $('steam').setAttribute('aria-label',$('steam').querySelector('span').textContent);
  $('steam').title='账号与游戏库 · 已选 '+count+' 款';
  $('steam').classList.toggle('connected',count>0);
}
function saveInventory(entries,source) {
  steamInventory=entries;
  db.steam=steam.snapshot(entries,source,db.steam);
  refreshSteamLabel();
  persist();
}
function statusSteam(message,warn=false) {
  steamMessage=message;
  steamWarning=warn;
  if($('steamStatus')) {
    $('steamStatus').textContent=message;
    $('steamStatus').className=warn?'warn':'';
    $('stopTags').hidden=!steamBusy || !message.startsWith('正在查询标签');
  }
}
function steamControls() {
  if(!$('steamStatus')) return;
  for(const el of document.querySelectorAll('[data-provider],[data-source],#scanLocal,#steamAccount button,#steamAccount input,#readFiles,#fillTags,#disconnect,#steamItems input'))
    el.disabled=steamBusy;
  $('stopTags').hidden=!steamBusy || !steamMessage.startsWith('正在查询标签');
  $('openTargets').disabled=steamBusy;
}
async function runSteam(work,automatic=false) {
  if(steamBusy) return;
  steamBusy=true;
  catalogStop=false;
  steamControls();
  try { await work(); }
  catch(e) {
    statusSteam(e.message+(db.steam?' 已保留上次列表。':''),true);
    if(automatic) notify('Steam 刷新失败，已保留上次列表');
  }
  finally {
    steamBusy=false;
    refreshInventory();
    steamControls();
    if($('steamStatus')) statusSteam(steamMessage,steamWarning);
    if(automatic && $('gameList') && $('openSteam')) {
      const query=$('search').value;
      chooseGame('b');
      $('search').value=query;
      $('search').oninput();
    }
  }
}
function scanLocal(automatic=false) {
  return runSteam(async()=>{
    statusSteam('正在读取 Steam 安装清单与本机标签…');
    const {games,scanned,skipped}=await desktop.request('installed');
    const entries=steam.normalize(games);
    // Reuse labels previously fetched on request when the local store cache
    // remains unavailable. Never request missing tags during auto-refresh.
    const previous=new Map(steamSelected().map(g=>[g.appid,g.type]));
    for(const item of entries) if(!item.tagids.length && previous.has(item.appid)) {
      const type=previous.get(item.appid);
      if(type.includes('FPS')) item.tagids.push(1663);
      if(type.includes('TPS')) item.tagids.push(3814);
    }
    rememberIcons(games);
    saveInventory(entries,'local');
    statusSteam('已读取 '+scanned+' 个库目录，共 '+entries.length+' 款游戏。'+(skipped?'跳过 '+skipped+' 个不可读条目。':'')+'下次启动自动离线刷新。');
  },automatic);
}
function missingTags() {
  return (steamInventory || []).filter(item=>!item.tagids.length && !steam.classify(item));
}
async function fillTags() {
  const missing=missingTags();
  let count=0;
  if(!missing.length) return;
  const total=Math.min(missing.length,1200);
  for(let i=0;i<total;i+=40) {
    if(catalogStop) break;
    statusSteam('正在查询标签 · '+i+' / '+total);
    const batch=missing.slice(i,i+40);
    try {
      const {games}=await desktop.request('catalog',{ids:batch.map(g=>g.appid)});
      const tags=new Map(games.map(item=>[item.appid,item.tagids]));
      for(const item of batch) if(tags.get(item.appid)?.length) {
        item.tagids=tags.get(item.appid);
        count++;
      }
    } catch {
      saveInventory(steamInventory,db.steam.source);
      statusSteam('标签查询暂不可用，已保存取得的结果。其余游戏可手动勾选。',true);
      return;
    }
    if(i+40<total && !catalogStop) await new Promise(resolve=>setTimeout(resolve,450));
  }
  saveInventory(steamInventory,db.steam.source);
  statusSteam((catalogStop?'已停止。':'')+'已补充 '+count+' 款游戏的标签。'+(missingTags().length?'仍有缺项，可重试或手动勾选。':''));
}
function readManifests(files) {
  runSteam(async()=>{
    const raw=[];
    let skipped=0, bytes=0;
    statusSteam('正在本机解析…');
    for(const file of files) {
      if(file.size>12*1024*1024 || (bytes+=file.size)>32*1024*1024) throw new Error('单个文件请小于 12 MB，合计不超过 32 MB。');
      try {
        for(const item of steam.parse(await file.text())) raw.push(item);
      } catch { skipped++; }
    }
    const entries=steam.normalize(raw);
    if(!entries.length) throw new Error('未找到有效的 Steam 游戏名和 AppID，请选择 appmanifest_*.acf 或游戏列表 JSON。');
    rememberIcons([]);
    saveInventory(entries,'file');
    statusSteam('文件读取完成。'+(skipped?'跳过 '+skipped+' 个无效文件。':'')+'未匹配的游戏可手动勾选。');
  });
}

function refreshInventory() {
  if(!$('steamSummary')) return;
  const selected=steamSelected(), count=selected.length;
  $('inventory').hidden=!db.steam;
  if(!db.steam) return;
  const pending=targetList().filter(g=>g.pending && g.steam.platforms.includes('Steam')).length;
  $('steamSummary').textContent=sourceNames[db.steam.source]+' · 已选 '+count+' 款 · '+pending+' 款待校准';
  $('tagNotice').hidden=!desktop || !missingTags().length;
  $('fillTags').textContent='查询缺失标签（'+missingTags().length+'）';
  $('cacheOnly').hidden=!!steamInventory;
  const items=steamInventory || selected;
  const ids=new Set(selected.map(g=>g.appid));
  const query=steamFilter.trim().toLowerCase();
  const visible=items.filter(g=>(g.name+' '+g.appid+' '+(g.type || steam.classify(g))).toLowerCase().includes(query));
  visible.sort((a,b)=>Number(ids.has(b.appid))-Number(ids.has(a.appid)) || a.name.localeCompare(b.name,'zh-CN'));
  const limit=150;
  $('steamItems').innerHTML=visible.slice(0,limit).map(g=>{
    const type=g.type || steam.classify(g) || (g.tagids.length?'其他':'缺标签');
    return `<label class="steamItem"><input type="checkbox" data-app="${g.appid}" ${ids.has(g.appid)?'checked':''} ${steamBusy?'disabled':''}>
      <span>${esc(g.name)}<small> · ${g.appid}</small></span><small>${esc(type)}</small></label>`;
  }).join('') || '<p>没有匹配的游戏。</p>';
  $('itemLimit').textContent=visible.length>limit?'显示前 150 款，用名称或 AppID 搜索其余游戏。':'';
  $('steamItems').onchange=e=>{
    const id=Number(e.target.dataset.app), checked=e.target.checked;
    if(!id || steamBusy) return;
    for(const [key,add] of [['hidden',!checked],['manual',checked]]) {
      const set=new Set(db.steam[key]);
      if(add) set.add(id); else set.delete(id);
      db.steam[key]=[...set];
    }
    if(!steamInventory) {
      // Preserve the last snapshot for rechecking until the dialog is closed.
      const row=items.find(g=>g.appid===id);
      db.steam.selected=checked?[...db.steam.selected,row]:db.steam.selected.filter(g=>g.appid!==id);
      refreshSteamLabel();
      persist();
    } else saveInventory(steamInventory,db.steam.source);
    const left=targetList().filter(g=>g.pending && g.steam.platforms.includes('Steam')).length;
    $('steamSummary').textContent=sourceNames[db.steam.source]+' · 已选 '+steamSelected().length+' 款 · '+left+' 款待校准';
  };
}
function showSteam() {
  openModal('账号与游戏库',`
    ${platformTabs('steam')}
    <div class="segments sources" role="group" aria-label="游戏库来源">
      ${Object.entries(sourceNames).map(([id,label])=>`<button data-source="${id}" aria-pressed="${id===steamPage}">${label}</button>`).join('')}
    </div>
    <div id="sourcePanel"></div>
    <p id="steamStatus" role="status"></p><button class="secondary" hidden id="stopTags">停止查询标签</button>
    <div id="inventory" hidden>
      <div class="sectionHead"><h3 id="steamSummary"></h3><button id="disconnect">断开</button></div>
      <p id="cacheOnly" hidden>当前只显示已选快照。重新读取可查看其他游戏。</p>
      <div id="tagNotice" hidden>
        <button class="secondary" id="fillTags"></button>
        <small>仅将缺少标签的游戏编号发往 Steam。</small>
      </div>
      <input type="search" id="searchSteam" autocomplete="off" placeholder="筛选游戏名称、AppID 或类型" aria-label="筛选库中游戏">
      <div id="steamItems"></div><small id="itemLimit"></small>
      <p>自动勾选 FPS / TPS。可手动增减，已勾选的游戏会排在目标列表前面。断开仅清除游戏列表，已存凭据可在「Steam 账号」中单独删除。</p>
    </div>
    <div class="targetsFooter"><button class="primary wide" id="openTargets">查看目标游戏 ${icon('right')}</button></div>`,'medium');
  connectTabs('steam');
  steamFilter='';
  function drawSource() {
    for(const el of document.querySelectorAll('[data-source]')) {
      el.setAttribute('aria-pressed',String(steamPage===el.dataset.source));
      el.onclick=()=>{
        if(steamPage===el.dataset.source) return;
        steamPage=el.dataset.source;
        statusSteam('');
        drawSource();
      };
    }
    const panel=$('sourcePanel');
    if(!desktop && steamPage!=='file') {
      panel.innerHTML='<p>请双击 SensMatch.exe 使用本机扫描和账号同步。网页单文件支持离线导入游戏清单。</p>';
    } else if(steamPage==='local') {
      panel.innerHTML=`<p>读取这台电脑上各个 Steam 库的安装清单和缓存标签。无需登录，全程离线。连接后每次启动都会重新扫描。</p>
        <button class="secondary wide" id="scanLocal">${icon('folder')}${db.steam?.source==='local'?'重新扫描':'扫描本机 Steam 库'}</button>`;
      $('scanLocal').onclick=()=>scanLocal();
    } else if(steamPage==='account') {
      mountAccount(panel);
    } else {
      panel.innerHTML=`<p>选择 steamapps 目录内的 appmanifest_*.acf，可多选。也支持 GetOwnedGames JSON。只在本机解析游戏名、编号和可用标签。</p>
        <input hidden id="steamFiles" type="file" accept=".acf,.json" multiple>
        <button class="secondary wide" id="readFiles">${icon('folder')}选择清单文件</button>`;
      $('readFiles').onclick=()=>$('steamFiles').click();
      $('steamFiles').onchange=e=>{
        if(e.target.files.length) readManifests([...e.target.files]);
        e.target.value='';
      };
    }
    if(db.steam && db.steam.source!==steamPage)
      panel.insertAdjacentHTML('beforeend','<small class="replaceHint">成功读取后将替换当前列表，已保存的校准和方案不受影响。</small>');
    steamControls();
  }
  drawSource();
  $('searchSteam').oninput=e=>{steamFilter=e.target.value; refreshInventory();};
  $('fillTags').onclick=()=>runSteam(fillTags);
  $('stopTags').onclick=()=>{catalogStop=true; statusSteam('正在停止，等待当前批次结束…');};
  $('openTargets').onclick=()=>chooseGame('b');
  $('disconnect').onclick=()=>{
    steamInventory=null;
    rememberIcons([]);
    delete db.steam;
    persist();
    refreshSteamLabel();
    statusSteam('已断开，已存凭据、校准和方案均保留。');
    drawSource();
    refreshInventory();
  };
  statusSteam(steamMessage,steamWarning);
  refreshInventory();
  $('modal').onclose=()=>{
    catalogStop=true;
    if($('steamKey')) $('steamKey').value='';
    if($('steamId')) $('steamId').value='';
  };
}
