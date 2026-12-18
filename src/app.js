'use strict';
const STORE = 'sensmatch.local.1';
const ratios = ['16:9','16:10','4:3','5:4','3:2','21:9','43:18','12:5','32:9'].map(x=>[x,x]);
const modes = {
  turn:['转身距离','转动相同角度，鼠标移动相同距离'],
  center:['准星中心','让准星附近的小幅移动更接近'],
  screen:['屏幕距离','从中心到水平边缘的比例']
};
const gameBy = id => games.concat(db.custom).find(g=>g.id===id);
function sideFor(g,previous={}) {
  return {id:g.id,dpi:previous.dpi ?? 800,ratio:g.lockRatio?'16:9':(previous.ratio ?? '16:9'),
    sens:g.sens,fov:g.fov,step:g.step,auto:true,mdc:1.33,hs:1};
}
function defaults() {
  return {a:sideFor(games[0]),b:sideFor(games[1]),mode:'turn',portion:75,linked:true};
}
let db = {current:defaults(),custom:[],saved:[]};
let state = db.current;
let result, timer;
const getSide = key => {
  const input=state[key], g=gameBy(input.id);
  return {...input,game:g.delta?{...g,mdc:input.mdc,hs:input.hs}:g};
};
function persist() {
  try {
    localStorage.setItem(STORE,JSON.stringify(db));
    $('storageError').hidden=true;
    return true;
  } catch {
    $('storageError').hidden=false;
    return false;
  }
}
function notify(message) {
  const toast=$('toast');
  toast.textContent=message;
  toast.hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>toast.hidden=true,2700);
}
async function copyText(content) {
  try {
    await navigator.clipboard.writeText(content);
    notify('已复制到剪贴板');
  } catch {
    const box=document.createElement('textarea');
    box.value=content;
    ($('modal').open?$('modal'):document.body).append(box);
    box.select();
    let ok=false;
    try { ok=document.execCommand('copy'); } catch {}
    box.remove();
    if(ok) notify('已复制到剪贴板');
    else window.prompt('自动复制受限，请按 Ctrl+C 复制',content);
  }
}
const unit = g => g.percent?'%':'';
const modeName = () => modes[state.mode][0]+(state.mode==='screen'?' '+state.portion+'%':'');
const sensText = (s,r) => r.sens.toFixed(Math.max(decimals(s.game.min),decimals(+s.step)))+unit(s.game);
function fovText(g,r) {
  return (g.estimate && fixed(g)?'约 ':'')+r.target.setting+(g.axis==='apex'?'':'°')+(fixed(g)?'（无需调整）':'');
}
function summary() {
  const a=getSide('a'), b=getSide('b'), g=b.game;
  const detail = s=>s.game.delta?'，水平倍率 '+s.hs+'，MDC '+s.mdc:'';
  return [
    `参考 · ${a.game.name} · ${a.dpi} DPI · 灵敏度 ${a.sens}${unit(a.game)} · ${a.ratio} · FOV ${a.fov}${detail(a)}`,
    `目标 · ${g.name} · ${b.dpi} DPI · 灵敏度 ${sensText(b,result)} · ${b.ratio} · FOV ${fovText(g,result)}（${axes[g.axis]}）${detail(b)}`,
    `${modeName()} · ${approx(result.start)} → ${approx(result.actual)} cm/360° · 匹配误差 ${signed(result.matchError)}`,
    `实际水平视野 ${approx(result.ref.h)}° → ${approx(result.target.h)}°`,
    g.tip
  ].join('\n');
}
function changeGame(key,id) {
  state[key]=sideFor(gameBy(id),state[key]);
  if(state.linked) state.b.dpi=state.a.dpi;
  render();
}

