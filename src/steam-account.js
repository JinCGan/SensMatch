'use strict';

// Keep SteamID64 as text. The 17-digit identifier is outside the range of
// integers JavaScript can safely represent as a Number.
function steamIdentity(input) {
  const text=String(input??'').trim();
  const profile=/^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(profiles|id)\/([a-zA-Z0-9_-]{1,64})\/?(?:[?#].*)?$/i.exec(text);
  if(profile?.[1].toLowerCase()==='id') return {slug:profile[2]};
  const steamid=profile?.[2] || text;
  if(!/^\d{17}$/.test(steamid) || steamid<'76561197960265729' || steamid>'76561202255233023') return null;
  return {steamid};
}
if(typeof module!=='undefined') module.exports={steamIdentity};

function mountAccount(panel) {
  panel.innerHTML='<div id="steamAccount"><p role="status">正在检查本机保存的账号…</p></div>';
  const host=$('steamAccount');
  let account={state:'empty'};
  const current=()=>host.isConnected && $('modal').open;
  const requestId=async (identity,key)=>{
    if(identity.steamid) return identity.steamid;
    const {steamid}=await desktop.request('resolveId',{slug:identity.slug,key});
    if(!steamIdentity(steamid)?.steamid) throw new Error('Steam 未返回有效的 17 位 ID。');
    return steamid;
  };
  function draw(edit=false) {
    if(!current()) return;
    const saved=account.state==='saved', broken=account.state==='unreadable';
    if(!edit && (saved || broken)) {
      host.innerHTML=`<div class="accountCard">
        <div class="sectionHead"><h3>${saved?'SteamID ···· '+esc(account.ending):'无法读取已保存的凭据'}</h3>
          <span class="${saved?'good':'warn'}">${saved?icon('lock')+' 本机已保存':'请重新添加'}</span></div>
        <p>${saved?'凭据已为当前 Windows 用户加密保存。点击同步时才会联网读取账号游戏和缺失标签。':'此记录可能来自其他 Windows 用户或已损坏。请重新输入，或删除本机记录。'}</p>
        ${saved?`<button class="secondary wide" id="syncSaved">${icon('link')}同步已保存的账号</button>`:''}
        <div class="accountActions">
          <button id="editAccount">${saved?'更换账号或密钥':'重新添加'}</button>
          <button id="forgetAccount">${icon('trash')}忘记凭据</button>
        </div>
        <div id="forgetChoice" hidden>
          <p>删除此 Windows 用户保存的 SteamID 和 API Key？此操作会保留当前游戏列表和校准方案。</p>
          <div class="accountActions"><button id="keepAccount">取消</button><button id="confirmForget" class="warn">确认删除凭据</button></div>
        </div>
      </div>`;
      if(saved) $('syncSaved').onclick=()=>sync(true);
      $('editAccount').onclick=()=>{statusSteam(''); draw(true); $('steamId').focus();};
      $('forgetAccount').onclick=()=>{ $('forgetChoice').hidden=false; $('keepAccount').focus(); };
      $('keepAccount').onclick=()=>{ $('forgetChoice').hidden=true; $('forgetAccount').focus(); };
      $('confirmForget').onclick=()=>runSteam(async()=>{
        account=await desktop.request('forgetAccount');
        draw();
        statusSteam('已删除本机凭据。当前游戏列表和校准方案仍保留。');
      });
    } else {
      host.innerHTML=`
        <p class="accountHint">向 Steam 查询账号游戏及缺失标签。仅在点击解析或同步后联网。</p>
        <div class="idHead"><label for="steamId">SteamID64 或个人主页链接</label>
          <button id="detectSteam">${icon('target')}读取本机 ID</button></div>
        <input id="steamId" type="text" maxlength="320" spellcheck="false" autocomplete="off" placeholder="17 位数字或 steamcommunity.com/…">
        <details id="steamGuide">
          <summary>SteamID 查询向导</summary>
          <ol>
            <li>电脑上已登录 Steam 时，点「读取本机 ID」即可填入当前账号编号。</li>
            <li>也可以打开 <a href="https://store.steampowered.com/account/" target="_blank" rel="noopener noreferrer">Steam 账户明细</a>，在账号名称下复制 17 位 SteamID，粘贴到上方。</li>
            <li>还可以粘贴 Steam 个人主页链接。<code>/profiles/</code> 地址在本机提取编号，<code>/id/</code> 自定义网址需填入下方密钥后联网解析。</li>
          </ol>
          <a href="https://help.steampowered.com/zh-cn/faqs/view/2816-BE67-5B69-0FEC" target="_blank" rel="noopener noreferrer">查看 Steam 官方说明</a>
        </details>
        <div id="resolveBar" hidden><button id="resolveSteam">${icon('link')}解析自定义网址</button><small>同步时也会自动解析</small></div>
        <div class="idHead"><label for="steamKey">个人 Web API Key</label>
          <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noopener noreferrer">前往 Steam 获取</a></div>
        <input id="steamKey" type="password" autocomplete="off" spellcheck="false" maxlength="64" placeholder="32 位密钥，请勿输入 Steam 密码">
        <label class="checkbox remember"><input id="rememberSteam" type="checkbox" checked>在此电脑记住 SteamID 和 API Key</label>
        <small id="rememberInfo"></small>
        <button class="secondary wide" id="syncOwned">${icon('link')}${saved?'同步并替换凭据':'联网同步账号游戏'}</button>
        ${edit?'<button class="wide" id="cancelEdit">取消更换</button>':''}`;
      const id=$('steamId'),key=$('steamKey');
      function rememberText() {
        const remember=$('rememberSteam').checked;
        $('rememberInfo').textContent=remember
          ? '成功同步后由 Windows 加密保存，下次免填。共用电脑可取消勾选。'
          : '仅本次使用。'+(saved?'原来保存的账号不会被替换。':'本机不会保存凭据。');
        $('syncOwned').innerHTML=icon('link')+(remember?(saved?'同步并替换凭据':'保存并同步账号游戏'):'仅本次同步');
      }
      rememberText();
      $('rememberSteam').onchange=rememberText;
      if(edit) $('cancelEdit').onclick=()=>{ key.value=''; statusSteam(''); draw(); };
      id.oninput=()=>{
        $('resolveBar').hidden=!steamIdentity(id.value)?.slug;
        statusSteam('');
      };
      id.onchange=()=>{
        const identity=steamIdentity(id.value);
        if(identity?.steamid) id.value=identity.steamid;
      };
      $('detectSteam').onclick=()=>runSteam(async()=>{
        statusSteam('正在读取本机 Steam 活跃账号编号…');
        const {steamid}=await desktop.request('activeId');
        if(!current()) return;
        id.value=steamid;
        id.oninput();
        statusSteam('已填入本机账号编号，请核对后继续。');
      });
      $('resolveSteam').onclick=()=>{
        const identity=steamIdentity(id.value);
        if(!identity?.slug) return;
        if(!checkKey(key)) return;
        runSteam(async()=>{
          statusSteam('正在向 Steam 查询此主页的编号…');
          const steamid=await requestId(identity,key.value.trim());
          if(!current()) return;
          id.value=steamid;
          id.oninput();
          statusSteam('已解析 SteamID，请核对后再同步。');
        });
      };
      $('syncOwned').onclick=()=>sync(false);
    }
    steamControls();
  }
  function checkKey(key) {
    if(/^[0-9a-f]{32}$/i.test(key.value.trim())) return true;
    key.value='';
    key.focus();
    statusSteam('请填写 32 位个人 Web API Key。请勿输入 Steam 密码。',true);
    return false;
  }
  function sync(reuse) {
    let identity,key,remember;
    if(!reuse) {
      identity=steamIdentity($('steamId').value);
      if(!identity) {
        $('steamGuide').open=true;
        $('steamId').focus();
        return statusSteam('请填写有效的 17 位 SteamID64 或 Steam 个人主页链接。',true);
      }
      if(!checkKey($('steamKey'))) return;
      key=$('steamKey').value.trim();
      remember=$('rememberSteam').checked;
      $('steamKey').value='';
    }
    runSteam(async()=>{
      statusSteam(identity?.slug?'正在解析主页并同步账号游戏…':'正在从 Steam 读取账号游戏…');
      let response;
      if(reuse) response=await desktop.request('savedOwned');
      else {
        const steamid=await requestId(identity,key);
        if(!current()) return;
        response=await desktop.request('owned',{steamid,key,remember});
        key='';
      }
      const entries=steam.normalize(response.games);
      if(!entries.length) throw new Error('Steam 没有返回可用的游戏。');
      rememberIcons(response.games);
      saveInventory(entries,'account');
      account=response.account;
      if(current()) {
        draw();
        panel.querySelector('.replaceHint')?.remove();
      }
      const message=response.saveFailed?'游戏已同步，但凭据未能保存。请检查 Windows 用户目录权限。'
        : !reuse && !remember?'已完成一次性同步，未更改本机凭据。':'账号游戏列表已更新。';
      statusSteam(message,!!response.saveFailed);
      if(!catalogStop && missingTags().length) {
        await fillTags();
        statusSteam(message+' '+steamMessage,!!response.saveFailed || steamWarning);
      }
    });
  }
  async function load() {
    try {
      account=await desktop.request('accountStatus');
      draw();
    } catch(err) {
      if(!current()) return;
      host.innerHTML=`<p class="warn">${esc(err.message)}</p><button class="secondary wide" id="retryAccount">重试</button>`;
      $('retryAccount').onclick=load;
    }
  }
  load();
}
