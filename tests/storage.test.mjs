import test from 'node:test';
import assert from 'node:assert/strict';
import { StorageService, avatarOf } from '../storage.js';

function memoryStorage() {
  const values = new Map();
  return {getItem:key => values.get(key), setItem:(key,value) => values.set(key,value)};
}

test('an offline trophy persists and syncs with the original Sheets columns', async () => {
  const storage = memoryStorage();
  const store = new StorageService(() => {}, {storage, request:async () => { throw new Error('offline'); }});
  store.create('TrailBuddy', 'frog');
  assert.equal(store.complete('TrailBuddy', {id:'level_1_1',number:1}, true), true);
  assert.equal(store.complete('TrailBuddy', {id:'boss_1'}, true), true);
  assert.equal(store.complete('TrailBuddy', {id:'boss_1'}, true), false);
  await store.sync();

  let saved;
  const restored = new StorageService(() => {}, {storage, request:async (_url, options) => {
    if (options.method === 'POST') {
      saved = JSON.parse(options.body);
      return Response.json({success:true});
    }
    return Response.json([]);
  }});
  assert.equal(avatarOf(restored.get('TrailBuddy')).id, 'frog');
  assert.equal(restored.streak('TrailBuddy'), 1);
  await restored.sync();
  assert.deepEqual(saved, {
    KidName:'TrailBuddy', CurrentLevel:2, Stars:1,
    CompletedJSON:['avatar_frog','level_1_1','boss_1'],
  });
  assert.equal(restored.pending.size, 0);
});

test('a move saved while a profile is being uploaded is sent in a second update', async () => {
  const posts = [];
  let releaseFirst, reportFirst;
  const first = new Promise(resolve => { releaseFirst = resolve; });
  const posted = new Promise(resolve => { reportFirst = resolve; });
  const store = new StorageService(() => {}, {storage:memoryStorage(), request:async (_url, options) => {
    if (options.method !== 'POST') return Response.json([]);
    posts.push(JSON.parse(options.body));
    if (posts.length === 1) {
      reportFirst();
      await first;
    }
    return Response.json({success:true});
  }});
  store.create('Tilly', 'owl');
  await posted;
  store.complete('Tilly', {id:'level_1_1',number:1}, true);
  releaseFirst();
  await store.sync();
  assert.deepEqual(posts.map(profile => profile.Stars), [0,1]);
});

test('existing sheet profiles can store CompletedJSON as a JSON string', async () => {
  const store = new StorageService(() => {}, {
    storage:memoryStorage(),
    request:async () => Response.json([{KidName:'Tilly',CurrentLevel:3,Stars:2,CompletedJSON:'["level_1_1","level_1_2"]'}]),
  });
  await store.sync();
  assert.equal(store.get('Tilly').Stars, 2);
  assert.deepEqual(store.get('Tilly').CompletedJSON, ['level_1_1','level_1_2']);
});

test('failed uploads retry automatically without losing offline progress', async () => {
  let attempt = 0;
  const scheduled = [];
  const store = new StorageService(() => {}, {
    storage:memoryStorage(), schedule:(run, delay) => { scheduled.push({run,delay}); return 1; },
    cancel:() => {},
    request:async (_url, options) => {
      if (options.method !== 'POST') return Response.json([]);
      if (++attempt === 1) throw new Error('offline');
      return Response.json({success:true});
    },
  });
  store.create('Tilly', 'owl');
  await store.sync();
  assert.equal(store.pending.size, 1);
  assert.equal(scheduled[0].delay, 2000);
  await scheduled[0].run();
  assert.equal(store.pending.size, 0);
});

test('two open tabs preserve each other’s puzzle completions', async () => {
  const storage = memoryStorage();
  const request = async () => { throw new Error('offline'); };
  const first = new StorageService(() => {}, {storage, request});
  first.create('Tilly', 'owl');
  const second = new StorageService(() => {}, {storage, request});
  first.complete('Tilly', {id:'level_1_1',number:1}, true);
  second.complete('Tilly', {id:'level_1_2',number:2}, true);
  const reader = new StorageService(() => {}, {storage, request});
  await Promise.all([first.sync(), second.sync()]);
  assert.equal(reader.get('Tilly').Stars, 2);
  assert.equal(reader.streak('Tilly'), 2);
});

