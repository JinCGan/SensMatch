'use strict';

function openModal(title,html,size='') {
  const dialog=$('modal');
  dialog.onclose=null;
  dialog.className=size;
  $('modalTitle').textContent=title;
  dialog.querySelector(':scope > .targetsFooter')?.remove();
  $('modalBody').innerHTML=html;
  const footer=$('modalBody').querySelector('.targetsFooter');
  if(footer) dialog.append(footer);
  if(!dialog.open) dialog.showModal();
  else $('close').focus();
  $('modalBody').scrollTop=0;
}
function closeModal() { $('modal').close(); }
function pairs(rows) {
  return '<dl>'+rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>';
}
function chooseGame(key) {
  const list=key==='b'?targetList():[...db.custom,...games];
  openModal(key==='a'?'选择参考游戏':'选择目标游戏',`
    ${key==='b'?`<div class="steamPicker"><span>${allSelected().length?'已选 '+allSelected().length+' 款 · 优先显示':'自动补充 FPS / TPS'}</span>
      <button id="openSteam">${icon('library')}游戏库 ${icon('right')}</button></div>`:''}
    <div class="search"><input type="search" id="search" autocomplete="off" aria-label="搜索游戏" placeholder="搜索名称或缩写，如 CS2、PUBG"></div>
    <div id="gameList"></div>
    <button class="secondary wide" id="create">${icon('plus')}实测校准或自定义游戏</button>`);
  if(key==='b') $('openSteam').onclick=showSteam;
  const filter=()=>{
    const query=$('search').value.trim().toLowerCase();
    $('gameList').innerHTML=list.map((g,i)=>{
      if(![g.name,g.en,g.code,g.id,g.type,g.steam?.name,g.steam?.appid,g.steam?.type,g.steam?.platforms?.join(' '),g.steam?.names?.join(' ')].join(' ').toLowerCase().includes(query)) return '';
      return `<button class="gameOption" data-game="${i}" title="${esc(g.name)}">${gameLabel(g.steam && !g.pending?{...g,en:g.steam.platforms.join(' / ')+' · '+g.en}:g)}
        <span class="type">${esc(g.type)}</span>${g.id===state[key].id?icon('check'):''}</button>`;
    }).join('') || '<p>没有找到此游戏，可通过下方按钮添加。</p>';
    for(const el of $('gameList').querySelectorAll('button')) el.onclick=()=>{
      const g=list[el.dataset.game];
      if(g.pending) return calibration(key,g.steam);
      changeGame(key,g.id);
      closeModal();
      $(key+'Game').focus();
    };
  };
  $('search').oninput=filter;
  $('search').onkeydown=e=>{
    if(e.key==='Enter' && !e.isComposing) $('gameList').querySelector('button')?.click();
  };
  filter();
  $('create').onclick=()=>calibration(key);
  $('search').focus();
}
function showGameInfo(g) {
  openModal(g.name,`<p>${esc(g.tip)}</p>`+
    pairs([
      ['游戏模式',g.type],
      ['水平转角（度 / 计数）',g.pubg?'FOV / 18000 × 10^(灵敏度 / 50)':g.delta?'0.01 × 灵敏度 × 水平倍率 × 视野修正':Number(g.yaw.toPrecision(9))+' × 灵敏度'],
      ['灵敏度范围',g.min+' – '+g.max+unit(g)],
      ['菜单步长',g.step+unit(g)],
      ['视角类型',axes[g.axis]],
      ['游戏 FOV',fixed(g)?(g.estimate?'估算 ':'固定 ')+g.fov+'°':g.low+' – '+g.high+'，步长 '+g.tick]
    ])+(g.sources?.length?`<p>校准时参考过 ${g.sources.map(url=>evidenceLinks([url])).join(' · ')}</p>`:'')+`<p>${g.custom?'这是你创建的自定义游戏。':'来自公开资料和社区测量，菜单精度与实际视野可能随版本变化，请以游戏内实测为准。'}</p>`);
}
function showDetails() {
  const r=result,b=getSide('b');
  openModal('换算详情',pairs([
    ['匹配方式',modeName()],
    ['理论灵敏度',Number(r.raw.toPrecision(9))+unit(b.game)],
    ['推荐档位',sensText(b,r)],
    ['最接近的 FOV',fovText(b.game,{target:{setting:r.bestFov}})],
    ['当前目标 FOV',fovText(b.game,r)],
    ['参考转身距离',approx(r.start,4)+' cm/360°'],
    ['理论目标距离',approx(r.ideal,4)+' cm/360°'],
    ['取整后目标距离',approx(r.actual,4)+' cm/360°'],
    ['当前模式行程误差',signed(r.matchError)],
    ['转身行程差',signed(r.turnError)],
    ['中心微调行程差',signed(r.centerError)]
  ])+'<p>正值表示需要多移动鼠标，负值表示需要少移动。误差只反映模型计算与档位取整，不包含实测偏差。</p>');
}
function showAll() {
  const list=games.concat(db.custom), a=getSide('a');
  const pending=targetList().filter(g=>g.pending).length;
  const rows=list.map(g=>{
    const s=sideFor(g,state.b);
    if(g.id===state.b.id) Object.assign(s,{hs:state.b.hs,mdc:state.b.mdc});
    const game=g.delta?{...g,hs:s.hs,mdc:s.mdc}:g;
    const r=engine.solve(a,{...s,game},state.mode,state.portion);
    return {game,s,r,values:[g.name+(g.estimate?' *':''),sensText({...s,game},r),fovText(g,r),approx(r.actual),signed(r.matchError)]};
  });
  const heads=['游戏','灵敏度','FOV','cm/360°','误差'];
  const description=`参考 ${a.game.name} · 目标 ${state.b.dpi} DPI · ${state.b.ratio} · ${modeName()}`;
  openModal('全部游戏',`<p>${esc(description)}</p>
    ${pending?`<button id="batchPending" class="pendingLink">游戏库还有 ${pending} 款待校准，暂未参与换算 ${icon('right')}</button>`:''}
    <div class="tableWrap"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(({game,values,r},i)=>`<tr><td><button class="inline" data-index="${i}">${badge(game)}${esc(values[0])}${icon('right')}</button></td>
    ${values.slice(1).map((v,n)=>`<td class="${n===3 && (r.limited || Math.abs(r.matchError)>1)?'warn':''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p>点游戏名切换目标。统一采用菜单步长与自动视野，锁定画幅的游戏使用其固定比例。星号表示估算预设。三角洲行动未选中时按水平倍率 1、MDC 1.33 计算。</p>
    <button class="primary wide" id="copyAll">${icon('copy')}复制全部结果</button>`,'large');
  if(pending) $('batchPending').onclick=()=>chooseGame('b');
  for(const el of document.querySelectorAll('[data-index]')) el.onclick=()=>{
    state.b=rows[el.dataset.index].s;
    closeModal();
    render();
  };
  $('copyAll').onclick=()=>copyText([description,heads.join('\t'),...rows.map(row=>row.values.join('\t'))].join('\n'));
}
function saveDialog() {
  const name=getSide('a').game.name+' → '+getSide('b').game.name;
  openModal('保存方案',`<label for="profileName">方案名称</label>
    <input id="profileName" type="text" maxlength="80" value="${esc(name)}">
    <p>${esc(modeName())} · ${approx(result.actual)} cm/360° · ${sensText(getSide('b'),result)}</p>
    <button class="primary wide" id="confirmSave">保存到本机</button>`);
  $('profileName').select();
  $('profileName').onkeydown=e=>{if(e.key==='Enter' && !e.isComposing) $('confirmSave').click();};
  $('confirmSave').onclick=()=>{
    db.saved.unshift({name:$('profileName').value.trim() || name, settings:structuredClone(state)});
    closeModal();
    notify(persist()?'方案已保存':'方案暂存于本次会话');
  };
}
function confirmDeletion(button,fn) {
  button.textContent='确认删除';
  button.classList.add('warn');
  button.onclick=fn;
}
function showSaved() {
  openModal('我的方案',`
    ${db.saved.length?db.saved.map(({name,settings:s},i)=>`<div class="listRow">
      <button class="itemText" data-load="${i}"><b>${esc(name)}</b>
      <small>${esc(gameBy(s.a.id).name)} → ${esc(gameBy(s.b.id).name)} · ${esc(s.b.dpi)} DPI · ${modes[s.mode][0]}</small></button>
      <button data-delete="${i}" aria-label="删除方案 ${esc(name)}">${icon('trash')}</button>
    </div>`).join(''):'<p>还没有保存的方案。换算后点击「保存方案」，下次可在此恢复。</p>'}
    ${db.custom.length?'<h3>自定义游戏</h3>'+db.custom.map((g,i)=>`<div class="listRow"><div class="itemText"><b>${esc(g.name)}</b><small>偏航系数 ${Number(g.yaw.toPrecision(8))}</small></div>
      <button data-remove="${i}" aria-label="移除游戏 ${esc(g.name)}">${icon('trash')}</button></div>`).join(''):''}
    <p id="libraryHint" role="status">点击方案名称恢复参数。数据仅保存在当前浏览器及此文件地址下，请固定使用同一个入口。</p>`);
  for(const el of document.querySelectorAll('[data-load]')) el.onclick=()=>{
    state=db.current=structuredClone(db.saved[el.dataset.load].settings);
    closeModal();
    render();
    notify('已载入方案');
  };
  for(const el of document.querySelectorAll('[data-delete]')) el.onclick=()=>confirmDeletion(el,()=>{
    db.saved.splice(+el.dataset.delete,1);
    persist();
    showSaved();
  });
  for(const el of document.querySelectorAll('[data-remove]')) el.onclick=()=>{
    const i=+el.dataset.remove,id=db.custom[i].id;
    if([state,...db.saved.map(x=>x.settings)].some(x=>x.a.id===id||x.b.id===id)) {
      $('libraryHint').textContent='该游戏正在使用。请先切换当前游戏，并移除使用它的已存方案。';
      return;
    }
    confirmDeletion(el,()=>{db.custom.splice(i,1);persist();showSaved();});
  };
}
function calibration(key,entry=null) {
  openModal('实测校准',`<p>在游戏里对准远处固定点，水平转动一圈，量出鼠标移动距离。多圈测量请填总角度和总距离。适用于灵敏度与转速成正比的游戏。</p>
  <div class="row extraFields">
    <div><label for="customName">游戏或模式名称</label><input id="customName" type="text" maxlength="160" value="${esc(entry?.name || '')}" placeholder="例如 我的游戏"></div>
    ${selectBox('applyTo','应用到',key,[['a','参考游戏'],['b','目标游戏']])}
  </div>
  ${lookupPanel(entry)}
  <div class="segments" id="calModes">
    <button id="measure" aria-pressed="true">测量距离</button><button id="manualYaw" aria-pressed="false">已知偏航系数</button>
  </div>
  <div class="row extraFields">
    ${fieldInput('calDpi','测量时的 DPI',state[key].dpi)}
    ${fieldInput('calSens','当前游戏灵敏度',entry?'':1)}
  </div>
  <div id="measuring" class="row extraFields">
    ${fieldInput('calAngle','转动角度',360,{suffix:'°'})}
    ${fieldInput('calCm','鼠标移动距离','',{suffix:'cm'})}
  </div>
  <div id="yawSetting" hidden>${fieldInput('calYaw','偏航系数（灵敏度为 1 时每计数的度数）','')}</div>
  <div class="row extraFields" id="knownFov">
    ${selectBox('calAxis','视野类型',entry?'':'horizontal',[...(entry?[['','请选择基准']]:[]),...Object.entries(axes).filter(([v])=>v!=='apex')])}
    ${fieldInput('calFov','当前游戏 FOV',entry?'':90,{suffix:'°'})}
  </div>
  <label class="checkbox"><input id="measureView" type="checkbox">不知道 FOV，测量当前水平视野</label>
  <div id="edgeGroup" hidden>
    <p>保持相同的 DPI 和灵敏度。将远处地标置于正中心，水平转动视角直到它刚好触及游戏画面左边或右边。量出这段鼠标行程，不含黑边。结果按当前画幅的固定水平视角保存。</p>
    ${fieldInput('calEdge','从中心到单侧边缘的鼠标行程','',{suffix:'cm'})}
  </div>
  <details id="limits">
    <summary>菜单范围与步长</summary>
    <p>初始范围和步长是通用值，请按当前游戏菜单修改。FOV 固定时沿用填写的视野。</p>
    <div class="row bottomFields">
      ${fieldInput('sensMin','灵敏度下限',0.001)}
      ${fieldInput('sensMax','上限',100)}
      ${fieldInput('sensStep','步长',0.001)}
    </div>
    <label class="checkbox" id="allowLabel"><input id="allowFov" type="checkbox">游戏可调 FOV，允许自动匹配</label>
    <div class="row bottomFields" id="fovLimits" hidden>
      ${fieldInput('fovMin','FOV 下限',60)}
      ${fieldInput('fovMax','上限',120)}
      ${fieldInput('fovStep','步长',1)}
    </div>
  </details>
  <p id="calMessage" role="status"></p>
  <button class="primary wide" id="applyCal">保存并应用</button>`,'medium');
  let manual=false;
  const lookupSources=attachLookup(entry,setManual,preview);
  function custom() {
    const val=(id,label,min=0.000001,max=10000)=>engine.number($(id).value,label,min,max);
    const dpi=val('calDpi','DPI',1,200000),sens=val('calSens','灵敏度');
    const yaw=manual?val('calYaw','偏航系数',1e-9,100):engine.calibrate(dpi,sens,$('calCm').value,$('calAngle').value);
    const min=val('sensMin','灵敏度下限'),max=val('sensMax','灵敏度上限',min),step=val('sensStep','灵敏度步长');
    if(sens<min || sens>max || max-min<step-1e-10) throw new Error('请检查菜单范围、步长和当前灵敏度');
    const measured=$('measureView').checked;
    if(!measured && !$('calAxis').value) throw new Error('请选择视野类型，或测量水平视野');
    const fov=measured?engine.measuredFov(dpi,sens,yaw,$('calEdge').value):val('calFov','FOV',1,179);
    const variable=!measured && $('allowFov').checked;
    const low=variable?val('fovMin','视野下限',1,fov):fov;
    const high=variable?val('fovMax','视野上限',fov,179):fov;
    const tick=variable?val('fovStep','视野步长',0.000001,179):1;
    if(variable && high-low<tick-1e-10) throw new Error('视野范围必须至少包含一个步长');
    const name=$('customName').value.trim() || '自定义游戏 '+(db.custom.length+1);
    return {dpi,g:{id:'custom-'+Date.now(),name,en:'自定义 · 线性',type:'自定义',code:'＋',color:'mint',
      custom:true,steamId:entry?.appid,libraryKey:entry?.key,sources:lookupSources(),axis:measured?'horizontal':$('calAxis').value,estimate:measured,fov,low,high,tick,yaw,sens,min,max,step,
      tip:'仅适用于线性灵敏度。加速、倍率或视角行为变化后请重新测量。'}};
  }
  function preview(submit=false) {
    const msg=$('calMessage');
    try {
      const {dpi,g}=custom();
      msg.className='good';
      msg.textContent='偏航系数 '+Number(g.yaw.toPrecision(8))+' · '+approx(engine.cm(g,g.sens,dpi,g.fov))+' cm/360°'+(g.estimate?' · 水平视野约 '+g.fov+'°':'');
      if(submit) {
        if(entry && db.custom.some(x=>(entry.appid && x.steamId===entry.appid)||(entry.key && entry.key===x.libraryKey))) throw new Error('该游戏已有校准，请在目标列表中选择');
        if(db.custom.concat(games).some(x=>x.name===g.name)) throw new Error('该名称已存在，请使用新名称');
        const key=$('applyTo').value;
        db.custom.push(g);
        state[key]=sideFor(g,{ratio:state[key].ratio,dpi});
        if(+state.a.dpi!==+state.b.dpi) state.linked=false;
        closeModal();
        render();
        const ok=persist();
        notify(ok?'已添加并应用自定义游戏':'已应用，当前无法持久保存');
      }
    } catch(err) {
      msg.textContent=err.message;
      msg.className='warn';
      if(submit) $('limits').open=true;
    }
  }
  function setManual(flag) {
    manual=flag;
    $('measuring').hidden=flag;
    $('yawSetting').hidden=!flag;
    $('measure').setAttribute('aria-pressed',String(!flag));
    $('manualYaw').setAttribute('aria-pressed',String(flag));
    $('calMessage').textContent='';
  }
  $('measure').onclick=()=>setManual(false);
  $('manualYaw').onclick=()=>setManual(true);
  $('measureView').onchange=()=>{
    const measured=$('measureView').checked;
    $('knownFov').hidden=$('allowLabel').hidden=measured;
    $('edgeGroup').hidden=!measured;
    $('fovLimits').hidden=measured || !$('allowFov').checked;
    if(measured) $('calEdge').focus();
  };
  $('allowFov').onchange=()=>$('fovLimits').hidden=!$('allowFov').checked;
  for(const el of $('modalBody').querySelectorAll('input,select')) el.oninput=()=>{
    if($(manual?'calYaw':'calCm').value) preview();
    else $('calMessage').textContent='';
  };
  $('applyCal').onclick=()=>preview(true);
}
function helpDialog() {
  openModal('使用说明',`
    <h3>从熟悉的游戏开始</h3>
    <p>选参考游戏，照抄未开镜时的水平灵敏度、DPI、游戏画幅和视野。百分数按显示的数字填，例如 5% 填 5。画面比例按实际渲染区域选择，去掉黑边。</p>
    <h3>选择目标游戏</h3>
    <p>两边默认同步 DPI。点击「同步」后可独立设置。可调视野默认自动匹配，点击「自动」切到手动。固定或估算 FOV 无需填写。按推荐档位在游戏内设置，点击「匹配误差」查看详情。</p>
    <h3>如何选择匹配方式</h3>
    <p>要保持转一圈的距离，选「转身距离」。更在意小范围微调，选「准星中心」。要让移动到画面中某个位置所需的鼠标距离相同，选「屏幕距离」，100% 指从中心到水平边缘。</p>
    <h3>接入游戏平台</h3>
    <p>在「游戏库」切换 Steam、Epic 和 EA。Steam 可同步账号或导入文件，Epic 和 EA 在官方客户端登录后读取本机安装记录。FPS 和 TPS 会自动加入目标列表，你也可以手动勾选。点击「待校准」可测量参数，或在桌面版用 Codex 查询资料，核对后再填入。</p>
    <h3>实测与保存</h3>
    <p>预设是社区近似值。关闭鼠标加速，固定倍率和镜头模式，量一圈复核。第三人称相机偏移、角色技能、动态视野、开镜及非线性加速都可能改变手感。实测校准仅适用于线性灵敏度，PUBG 请用内置指数预设。</p>
    <p>参数与命名方案仅保存在本机。清除浏览器数据或更换入口可能影响读取。本机扫描只读安装记录和缓存，不改动游戏。</p>
    <button class="secondary wide" id="explain">查看换算原理</button>`,'medium');
  $('explain').onclick=methodDialog;
}
function methodDialog() {
  openModal('换算原理',`
    <h3>先匹配水平视野</h3>
    <p>将垂直视野、4:3 或 16:9 基准视野投影到实际画幅。自动模式选择与参考水平视角差最小的可用 FOV。图中蓝色虚线与青绿实线表示两侧视角，半径只用于区分图层。</p>
    <h3>再匹配鼠标行程</h3>
    <p>在线性模型下，每圈厘米数 = 914.4 ÷ (DPI × 灵敏度 × 偏航系数)。PUBG 使用指数模型，三角洲行动还按 FOV、显示器距离系数和水平倍率修正。</p>
    <p>屏幕距离用水平半屏宽度的比例 p 定义。转到该位置需要的角度为 atan(p × tan(水平视角 / 2))。根据两边所需角度的比值缩放转速。准星中心使用 p 趋近 0 的极限。</p>
    <p>理论灵敏度落在两个档位之间时，取行程误差较小的一档。视野不同就无法同时保证所有位置的画面位移与转身距离一致。不同尺寸显示器上，屏幕比例相同也不保证物理长度相同。</p>
    <p>游戏参数来自公开说明与社区测量。点击各游戏卡片右上角查看系数和范围。项目 docs 目录附资料链接。</p>`,'medium');
}
