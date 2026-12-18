'use strict';

// Match by AppID. A single Steam title can have multiple camera presets.
const steam = (() => {
  const presets = new Map([
    [730,['cs2']], [1172470,['apex']], [2357570,['ow']], [2507950,['delta']],
    [359550,['r6']], [1938090,['cod']], [578080,['pubg-f','pubg-t']], [2767030,['mr']]
  ]);
  // Offline hints for manifests with no store cache. No sensitivity is inferred.
  const hints = new Map([[440,'FPS'],[220,'FPS'],[550,'FPS'],[553850,'TPS'],[230410,'TPS']]);
  const clean = name => typeof name==='string'
    ? name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,160) : '';
  function parse(text) {
    if (/^\s*["]AppState["]/i.test(text)) {
      const field = key => new RegExp('"'+key+'"\\s*"((?:\\\\.|[^"\\\\])*)"','i').exec(text)?.[1].replace(/\\(["\\])/g,'$1');
      return [{appid:field('appid'),name:field('name')}];
    }
    const json=JSON.parse(text.replace(/^\uFEFF/,''));
    const items=json?.response?.games ?? json?.games ?? json;
    if(!Array.isArray(items)) throw new Error('需要 Steam 游戏清单或 GetOwnedGames JSON');
    return items;
  }
  function normalize(items) {
    const out=new Map();
    for(const item of items) {
      if(!/^[1-9]\d{0,9}$/.test(String(item?.appid))) continue;
      const appid=Number(item.appid), name=clean(item.name);
      if(!name || appid>2147483647) continue;
      const tagids=Array.isArray(item.tagids)?item.tagids.filter(Number.isInteger).slice(0,50):[];
      const old=out.get(appid);
      if(!old || (!old.tagids.length && tagids.length)) out.set(appid,{appid,name,tagids});
    }
    return [...out.values()];
  }
  function classify({appid,tagids=[]}) {
    const fps=tagids.includes(1663), tps=tagids.includes(3814);
    if(appid===578080 || (fps && tps)) return 'FPS / TPS';
    if(presets.has(appid)) return appid===2767030?'TPS':'FPS';
    if(fps || tps) return fps?'FPS':'TPS';
    return hints.get(appid) || '';
  }
  function snapshot(entries,source,previous={}) {
    const hidden=new Set(previous.hidden), manual=new Set(previous.manual);
    const selected=[];
    for(const item of entries) {
      const {appid,name}=item, type=classify(item);
      if(!hidden.has(appid) && (type || manual.has(appid))) {
        selected.push({appid,name,type:type || '手动'});
      }
    }
    return {source,selected,hidden:[...hidden],manual:[...manual]};
  }
  // Strip publisher marks, store suffixes and edition labels, but keep
  // sequel numbers and mode names. Explicit aliases handle localized titles.
  const canonical = text => clean(text).replace(/[™®©]/g,'').normalize('NFKC').toLowerCase()
    .replace(/(?:\s+|[\[(])(?:epic games(?: store)?|ea app|steam|origin|egs)[\])]?\s*$/,'')
    .replace(/\s*[-–:]?\s*(?:standard|deluxe|ultimate|gold|game of the year|definitive|premium|goty) edition$/,'')
    .replace(/[^\p{L}\p{N}]/gu,'');
  const aliases=new Map();
  for(const names of [
    ['cs2','Counter Strike 2','反恐精英2'],['apex','Apex Legends','Apex 英雄','Apex Legends Apex英雄'],
    ['ow','Overwatch 2','Overwatch','守望先锋2'],['delta','Delta Force','三角洲行动'],
    ['r6','Rainbow Six Siege',"Tom Clancy's Rainbow Six Siege","Tom Clancy's Rainbow Six Siege X",'彩虹六号围攻'],
    ['cod','Call of Duty Warzone','使命召唤战区'],['pubg','PUBG Battlegrounds','绝地求生'],
    ['fn','Fortnite','堡垒之夜','Fortnite Battle Royale'],['mr','Marvel Rivals','漫威争锋'],
    ['val','VALORANT','无畏契约'],['battlefield1','战地1'],['battlefieldv','战地5','战地V','Battlefield 5'],
    ['battlefield2042','战地2042'],['titanfall2','泰坦陨落2','泰坦降临2'],['tf2','Team Fortress 2','军团要塞2'],
    ['warframe','星际战甲'],['destiny2','命运2'],['gta5','Grand Theft Auto V','GTA V','侠盗猎车手5']
  ]) for(const name of names) aliases.set(canonical(name),names[0]);
  function identity(g) {
    const known=presets.get(g.appid);
    if(known) return known.length>1?'pubg':known[0];
    const base=canonical(g.name);
    return aliases.get(base) || base || 'appid-'+g.appid;
  }
  function shooter(name) {
    const key=identity({name});
    return /^(cs2|apex|ow|delta|r6|cod|pubg|fn|mr|val|battlefield\w*|titanfall2?|tf2|warframe|destiny2|gta5|battlefrontii|starwarsbattlefront(ii|2)|borderlands\w*|thefinals|farcry\d+|valorant|doom|doometernal|gears\d+|control|alanwake2|deadspace\d*|rainbowsixsiege|roguecompany|warface|paladins|crysis\d*|mass(effects?|effectlegendaryedition)\d*|cyberpunk2077|splitgate|readyornot|escapefromtarkov|insurgencysandstorm|remnant(ii|2)|helldivers2|payday\d+)$/.test(key);
  }
  function merge(selected,platforms={}) {
    const unique=new Map();
    function add(g,platform) {
      const key=identity(g);
      if(!unique.has(key)) unique.set(key,{...g,key,platforms:[],names:[]});
      const entry=unique.get(key);
      if(!entry.platforms.includes(platform)) entry.platforms.push(platform);
      if(!entry.names.includes(g.name)) entry.names.push(g.name);
    }
    for(const g of selected) add(g,'Steam');
    for(const [key,label] of [['epic','Epic'],['ea','EA']])
      for(const name of platforms[key]?.selected || []) if(typeof name==='string' && clean(name))
        add({name:clean(name),type:shooter(name)?'FPS / TPS':'手动'},label);
    return [...unique.values()];
  }
  function targets(selected,available) {
    const rows=[], seen=new Set();
    const gamesById=new Map(available.map(g=>[g.id,g]));
    const calibrated=new Map(available.filter(g=>g.steamId).map(g=>[g.steamId,g]));
    for(const entry of selected) {
      const {appid,name,type}=entry, key=entry.key || identity(entry);
      const ids=presets.get(appid) || (key==='pubg'?['pubg-f','pubg-t']:[key]);
      const matches=ids.map(id=>gamesById.get(id)).filter(Boolean);
      const saved=calibrated.get(appid) || available.find(g=>g.custom &&
        (g.libraryKey===key || identity({appid:g.steamId,name:g.name})===key));
      if(!matches.length && saved) matches.push(saved);
      for(const g of matches) {
        if(!seen.has(g.id)) rows.push({...g,steam:entry});
        seen.add(g.id);
      }
      if(!matches.length) rows.push({id:appid?'steam-'+appid:'library-'+key,name,en:[entry.platforms?.join(' / ')||'Steam',type,appid].filter(Boolean).join(' · '),
        type:'待校准',steam:entry,custom:true,pending:true});
    }
    return rows.concat(available.filter(g=>!seen.has(g.id)));
  }
  return {clean,parse,normalize,classify,snapshot,targets,identity,shooter,merge};
})();
if(typeof module!=='undefined') module.exports=steam;
