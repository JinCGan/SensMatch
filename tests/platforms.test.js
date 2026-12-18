'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {games}=require('../src/games');
const s=require('../src/library');
test('combine three launchers, aliases and equivalent editions, preserve sequels',()=>{
  const merged=s.merge([{name:'Apex Legends™',appid:1172470,type:'FPS'}],{
    epic:{selected:['Apex Legends','Battlefield™ V','Battlefield 1','Fortnite']},
    ea:{selected:['Apex 英雄','战地5','Battlefield V Definitive Edition','Battlefield 1 (EA app)']}
  });
  assert.equal(merged.length,4);
  assert.deepEqual(merged[0].platforms,['Steam','Epic','EA']);
  const rows=s.targets(merged,games);
  assert.equal(rows.filter(g=>g.id==='apex').length,1);
  assert.equal(rows.filter(g=>g.id==='fn').length,1);
  assert.equal(rows.filter(g=>g.pending).length,2);
  assert.ok(s.shooter('Battlefield™ V'));
});
test('keep one calibration even after original store disappears',()=>{
  const custom={id:'saved',custom:true,name:'My test',libraryKey:'battlefieldv'};
  const [first,...rest]=s.targets(s.merge([],{ea:{selected:['战地5']}}),[custom,...games]);
  assert.equal(first.id,'saved');
  assert.deepEqual(rest,games);
  const merged=s.merge([{name:'Battlefield V',appid:1234,type:'FPS'}],{ea:{selected:['战地5']}});
  assert.equal(s.targets(merged,[custom,...games]).length,games.length+1);
});