function gamePicker(key,g) {
  return `<button class="pickGame" id="${key}Game" aria-haspopup="dialog" aria-describedby="${key}Title">
    ${gameLabel(g)}${icon('down')}
  </button>`;
}
function drawCard(k) {
  const s=getSide(k), g=s.game, source=k==='a', title=source?'参考游戏':'目标游戏';
  const dpiLink=source?'':`<button id="linkDpi" class="mini" aria-pressed="${state.linked}" title="与参考 DPI 同步，点击切换">${icon(state.linked?'link':'unlink')}${state.linked?'同步':'独立'}</button>`;
  const showAuto=!source && !fixed(g);
  const autoBtn=showAuto?`<button id="auto" class="mini" aria-pressed="${s.auto}" title="自动选择与参考游戏水平视野最接近的档位">${s.auto?'自动':'手动'}${icon('swap')}</button>`:'';
  const steps=g.id==='cs2'?[g.step,0.001,0.0001]:g.id==='apex'?[g.step,0.01]:[g.step];
  const precision=steps.map(x=>[x,x+(x===g.step?' · 菜单':' · 手填')]);
  const fields = source ?
    fieldInput('aSens','游戏灵敏度',s.sens,{suffix:unit(g),min:0.000001}) :
    selectBox('bStep','灵敏度步长',s.step,precision,steps.length===1);
  const fovField=fieldInput(k+'Fov',g.axis==='vertical'?'垂直 FOV':'视野 FOV',s.fov,{
    extra:autoBtn,lock:fixed(g) || (!source && s.auto),min:g.low,max:g.high,
    suffix:fixed(g)?(g.estimate?'估算':'固定'):(g.axis==='apex'?'': '°'),title:axes[g.axis]+(fixed(g)?'':' · '+g.low+'–'+g.high)
  });
  $(k+'Card').innerHTML=`
    <div class="sectionHead">
      <h2 id="${k}Title">${icon(source?'cross':'target')}${title}</h2>
      <span class="type">${esc(g.type)}${g.estimate?' · 估算':''}</span>
      <button class="inlineInfo" id="${k}Info" aria-label="查看${title}参数依据" title="查看${title}参数">${icon('info')}</button>
    </div>
    <div class="row topFields">
      ${gamePicker(k,g)}
      ${fieldInput(k+'Dpi','鼠标 DPI',s.dpi,{extra:dpiLink,min:1,max:200000})}
    </div>
    <div class="row bottomFields">
      ${fields}
      ${selectBox(k+'Ratio','画面比例',s.ratio,ratios,!!g.lockRatio)}
      ${fovField}
    </div>
    ${g.delta?`<div class="row extraFields">${fieldInput(k+'Hs','水平倍率',s.hs,{min:0.1,max:6})}${fieldInput(k+'Mdc','显示器距离系数 MDC',s.mdc,{min:0,max:5})}</div>`:''}
    <div class="cardFoot" id="${k}Foot"></div>`;
  $(k+'Game').onclick=()=>chooseGame(k);
  $(k+'Info').onclick=()=>showGameInfo(g);
  for (const name of ['Dpi','Sens','Fov','Hs','Mdc','Ratio','Step']) {
    const el=$(k+name);
    if(!el || el.readOnly || el.disabled) continue;
    const property=name[0].toLowerCase()+name.slice(1);
    el.addEventListener(el.tagName==='SELECT'?'change':'input',()=>{
      state[k][property]=el.value;
      if(name==='Dpi' && state.linked) {
        const other=source?'b':'a';
        state[other].dpi=el.value;
        $(other+'Dpi').value=el.value;
      }
      calculate();
    });
  }
  if(!source) {
    $('linkDpi').onclick=()=>{
      state.linked=!state.linked;
      if(state.linked) state.b.dpi=state.a.dpi;
      render();
      $('linkDpi').focus();
    };
    if(showAuto) $('auto').onclick=()=>{
      if(s.auto && result) state.b.fov=result.target.setting;
      state.b.auto=!s.auto;
      render();
      $(s.auto?'bFov':'auto').focus();
    };
  }
}
function drawOutput(a,b,r) {
  const g=b.game;
  const errorClass=Math.abs(r.matchError)<0.5?'good':'warn';
  const notices=[];
  if(r.limited) notices.push('已到灵敏度'+(r.raw<g.min?'下':'上')+'限，建议调整目标 DPI。');
  if (+b.step<g.step) notices.push('手填精度可能超过菜单支持的位数，请重开设置确认。');
  if (+a.sens<a.game.min || +a.sens>a.game.max) notices.push('参考值超出常用菜单范围，请确认当前设置。');
  if (Math.abs(r.deltaH)>5) notices.push(fixed(g)?'目标视野不可调，画面移动感会有差异。':'视野差较大，请检查画面比例与 FOV。');
  const value=sensText(b,r);
  const fov=r.target.setting;
  $('output').innerHTML=`
    <div class="numbers">
      <div>
        <div class="metricName">游戏灵敏度<button id="copySens" title="复制灵敏度" aria-label="复制灵敏度">${icon('copy')}</button></div>
        <strong class="${value.length>7?'compact':''}">${value}</strong>
      </div>
      <div>
        <div class="metricName">视野 FOV ${fixed(g)?icon('lock'):'<button id="copyFov" title="复制 FOV" aria-label="复制 FOV">'+icon('copy')+'</button>'}</div>
        <strong class="${String(fov).length>6?'compact':''}">${fov}${g.axis==='apex'?'':'<sup>°</sup>'}</strong>
        ${fixed(g)?'<small>'+(g.estimate?'估算':'固定')+'</small>':''}
      </div>
    </div>
    <div class="chartTitle"><span>水平视野对比</span><span>差值 <b>${signed(r.deltaH,'°')}</b></span></div>
    ${radar(r)}
    <div class="summary">
      <div><span>转身距离</span><span class="flow">${approx(r.start)} ${icon('arrow')} <b>${approx(r.actual)}</b> cm/360°</span></div>
      <div><button id="more" class="inline" aria-label="匹配误差，查看详细换算数据">匹配误差 ${icon('info')}</button><b class="${errorClass}">${signed(r.matchError)}</b></div>
    </div>
    ${notices.length?'<p class="warn notice">'+notices.join(' ')+'</p>':''}`;
  $('copySens').onclick=()=>copyText(String(r.sens));
  if($('copyFov')) $('copyFov').onclick=()=>copyText(String(fov));
  $('more').onclick=showDetails;
}
function calculate() {
  const a=getSide('a'),b=getSide('b');
  try {
    result=engine.solve(a,b,state.mode,state.portion);
  } catch(err) {
    result=null;
    $('output').innerHTML=`<div class="empty">${icon('info')}<h3>请检查输入</h3><p>${esc(err.message)}</p></div>`;
    $('aFoot').textContent=a.game.tip;
    $('bFoot').textContent=b.game.tip;
    if(b.auto && !fixed(b.game)) $('bFov').value='';
  }
  for (const id of ['copy','save','swap','batch']) $(id).disabled=!result;
  if(!result) return;
  if(b.auto || fixed(b.game)) $('bFov').value=result.target.setting;
  const show = (k,side,view) => {
    const game=side.game;
    $(k+'Foot').innerHTML=`<span>${icon('eye')}${axes[game.axis]}</span>
      <span>水平 <b>${approx(view.h)}°</b></span><span>垂直 <b>${approx(view.v)}°</b></span>`;
  };
  show('a',a,result.ref);
  show('b',b,result.target);
  drawOutput(a,b,result);
  persist();
}
function render() {
  for(const id of Object.keys(modes)) $(id).setAttribute('aria-pressed',String(id===state.mode));
  $('distanceOptions').hidden=state.mode!=='screen';
  $('portion').value=state.portion;
  $('portionText').value=state.portion+'%';
  $('modeHint').textContent=modes[state.mode][1];
  drawCard('a');
  drawCard('b');
  calculate();
}
function start() {
  try {
    const stored=JSON.parse(localStorage.getItem(STORE));
    if(stored && stored.current && Array.isArray(stored.custom) && Array.isArray(stored.saved)) {
      db=stored;
      state=db.current;
      if(!gameBy(state.a.id) || !gameBy(state.b.id) || !Object.hasOwn(modes,state.mode))
        state=db.current=defaults();
    }
  } catch { $('storageError').hidden=false; }
  for(const el of document.querySelectorAll('[data-icon]'))
    el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));
  $('close').onclick=closeModal;
  $('modal').onclick=e=>{
    const box=$('modal').getBoundingClientRect();
    if(e.target===$('modal') && (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom))
      closeModal();
  };
  for (const id of Object.keys(modes)) $(id).onclick=()=>{state.mode=id; render();};
  $('portion').oninput=e=>{
    state.portion=Number(e.target.value);
    $('portionText').value=state.portion+'%';
    calculate();
  };
  $('swap').onclick=()=>{
    const {a,b}=state;
    state.a={...b,sens:result.sens,fov:result.target.setting};
    state.b={...a,auto:false};
    render();
  };
  $('reset').onclick=()=>{
    state=db.current=defaults();
    render();
    notify('已恢复示例参数，保存的方案不变');
  };
  $('copy').onclick=()=>copyText(summary());
  $('save').onclick=saveDialog;
  $('batch').onclick=showAll;
  $('calibrate').onclick=()=>calibration('b');
  $('profiles').onclick=showSaved;
  $('help').onclick=helpDialog;
  setupLibrary();
  $('method').onclick=methodDialog;
  render();
}
