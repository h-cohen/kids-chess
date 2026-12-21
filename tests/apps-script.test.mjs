import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_KEY, appsScript } from './helpers/apps-script.mjs';

const starter = {KidName:'Tilly',CurrentLevel:2,Stars:1,CompletedJSON:['avatar_owl','level_1_1']};

test('five-character admin passwords work and failed attempts are limited server-side', () => {
  const adminKey = 'Q7m!p';
  const api = appsScript([starter],{adminKey});
  const signIn = key => api.POST({action:'admin.list',adminKey:key});
  assert.equal(api.GET().admin,1);
  assert.equal(signIn(adminKey).ok,true);
  for (let attempt = 0; attempt < 5; attempt++) assert.equal(signIn('wrong').error,'unauthorized');
  assert.equal(signIn(adminKey).error,'rate_limited');
  assert.equal(api.POST(starter).ok,true);
  api.advance(15 * 60 * 1000);
  assert.equal(signIn(adminKey).ok,true);
  assert.equal(appsScript([], {adminKey:'four'}).GET().admin,0);
});

test('protected admin changes require a valid key and a current revision', () => {
  const api = appsScript([starter]);
  assert.deepEqual(api.POST({action:'admin.remove',original:'Tilly',revision:''}),{error:'unauthorized'});
  assert.deepEqual(api.GET().profiles,[starter]);
  const reset = {...starter,CurrentLevel:1,Stars:0,CompletedJSON:['avatar_fox']};
  const admin = api.POST({action:'admin.save',adminKey:ADMIN_KEY,original:'Tilly',revision:'',profile:reset,streak:4});
  assert.equal(admin.ok,true);
  assert.equal(admin.profiles[0].streak,4);
  assert.deepEqual(api.POST(starter),{error:'stale_profile'});
  assert.deepEqual(api.GET().profiles,[reset]);
  assert.deepEqual(api.POST({...starter,Revision:admin.profiles[0].revision}),{ok:true});
  assert.deepEqual(api.GET().profiles,[{...starter,CompletedJSON:['avatar_fox','level_1_1']}]);
});

test('deleting and renaming a player retire the old identity to block stale saves', () => {
  const api = appsScript([starter]);
  const renamed = api.POST({action:'admin.save',adminKey:ADMIN_KEY,original:'Tilly',revision:'',
    profile:{...starter,KidName:'Tess'},streak:0});
  assert.equal(renamed.ok,true);
  assert.deepEqual(api.POST(starter),{error:'stale_profile'});
  assert.equal(api.POST({action:'admin.remove',adminKey:ADMIN_KEY,original:'Tess',revision:renamed.profiles[0].revision}).ok,true);
  assert.equal(api.values.length,1);
  assert.equal(api.GET().profiles.length,0);
  assert.deepEqual(api.POST({...starter,KidName:'Tess',Revision:renamed.profiles[0].revision}),{error:'stale_profile'});
  assert.equal(api.POST({action:'admin.save',adminKey:ADMIN_KEY,profile:{...starter,KidName:'Tess'},streak:0}).ok,true);
  assert.deepEqual(api.GET().profiles,[{...starter,KidName:'Tess'}]);
});

test('headerless Sheet1 gets its header without losing the first profile or timestamps', () => {
  const original = ['Tilly',2,1,'["avatar_owl","level_1_1"]','2026-12-07T12:15:00.000Z'];
  const second = ['Tess',1,0,'["avatar_fox"]','2026-12-07T12:25:00.000Z'];
  const now = Date.parse('2026-12-07T17:00:00Z');
  const api = appsScript([], {rows:[original,second],now});
  assert.equal(api.GET().admin,1);
  assert.deepEqual(api.values,[['KidName','CurrentLevel','Stars','CompletedJSON','LastUpdated'],original,second]);
  assert.equal(api.GET().profiles[0].LastUpdated,original[4]);
  assert.equal(api.POST({...starter,CurrentLevel:3,Stars:2,CompletedJSON:[...starter.CompletedJSON,'level_1_2']}).ok,true);
  assert.equal(api.values[1][4],new Date(now).toISOString());
  assert.deepEqual(api.values[2],second);
});

test('an empty Sheet1 gets only headers and an unrelated layout is left untouched', () => {
  const blank = appsScript([], {rows:[]});
  assert.deepEqual(blank.GET().profiles,[]);
  assert.deepEqual(blank.values,[['KidName','CurrentLevel','Stars','CompletedJSON','LastUpdated']]);
  const unrelated = [['Name','Email','Notes']];
  const other = appsScript([], {rows:unrelated, quiet:true});
  assert.deepEqual(other.GET(),{error:'server'});
  assert.deepEqual(other.values,unrelated);
});
