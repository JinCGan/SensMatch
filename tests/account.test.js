'use strict';
const {steamIdentity}=require('../src/steam-account');
const assert=require('node:assert/strict');
const test=require('node:test');
test('SteamID64 is preserved exactly as text, including the last digit',()=>{
  for(const steamid of ['76561197960265729','76561198012345678','76561202255233023']) {
    assert.deepEqual(steamIdentity(steamid),{steamid});
    assert.deepEqual(steamIdentity(' https://steamcommunity.com/profiles/'+steamid+'/?l=schinese '),{steamid});
  }
});
test('only accept valid personal IDs and Steam Community profile URLs',()=>{
  assert.deepEqual(steamIdentity('steamcommunity.com/id/demo-player_2/'),{slug:'demo-player_2'});
  for(const text of ['76561197960265728','76561202255233024','12345','https://steamcommunity.com.example.org/id/a',
    'https://example.com/steamcommunity.com/profiles/76561198012345678/','https://steamcommunity.com/id/a/b',
    'https://steamcommunity.com/id/../','https://steamcommunity.com/groups/test','anotheruser',''])
    assert.equal(steamIdentity(text),null);
});
