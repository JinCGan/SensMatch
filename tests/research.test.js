'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const research=require('../src/research');
const fixture={game:'Test',appid:5,model:'linear',yaw:0.02,yawSource:'https://example.com/y',
  axis:'h43',fov:75,fovMin:75,fovMax:90,fovStep:null,fovSource:'https://example.com/f',
  sensMin:0.1,sensMax:10,sensStep:0.2,sensSource:'https://example.com/r'};
const check=change=>research.review({...fixture,...change},'Test',5);
test('validate results per field without inserting assumed menu steps',()=>{
  const result=check({});
  assert.equal(result.yaw,0.02);
  assert.deepEqual(result.view,{low:75,high:90,step:null});
  assert.deepEqual(result.sens,{low:0.1,high:10,step:0.2});
  assert.equal(check({fov:175}).fov,null);
  assert.equal(check({axis:'unknown'}).fov,null);
  assert.equal(check({fovSource:''}).view,null);
  assert.equal(check({sensMin:0}).sens,null);
  assert.equal(check({yaw:-1}).yaw,null);
  assert.equal(check({yaw:'0.1'}).yaw,null);
  assert.throws(()=>check({appid:null}));
  assert.throws(()=>check({game:'Mismatch'}));
});
test('reject incompatible models, unsourced numbers, non-HTTPS and local links',()=>{
  for(const model of ['nonlinear','unknown','conflict']) assert.equal(check({model}).yaw,null);
  assert.equal(check({yawSource:'javascript:0 http://invalid.com/ https://127.0.0.1/'}).yaw,null);
  assert.deepEqual(research.links('https://example.org/a https://example.org/b https://example.org/b https://u:p@example.org/ https://my.local'),['https://example.org/a','https://example.org/b']);
});
