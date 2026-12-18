'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const s=require('../src/library');
const {games}=require('../src/games');
test('ACF + owned JSON keep only AppID, name and tags, Unicode and duplicates',()=>{
  const manifest='"AppState" { "appid" "440" "name" "测试 \\"游戏\\"" "LastOwner" "secret" }';
  const games=s.normalize([...s.parse(manifest),...s.parse('{"response":{"games":[{"appid":440,"name":"Duplicate"},{"appid":-2},{"appid":730,"name":"CS2","playtime_forever":200}]}}')]);
  assert.deepEqual(games,[{appid:440,name:'测试 "游戏"',tagids:[]},{appid:730,name:'CS2',tagids:[]}]);
  assert.throws(()=>s.parse('{"response":{}}'));
});
test('tags identify FPS, TPS, both, generic shooter alone is insufficient',()=>{
  const entries=s.normalize([[1663],[3814],[1663,3814],[1774,3839],[]].map((tagids,i)=>({appid:i+1,name:'T'+i,tagids})));
  assert.deepEqual(entries.map(s.classify),['FPS','TPS','FPS / TPS','','']);
  const snap=s.snapshot(entries,'local',{hidden:[2],manual:[5]});
  assert.deepEqual(snap.selected.map(g=>g.appid),[1,3,5]);
  assert.deepEqual(s.snapshot(entries.slice(1),'local',snap).selected.map(g=>g.appid),[3,5]);
});
test('presets deduplicate, PUBG keeps both perspectives, unknown model stays pending until saved',()=>{
  const entries=s.normalize([730,578080,440].map(appid=>({appid,name:'Game '+appid})));
  const {selected}=s.snapshot(entries,'local');
  const list=s.targets(selected,games);
  assert.deepEqual(list.slice(0,4).map(g=>g.id),['cs2','pubg-f','pubg-t','steam-440']);
  assert.equal(list.length,games.length+1);
  assert.ok(list[3].pending && !list[3].yaw && !list[3].fov);
  const custom={id:'custom-tf',steamId:440};
  const linked=s.targets(selected,[custom,...games]);
  assert.equal(linked.length,list.length);
  assert.equal(linked[3].id,custom.id);
  assert.ok(!linked.some(g=>g.pending));
  assert.ok(s.targets([],[custom,...games]).includes(custom));
});
