'use strict';

const research = (() => {
  function links(text) {
    if(typeof text!=='string') return [];
    const found=new Set();
    for(const raw of text.split(/\s+/)) {
      if(!/^https:\/\//i.test(raw) || raw.length>1600) continue;
      try {
        const url=new URL(raw);
        if(url.username || url.password || url.port || !/^[\w.-]+\.[a-z]{2,}$/i.test(url.hostname)
           || /\.(?:localhost|local|internal)$/i.test(url.hostname)) continue;
        found.add(url.href);
      } catch {}
      if(found.size>=3) break;
    }
    return [...found];
  }
  const number=(value,min,max)=>Number.isFinite(value) && value>=min && value<=max ? value : null;
  function range(low,high,step,min,max) {
    if(number(low,min,max)===null || number(high,min,max)===null || low>=high) return null;
    return {low,high,step:number(step,1e-6,high-low+1e-10)};
  }
  function review(raw,game,appid) {
    if(!raw || raw.appid!==appid || typeof raw.game!=='string' ||
       raw.game.trim().toLowerCase()!==game.trim().toLowerCase()) {
      throw new Error('查询返回的游戏名称或 AppID 不一致，未采用结果。');
    }
    const sources={yaw:links(raw.yawSource),fov:links(raw.fovSource),sens:links(raw.sensSource)};
    const model=['linear','nonlinear','conflict'].includes(raw.model)?raw.model:'unknown';
    const yaw=model==='linear' && sources.yaw.length ? number(raw.yaw,1e-9,100) : null;
    const axis=sources.fov.length && ['horizontal','vertical','h43','h169'].includes(raw.axis) ? raw.axis : null;
    const view=axis ? range(raw.fovMin,raw.fovMax,raw.fovStep,1,179) : null;
    const fov=axis ? number(raw.fov,view?.low??1,view?.high??179) : null;
    const sens=sources.sens.length ? range(raw.sensMin,raw.sensMax,raw.sensStep,1e-6,10000) : null;
    return {model,yaw,axis,fov,view,sens,sources,note:typeof raw.note==='string'?raw.note.slice(0,400):''};
  }
  return {review,links};
})();
if(typeof module!=='undefined') module.exports=research;
