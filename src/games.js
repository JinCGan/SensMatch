'use strict';

const axes = {
  h43: '水平 4:3 基准', h169: '水平 16:9 基准',
  horizontal: '实际水平', vertical: '垂直', apex: 'Apex 菜单'
};

function preset(id, name, en, code, color, yaw, sensitivity, axis, view, tip, props={}) {
  const [sens, min, max, step] = sensitivity;
  const [fov, low=fov, high=fov, tick=1] = view;
  return {id,name,en,code,color,yaw,sens,min,max,step,axis,fov,low,high,tick,tip,
          type:'FPS', ...props};
}

const games = [
  preset('cs2','反恐精英 2','Counter-Strike 2','CS2','gold',0.022,
    [1.25,0.1,8,0.01],'h43',[90],
    '默认 m_yaw 0.022。画幅影响实际水平视野，手部模型视野不参与换算。'),
  preset('val','无畏契约','VALORANT','VAL','red',0.07,
    [0.35,0.01,10,0.001],'h169',[103],
    '按标准 16:9 画面计算，黑边不计入视野。',{lockRatio:true}),
  preset('apex','Apex 英雄','Apex Legends','APX','red',0.022,
    [1.5,0.2,20,0.1],'apex',[100,70,110,2],
    '按偶数档估算菜单值。实际 4:3 视角约为 70 × [1 + (菜单值 − 70) × 0.01375]。'),
  preset('ow','守望先锋 2','Overwatch 2','OW','orange',0.0066,
    [4,0.01,100,0.01],'h169',[103,80,103],
    '普通第一人称，以菜单百分数输入，如 4% 填 4。非 16:9 画幅为估算。',{percent:true}),
  preset('delta','三角洲行动','Delta Force','DF','mint',0.01,
    [3,0.1,50,0.01],'h169',[90,60,120],
    '视野会影响转速，请核对水平倍率和显示器距离系数 MDC。',{delta:true,estimate:true}),
  preset('r6','彩虹六号：围攻','Rainbow Six Siege','R6','ice',0.0001*180/Math.PI,
    [6,1,100,1],'vertical',[84,60,90],
    '填写水平灵敏度，假定默认 MouseSensitivityMultiplierUnit 为 0.02。'),
  preset('cod','使命召唤：战区','Call of Duty · Warzone / BO6','COD','lime',0.0066,
    [4,0.01,99,0.01],'h169',[105,60,120],
    '常规鼠标灵敏度，保持水平倍率为 1。仅匹配普通视角。'),
  preset('pubg-f','绝地求生 · FPP','PUBG · First Person','PUB','gold',null,
    [40,1,100,1],'h169',[90,80,103],
    '第一人称常规灵敏度使用指数模型，FOV 会影响转速。建议在游戏内复测。',{pubg:true,estimate:true}),
  preset('pubg-t','绝地求生 · TPP','PUBG · Third Person','PUB','gold',null,
    [40,1,100,1],'h169',[80],
    '第三人称常规灵敏度使用指数模型。与第一人称共用设置时请以主要视角为准。',{pubg:true,estimate:true,type:'TPS'}),
  preset('fn','堡垒之夜','Fortnite · Battle Royale','FN','purple',0.005555,
    [5,1,100,0.1],'h169',[80],
    'X 轴 5% 填 5。常态视野取约 80°，保留动态视野上下限。',{type:'TPS',estimate:true,percent:true}),
  preset('mr','漫威争锋','Marvel Rivals','MR','gold',0.0175,
    [2,0.01,40,0.01],'h169',[90],
    '使用鼠标水平灵敏度。视野按约 90° 估算，角色相机可能不同。',{type:'TPS',estimate:true})
];

if (typeof module !== 'undefined') module.exports = {games,axes};
