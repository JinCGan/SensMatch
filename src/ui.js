'use strict';
const $ = id => document.getElementById(id);
const esc = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const paths = {
  library:'M4 4h4v16H4zM10 4h4v16h-4zM16 5l3-1 3 15-3 1z',
  ruler:'M3 15 15 3l6 6L9 21z M6 12l2 2m1-5 3 3m0-6 2 2',
  folder:'M3 19V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z M3 10h18',
  help:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M9 9a3 3 0 1 1 4.4 2.7q-1.4.6-1.4 2 M12 17h.01',
  turn:'M8 6C-2 8 1 17 12 17c12 0 13-10 1-11m3-3-3 3 3 3 M12 14v6',
  focus:'M9 4H5a1 1 0 0 0-1 1v4m11-5h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m11-5v4a1 1 0 0 1-1 1h-4 M8 12h8m-4-4v8',
  screen:'M3 5h18v13H3zM9 21h6m-3-3v3M7 11.5h10m-2.5-2.5 2.5 2.5-2.5 2.5',
  reset:'M4 10a8.3 8.3 0 1 1 1.4 7M4 4v6h6',
  swap:'M7.5 20V4L3 8.5M16.5 4v16l4.5-4.5',
  tune:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11 M8 4v4h4V4zM13 10v4h4v-4zM6 16v4h4v-4z',
  list:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  right:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6',
  copy:'M9 9h11v12H9z M5 16H3V3h12v2',
  bookmark:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v5M12 8h.01',
  close:'M6 6l12 12M6 18 18 6',
  check:'m4 12 5 5L20 6', lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  link:'M10 14l4-4 M14 15l-4 4a4.2 4.2 0 0 1-6-6l4-4 M10 9l4-4a4.2 4.2 0 0 1 6 6l-4 4',
  unlink:'m3 3 18 18M15 4a4 4 0 0 1 6 5l-3 3M9 20a4 4 0 0 1-6-5l3-3M7 17l3-3m4-4 3-3',
  plus:'M12 4v16M4 12h16', trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  arrow:'M3 12h18m-5-5 5 5-5 5',
  mouse:'M5 10V9a7 7 0 0 1 14 0v6a7 7 0 1 1-14 0z M12 6v4',
  eye:'M2 12Q12 -3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M2 12h5m10 0h5M12 2v5m0 10v5 M12 12h.01',
  cross:'M8 4H4v4m12-4h4v4m0 8v4h-4M8 20H4v-4 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
};
function icon(key) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
}
function badge(g) {
  const artwork=steamArtwork.get(g.steamId || g.steam?.appid);
  if (g.custom && artwork) return '<img class="badge" data-steam-icon alt="" src="'+artwork+'">';
  if (g.custom) return '<span class="badge customBadge" aria-hidden="true">'+icon('plus')+'</span>';
  const key = g.pubg ? 'pubg' : g.id;
  return '<img class="badge" src="'+gameIcons[key]+'" data-logo="'+esc(key)+'" alt="">';
}
function gameLabel(g) {
  return `${badge(g)}<span class="gameText"><b>${esc(g.name)}</b><small>${esc(g.en)}</small></span>`;
}
function decimals(n) {
  return n.toFixed(8).replace(/0+$/,'').split('.')[1]?.length || 0;
}
const fixed = g => g.low === g.high;
const approx = (n,d=2) => Math.abs(n)>999999 || (n && Math.abs(n)<0.5*10**-d) ? n.toExponential(2) : n.toFixed(d);
function signed(n,unit='%') {
  if (Math.abs(n)<1e-8) return '0.00'+unit;
  return (n>0?'+':'−')+(Math.abs(n)<0.005?Number(Math.abs(n).toPrecision(2)):approx(Math.abs(n)))+unit;
}
function fieldInput(id,label,value,options={}) {
  const {suffix='',lock=false,extra='',min='',max='',hint='',title=''}=options;
  return `<div class="field">
    <div class="caption"><label for="${id}">${label}</label>${extra}</div>
    <div class="control ${lock?'locked':''}" title="${esc(title)}">
    <input id="${id}" type="number" inputmode="decimal" value="${esc(value)}" step="any" ${lock?'readonly':''} ${min!==''?'min="'+min+'"':''} ${max!==''?'max="'+max+'"':''}>
    ${suffix?'<span>'+suffix+'</span>':''}${lock?icon('lock'):''}</div>
    ${hint?'<small>'+esc(hint)+'</small>':''}</div>`;
}
function selectBox(id,label,value,choices,locked=false) {
  return `<div class="field"><div class="caption"><label for="${id}">${label}</label></div>
    <div class="control pick ${locked?'locked':''}">
    <select id="${id}" ${locked?'disabled':''}>${choices.map(([v,t])=>
      `<option value="${esc(v)}" ${String(value)===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select>
    ${icon(locked?'lock':'down')}</div></div>`;
}

// Polar diagram drawn to scale, angles measured outward from the central ray.
function radar(r) {
  const pos = (angle,radius) => {
    const t=angle*Math.PI/180;
    return [220+radius*Math.sin(t),153-radius*Math.cos(t)].map(n=>n.toFixed(2)).join(' ');
  };
  const arc = (fov,radius) => `M${pos(-fov/2,radius)}A${radius} ${radius} 0 0 1 ${pos(fov/2,radius)}`;
  const cone = (fov,radius) => arc(fov,radius)+'L220 153Z';
  let marks='';
  for (let angle=-90;angle<=90;angle+=2) {
    const major=angle%10===0;
    marks+=`<path d="M${pos(angle,133)}L${pos(angle,major?125:129)}" stroke="${major?'#769098':'#3e565c'}"/>`;
  }
  const blue=r.ref.h, mint=r.target.h;
  const labels=[-90,-60,-30,0,30,60,90].map(a=> {
    const [x,y]=pos(a,145).split(' ');
    return `<span style="left:${x/4.4}%;top:${(+y+1)/1.74}%">${Math.abs(a)}°</span>`;
  }).join('');
  return `<div class="radar">
    <div class="plot">
    <svg viewBox="0 0 440 174" role="img" aria-label="水平视野对比，参考 ${approx(blue)} 度，目标 ${approx(mint)} 度">
      <defs>
        <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#233a44" stroke-opacity=".65"/></pattern>
        <linearGradient id="fan" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#42ecc0" stop-opacity=".27"/><stop offset="1" stop-color="#42ecc0" stop-opacity=".03"/>
        </linearGradient>
      </defs>
      <rect width="440" height="174" fill="url(#grid)"/>
      <g fill="none" stroke="#345057" stroke-width="1">
        <path d="M87 153H353M220 21V153" stroke-dasharray="3 4"/>
        ${[36,70,103,120].map(v=>`<path d="${arc(180,v)}" stroke-opacity=".8"/>`).join('')}
        ${marks}
        <path d="${cone(blue,120)}" stroke="var(--blue)" stroke-width="1.9" stroke-dasharray="5 4" fill="#65a9ff" fill-opacity=".08"/>
        <path d="${cone(mint,106)}" fill="url(#fan)" stroke="var(--mint)" stroke-width="2"/>
        <path d="M220 48V153" stroke="var(--mint)" stroke-dasharray="3 4" opacity=".7"/>
        <circle cx="220" cy="153" r="9" fill="var(--ink)" stroke="var(--mint)" stroke-width="1.7"/>
        <circle cx="220" cy="153" r="3" fill="var(--mint)" stroke="none"/>
      </g>
    </svg>
    <div class="scale" aria-hidden="true">${labels}</div></div>
    <div class="legend"><span>参考 <b>${approx(blue)}°</b></span><span>目标 <b>${approx(mint)}°</b></span></div>
  </div>`;
}
