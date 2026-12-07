import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_KEY, appsScript } from './helpers/apps-script.mjs';

const starter = {KidName:'Tilly',CurrentLevel:2,Stars:1,CompletedJSON:['avatar_owl','level_1_1']};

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
