'use strict';

function evidenceLinks(sources) {
  const urls=research.links(Array.isArray(sources)?sources.join(' '):'');
  return urls.map(url=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(new URL(url).hostname)}</a>`).join(' · ');
}
function lookupPanel(entry) {
  const hint=desktop
    ? '仅发送'+(entry?.appid?'下方游戏名和 AppID':'游戏名')+'给本机 Codex 联网检索，可能消耗账号额度。请勿填写私人信息。'
    : '联网查参数请双击 SensMatch.exe，使用已登录的 Codex CLI。可直接离线测量。';
  return `<div class="lookupBox">
    <div class="lookupLine">
      <button id="lookup" class="secondary" ${desktop?'':'disabled'}>${icon('link')}Codex 联网查询</button>
      <small>${hint}</small>
    </div>
    ${entry?`<small class="lookupGame">${esc(entry.platforms.join(" / "))} · ${entry.appid?entry.appid+" · ":""}${esc(entry.name)}</small>`:''}
    <div id="lookupResult" role="status" aria-live="polite"></div>
  </div>`;
}
function attachLookup(entry,setManual,preview) {
  let busy=false, retired=false, revision=0;
  const button=$('lookup'), output=$('lookupResult'), name=$('customName');
  const touched=new Set(), used=new Set();
  for(const field of $('modalBody').querySelectorAll('input,select')) {
    field.addEventListener('input',()=>{
      touched.add(field.id);
      if(field===name && !entry) {
        revision++;
        output.replaceChildren();
        used.clear();
      }
    });
  }
  const show=(message,warn=false)=>{
    output.innerHTML=`<p class="${warn?'warn':''}">${esc(message)}</p>`;
  };
  function display(data) {
    const {model,yaw,axis,fov,view,sens,sources,note}=data;
    const blocked=model==='conflict' || model==='nonlinear';
    const label={linear:'线性模型候选',nonlinear:'可能为非线性，不能直接使用线性校准',
      conflict:'来源有冲突，暂不采用',unknown:'转速模型待核实'}[model];
    const span=range=>range?range.low+' – '+range.high+' · 步长 '+(range.step??'未知'):'范围未知';
    const line=(title,value,links)=>`<div class="evidence">
      <span>${title}</span><div>${esc(value)}<small>${evidenceLinks(links)}</small></div></div>`;
    const canUse=!blocked && !!(yaw || axis || sens);
    output.innerHTML=`<h3 class="${blocked?'warn':''}">${label}</h3>
      ${line('偏航系数',yaw??'未核实',sources.yaw)}
      ${line('视野参考',axis?axes[axis]+' · '+(fov?fov+'°':'角度未知')+' · '+span(view):'视野基准未核实',sources.fov)}
      ${line('灵敏度',span(sens),sources.sens)}
      <p>${esc(note)}</p>
      <p>联网资料可能有误。请核对来源、菜单单位和当前 FOV，保留实测数据。未知步长沿用下方通用值。</p>
      ${canUse?'<button id="useLookup" class="secondary wide">核对后填入未修改的参数</button>':''}`;
    if(!canUse) return;
    $('useLookup').onclick=()=>{
      const applied=[];
      function put(id,value,group) {
        if(value==null || touched.has(id)) return;
        $(id).value=value;
        touched.add(id);
        applied.push(id);
        for(const link of sources[group]) used.add(link);
      }
      if(yaw && !$('calCm').value && !$('calYaw').value && !touched.has('calYaw')) {
        put('calYaw',yaw,'yaw');
        setManual(true);
      }
      if(axis && !$('measureView').checked && (!touched.has('calAxis') || $('calAxis').value===axis)) {
        if(!touched.has('calFov') || $('calAxis').value===axis || !$('calAxis').value) {
          put('calAxis',axis,'fov');
          put('calFov',fov,'fov');
          if(view && !touched.has('allowFov')) {
            for(const [key,v] of [['Min',view.low],['Max',view.high],['Step',view.step]]) put('fov'+key,v,'fov');
            $('limits').open=true;
            // Do not use a guessed tick to recommend a different FOV.
            if(view.step) {
              $('allowFov').checked=true;
              $('allowFov').onchange();
            }
          }
        }
      }
      if(sens) {
        for(const [key,v] of [['Min',sens.low],['Max',sens.high],['Step',sens.step]]) put('sens'+key,v,'sens');
        $('limits').open=true;
      }
      $('useLookup').replaceWith(document.createTextNode(applied.length
        ? '已填入 '+applied.length+' 项。请核对当前灵敏度、FOV 和菜单步长。'+(view && !view.step?'视野步长未知，请确认后自行启用自动匹配。':'')
        : '没有可补充的空白参数，已保留你的输入。'));
      preview();
    };
  }
  const cancel=()=>{
    if(!busy) return;
    revision++;
    desktop.request('cancel').catch(()=>{});
    show('已取消查询，仍可继续实测。');
    button.disabled=true;
  };
  $('modal').onclose=()=>{ retired=true; cancel(); };
  button.onclick=async()=>{
    if(busy) return cancel();
    const game=entry?.name || steam.clean(name.value), appid=entry?.appid??null;
    if(!game) {
      show('请先填写游戏名称，再查询公开参数。',true);
      name.focus();
      return;
    }
    busy=true;
    name.readOnly=true;
    const ticket=++revision;
    button.textContent='取消查询';
    show('Codex 正在核对公开资料，最长约 150 秒。可继续填写实测值。');
    try {
      const raw=await desktop.request('lookup',{game,appid});
      if(!retired && ticket===revision && button.isConnected) display(research.review(raw,game,appid));
    } catch(err) {
      if(!retired && ticket===revision) show(err.message,true);
    } finally {
      busy=false;
      name.readOnly=false;
      button.innerHTML=icon('link')+'Codex 联网查询';
      button.disabled=false;
    }
  };
  return ()=>[...used];
}