test('a shared admin reset replaces older offline stars, streak and round data', async () => {
  const storage = memoryStorage();
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('tilly'));
  const key = Buffer.from(hash).toString('hex');
  const seeded = new StorageService(() => {}, {storage, request:async () => { throw new Error('offline'); }});
  seeded.create('Tilly', 'owl');
  seeded.complete('Tilly', {id:'level_1_1',number:1}, true);
  seeded.saveRound('Tilly', {id:'level_1_2',moves:[]});
  await seeded.sync();
  const reset = {KidName:'Tilly', CurrentLevel:1, Stars:0, CompletedJSON:['avatar_fox']};
  const restored = new StorageService(() => {}, {storage, request:async (_url, options) => {
    assert.equal(options.method, undefined, 'stale progress must never be re-uploaded');
    return Response.json({profiles:[reset], revisions:{[key]:{revision:'reset',streak:2}}});
  }});
  await restored.sync();
  assert.deepEqual(restored.get('Tilly'), reset);
  assert.equal(restored.streak('Tilly'), 2);
  assert.equal(restored.getRound('Tilly'), null);
  assert.equal(restored.pending.size, 0);
});

test('a server deletion hides the profile and cancels its pending uploads', async () => {
  const storage = memoryStorage();
  const offline = new StorageService(() => {}, {storage, request:async () => { throw new Error('offline'); }});
  offline.create('Tilly','fox');
  await offline.sync();
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('tilly'));
  const id = Buffer.from(hash).toString('hex');
  const online = new StorageService(() => {}, {storage, request:async (_url, options) => {
    assert.equal(options.method, undefined);
    return Response.json({profiles:[], revisions:{[id]:{revision:'removed',deleted:true}}});
  }});
  await online.sync();
  assert.equal(online.get('Tilly'), undefined);
  assert.equal(online.pending.size, 0);
  assert.equal(online.acceptsName('Tilly'), false);
});

test('switching courses preserves all checkpoints and keeps Basic Chess progress separate', async () => {
  const storage = memoryStorage();
  const request = async () => { throw new Error('offline'); };
  const store = new StorageService(() => {}, {storage,request});
  store.create('Tilly', 'fox');
  store.complete('Tilly', {id:'level_1_1',number:1}, true);
  store.complete('Tilly', {id:'basic_ii_warmup_1',warmup:true}, true);
  store.complete('Tilly', {id:'basic_ii_match_1',matchNumber:1}, true);
  const basic = {id:'level_1_2',moves:[{from:'a2',to:'d2'}]};
  const advanced = {id:'basic_ii_match_2',moves:[{from:'b1',to:'c3'}]};
  store.saveRound('Tilly',basic,'basic');
  store.saveRound('Tilly',advanced,'basic-ii');
  const extra = {id:'basic_iii_match_1',moves:[{from:'c1',to:'d2'}]};
  store.saveRound('Tilly',extra,'basic-iii');
  const restored = new StorageService(() => {}, {storage,request});
  assert.equal(restored.get('Tilly').CurrentLevel,2);
  assert.equal(restored.get('Tilly').Stars,1);
  assert.equal(restored.streak('Tilly'),1);
  assert.ok(restored.get('Tilly').CompletedJSON.includes('basic_ii_match_1'));
  assert.deepEqual(restored.getRound('Tilly','basic'),basic);
  assert.deepEqual(restored.getRound('Tilly','basic-ii'),advanced);
  assert.deepEqual(restored.getRound('Tilly','basic-iii'),extra);
  await store.sync();
});

test('a fresh device restores profiles when the sheet used its first player row as headers', async () => {
  const malformed = [{Scout:'Explorer','1':3,'0':2,'["avatar_fox"]':'["avatar_owl","level_1_1","level_1_2"]',
    '2026-12-07T12:00:00.000Z':'2026-12-07T13:00:00.000Z'}];
  const store = new StorageService(() => {}, {storage:memoryStorage(), request:async (_url, options) => {
    assert.equal(options.method, undefined);
    return Response.json(malformed);
  }});
  await store.sync();
  assert.deepEqual(store.list().map(profile => profile.KidName), ['Explorer','Scout']);
  assert.deepEqual(store.get('Explorer'), {KidName:'Explorer',CurrentLevel:3,Stars:2,
    CompletedJSON:['avatar_owl','level_1_1','level_1_2']});
  assert.deepEqual(store.get('Scout'), {KidName:'Scout',CurrentLevel:1,Stars:0,CompletedJSON:['avatar_fox']});
});
