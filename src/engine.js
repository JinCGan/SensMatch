'use strict';

const engine = (() => {
  const half = Math.PI / 360;
  const clean = n => Number(n.toFixed(10));
  const tan = degrees => Math.tan(degrees * half);
  const deg = t => Math.atan(t) / half;
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

  function number(value, label, low, high) {
    const n = Number(value);
    if (value === null || String(value).trim() === '' || !Number.isFinite(n) || n < low || n > high)
      throw new Error(label + '请填写 ' + low + ' 至 ' + high + ' 之间的数值');
    return n;
  }

  function ratio(s) {
    const pair = String(s).split(':');
    const n = pair.length === 2 ? Number(pair[0])/Number(pair[1]) : NaN;
    return number(n, '画面宽高比', 0.5, 5);
  }

  // Convert the menu's field of view to the angles of a rectilinear viewport.
  function field(game, setting, aspect) {
    const a = game.lockRatio ? 16/9 : ratio(aspect);
    const f = number(setting, game.name + ' 视野', game.low, game.high);
    let vertical;
    switch (game.axis) {
      case 'vertical': vertical = tan(f); break;
      case 'horizontal': vertical = tan(f) / a; break;
      case 'h169': vertical = tan(f) * 9/16; break;
      case 'h43': vertical = tan(f) * 3/4; break;
      case 'apex': vertical = tan(70*(1 + (f-70)*0.01375)) * 3/4; break;
      default: throw new Error('未知的视野类型');
    }
    return { setting: f, h: deg(vertical*a), v: deg(vertical) };
  }

  // Menu values map monotonically to horizontal FOV. Find the two adjacent
  // positions without scanning the full range of a fine-grained custom slider.
  function nearest(min,max,step,fn) {
    let left = 0, right = Math.floor((max-min)/step + 1e-8);
    const value = index => clean(min + index*step);
    while (left < right) {
      const mid = Math.floor((left+right)/2);
      if (fn(value(mid)) < 0) left = mid+1;
      else right = mid;
    }
    const hi = value(left), lo = value(Math.max(0,left-1));
    return Math.abs(fn(hi)) <= Math.abs(fn(lo)) ? hi : lo;
  }

  function autoView(game, aspect, sourceH) {
    const {low,high,tick} = game;
    return nearest(low, high, tick, f => field(game,f,aspect).h - sourceH);
  }

  function degreesPerCount(game,sens,fov) {
    if (game.delta) {
      const mdc = number(game.mdc ?? 1.33,'显示器距离系数',0,5);
      const horizontal = number(game.hs ?? 1,'水平倍率',0.1,6);
      return game.yaw * sens * horizontal * scale(90,fov,mdc*9/16);
    }
    return game.pubg ? fov / 18000 * 10 ** (sens/50) : game.yaw * sens;
  }
  function cm(game,sens,dpi,fov) {
    return 914.4 / (degreesPerCount(game,sens,fov) * dpi);
  }
  function calibrate(dpi,sensitivity,distance,angle) {
    const d = number(dpi,'校准 DPI',1,200000);
    const s = number(sensitivity,'校准灵敏度',0.000001,10000);
    const length = number(distance,'鼠标移动距离',0.01,100000);
    const degrees = number(angle,'旋转角度',1,36000);
    return number(2.54 * degrees / (length * d * s),'偏航系数',1e-9,100);
  }
  function measuredFov(dpi,sens,yaw,edgeCm) {
    const edge = number(edgeCm,'中心到边缘的鼠标距离',0.001,10000);
    const horizontal = 2 * edge * dpi * sens * yaw / 2.54;
    if (horizontal < 1 || horizontal > 179)
      throw new Error('估算视野超出 1° 至 179°，请检查鼠标距离和角度');
    return Number(horizontal.toFixed(2));
  }

  // Horizontal screen distance p is a fraction of HALF of the viewport.
  // At p = 0 evaluate the limiting ratio, never 0 / 0.
  function scale(h1,h2,p) {
    return p === 0 ? tan(h2)/tan(h1) :
      Math.atan(p*tan(h2)) / Math.atan(p*tan(h1));
  }
  function solve(from,to,mode,percent) {
    const a = from.game, b = to.game;
    const dpiA = number(from.dpi,'参考 DPI',1,200000);
    const dpiB = number(to.dpi,'目标 DPI',1,200000);
    const sensA = number(from.sens,'参考灵敏度',0.000001,10000);
    if (a.pubg && (sensA < a.min || sensA > a.max)) throw new Error('PUBG 常规灵敏度范围为 1 至 100');
    const ref = field(a,from.fov,from.ratio);
    const bestFov = autoView(b,to.ratio,ref.h);
    const manual = !to.auto && b.low!==b.high;
    const target = field(b,manual ? to.fov : bestFov,to.ratio);
    if (manual) {
      const position = (target.setting-b.low)/b.tick;
      if (Math.abs(position-Math.round(position)) > 1e-6)
        throw new Error('目标 FOV 请从 '+b.low+' 起按 '+b.tick+' 的间隔填写');
    }
    const fraction = mode==='screen' ? number(percent,'屏幕距离比例',1,100)/100 : 0;
    const factor = mode==='turn' ? 1 : scale(ref.h,target.h,fraction);
    const start = cm(a,sensA,dpiA,ref.setting);
    const ideal = start/factor;
    const count = 914.4 / (ideal*dpiB);
    const raw = b.pubg ? 50*Math.log10(count*18000/target.setting) : count/degreesPerCount(b,1,target.setting);
    const step = number(to.step ?? b.step,'目标灵敏度步长',0.000001,10000);
    // Compare absolute hand-travel error. Angle increases as travel decreases.
    const distance = s => cm(b,s,dpiB,target.setting);
    const sens = nearest(b.min,b.max,step,s => 1 - distance(s)/ideal);
    const actual = distance(sens);
    if (![start,ideal,raw,actual].every(Number.isFinite) || actual <= 0)
      throw new Error('请检查游戏参数及偏航系数');
    return {ref,target,bestFov,sens,raw,start,ideal,actual,
      limited:raw < b.min-1e-9 || raw > b.max+1e-9,
      turnError:(actual/start-1)*100,
      matchError:(actual/ideal-1)*100,
      centerError:(actual/start*scale(ref.h,target.h,0)-1)*100,
      deltaH:target.h-ref.h};
  }
  return { number,field,autoView,calibrate,measuredFov,solve,cm,scale,nearest };
})();

if (typeof module !== 'undefined') module.exports = engine;
