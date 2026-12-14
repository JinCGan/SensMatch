'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { games } = require('../src/games');
const { field, autoView, solve, cm, scale, calibrate, measuredFov } = require('../src/engine');
const game = id => games.find(g => g.id===id);
const side = (id,opts={}) => {
  const g = game(id);
  return {game:g, sens:g.sens, dpi:800, ratio:'16:9', fov:g.fov, ...opts};
};
function close(x,y,eps=1e-8) {
  assert.ok(Math.abs(x-y)<eps, x+' ≠ '+y);
}

test('CS2 → VALORANT 采用实际档位并显示舍入后的距离', () => {
  const r = solve(side('cs2'),side('val'),'turn');
  close(r.start,41.56363636);
  close(r.raw,1.25*0.022/0.07);
  close(r.sens,0.393);
  close(r.actual,914.4/(800*.07*.393));
  close(r.target.h,103);
  close(r.deltaH,-3.2602047083);
  close(r.matchError,r.turnError);
});
test('不同 DPI 和同游戏换算',()=>{
  close(solve(side('cs2'),side('cs2',{dpi:400}),'turn').sens,2.5);
  close(solve(side('cs2',{dpi:1600}),side('apex',{step:0.01}),'turn').sens,2.5);
});
test('实际、垂直、水平基准投影和固定画幅',()=>{
  close(field(game('cs2'),90,'4:3').h,90);
  close(field(game('cs2'),90,'16:9').v,73.739795292);
  close(field(game('val'),103,'4:3').h,103);
  close(field(game('r6'),90,'16:9').v,90);
  close(field({...game('r6'),axis:'horizontal'},90,'21:9').h,90);
  close(field(game('apex'),110,'4:3').h,108.5);
});
test('自动视野选择最接近的档位并处理固定值与边界',()=>{
  assert.equal(autoView(game('apex'),'16:9',106.26),90);
  assert.equal(autoView(game('ow'),'16:9',109),103);
  assert.equal(autoView(game('r6'),'16:9',35),60);
  assert.equal(autoView(game('val'),'16:9',60),103);
  assert.equal(solve(side('cs2'),side('cod',{auto:true}),'turn').target.setting,106);
  assert.equal(solve(side('cs2'),side('cod',{auto:false,fov:90}),'turn').target.setting,90);
});
test('中心、半屏、边缘模式的角速度比例',()=>{
  close(scale(90,120,0), Math.sqrt(3));
  close(scale(90,120,1), 4/3);
  const ref = side('cs2',{ratio:'4:3'});
  const to = side('cod',{fov:120});
  const r = solve(ref,to,'screen',50);
  close(r.start/r.ideal,Math.atan(Math.sqrt(3)/2)/Math.atan(0.5));
  close(solve(ref,to,'center').raw,(1.25*0.022/0.0066)*Math.sqrt(3));
  const center = solve(ref,to,'center');
  close(center.matchError,center.centerError);
});
test('第三人称、百分数、PUBG 指数模型及其逆算',()=>{
  close(cm(game('fn'),5,800,80),41.15211521);
  close(cm(game('mr'),2,800,90),32.65714286);
  close(cm(game('pubg-t'),40,800,80),40.75949068);
  close(cm(game('pubg-f'),50,800,90),22.86);
  const r = solve(side('pubg-f',{sens:50}),side('pubg-f',{fov:100}),'turn');
  close(r.raw,50+50*Math.log10(0.9));
  assert.equal(r.sens,48);
});
test('三角洲行动的显示器距离系数和水平倍率',()=>{
  const g = game('delta');
  close(cm(g,3,800,90),38.1);
  close(cm({...g,mdc:0,hs:2},3,800,120),38.1/(Math.sqrt(3)*2));
  const r = solve(side('cs2'),side('delta',{fov:110}),'turn');
  close(r.raw,2.75*Math.atan(1.33*9/16)/Math.atan(1.33*9/16*Math.tan(55*Math.PI/180)));
});
test('180° 和多圈校准还原 yaw',()=>{
  close(calibrate(800,1.25,41.5636363636/2,180),0.022);
  close(calibrate(800,1.25,41.5636363636*3,1080),0.022);
});
test('从水平中心到边缘的实测距离还原视野',()=>{
  const yaw=calibrate(800,1.25,40,360);
  close(measuredFov(800,1.25,yaw,5),90);
  close(measuredFov(800,1.25,yaw,6),108);
  assert.throws(()=>measuredFov(800,1.25,yaw,10));
  assert.throws(()=>measuredFov(800,1.25,yaw,''));
  assert.throws(()=>solve(side('cs2'),side('apex',{fov:91}),'turn'));
});
test('档位越界提示与输入校验',()=>{
  const r=solve(side('cs2',{sens:0.001}),side('r6'),'turn');
  assert.equal(r.sens,1);
  assert.ok(r.limited);
  for (const value of ['',0,'abc',-2,Infinity,null,NaN]) {
    assert.throws(()=>solve(side('val',{dpi:value}),side('r6'),'turn'));
    assert.throws(()=>calibrate(800,value,20,180));
  }
  assert.throws(()=>solve(side('val'),side('r6',{fov:97}),'center'));
  assert.throws(()=>solve(side('val'),side('r6'),'screen',0));
  assert.throws(()=>solve(side('val'),side('r6',{step:0}),'turn'));
});
test('所有预设两两换算及三种模式均不劣于相邻设置',()=>{
  for (const a of games) for (const b of games) for (const mode of ['turn','center','screen']) {
    const r=solve(side(a.id),side(b.id,{auto:true,dpi:1200}),mode,64);
    assert.ok(r.sens>=b.min && r.sens<=b.max);
    for (const dir of [-1,1]) {
      const s=r.sens+dir*b.step;
      const f=r.target.setting+dir*b.tick;
      if(s>=b.min && s<=b.max)
        assert.ok(Math.abs(r.actual-r.ideal) <= Math.abs(cm(b,s,1200,r.target.setting)-r.ideal)+1e-8);
      if(f>=b.low && f<=b.high)
        assert.ok(Math.abs(r.deltaH) <= Math.abs(field(b,f,'16:9').h-r.ref.h)+1e-8);
    }
    const back=solve(side(b.id,{sens:r.sens,fov:r.target.setting,dpi:1200}),side(a.id),mode,64);
    close(back.start,r.actual);
    close((back.ideal/r.start),(r.actual/r.ideal));
  }
});
