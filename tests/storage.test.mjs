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
