import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayTime, reportingWeek } from '../play-time.js';
import { ADMIN_KEY, appsScript } from './helpers/apps-script.mjs';

const time = date => Date.parse(date);
const memory = () => {
  const map = new Map();
  return {getItem:key => map.get(key) ?? null,setItem:(key,value) => map.set(key,value)};
};

test('the reporting week starts on Monday in Toronto', () => {
  assert.equal(reportingWeek(time('2026-12-07T04:59:59Z')), '2026-11-30');
  assert.equal(reportingWeek(time('2026-12-07T05:00:00Z')), '2026-12-07');
  assert.equal(reportingWeek(time('2026-07-06T03:59:59Z')), '2026-06-29');
  assert.equal(reportingWeek(time('2026-07-06T04:00:00Z')), '2026-07-06');
});

test('only foreground play before the idle cutoff is saved and a week boundary splits time', () => {
  const start = time('2026-12-07T04:59:40Z');
  let now = start;
  const storage = memory();
  const clock = new PlayTime({storage, now:() => now});
  clock.start('Tilly');
  now += 90000;
  clock.sample();
  clock.pause();
  now += 90000;
  clock.sample();
  const restored = new PlayTime({storage, now:() => now});
  const entries = restored.pending().sort((a,b) => a.week.localeCompare(b.week));
  assert.deepEqual(entries.map(entry => [entry.week,entry.seconds]), [['2026-11-30',20],['2026-12-07',40]]);
});

test('acknowledging an upload keeps any time played while it was in flight', () => {
  let now = time('2026-12-09T12:00:00Z');
  const clock = new PlayTime({storage:memory(),now:() => now});
  clock.start('Tilly');
  now += 20000;
  clock.input();
  const first = clock.pending()[0];
  now += 10000;
  clock.pause();
  clock.acknowledge(first);
  assert.equal(clock.pending()[0].seconds,30);
});

test('shared weekly time combines device totals without double-counting retries', () => {
  const profile = {KidName:'Tilly',CurrentLevel:1,Stars:0,CompletedJSON:['avatar_fox']};
  const now = time('2026-12-09T12:00:00Z');
  const api = appsScript([profile], {now});
  const entry = {action:'activity.record',KidName:'Tilly',week:'2026-12-07',
    device:'a'.repeat(32),seconds:60,lastPlayed:now-1000};
  assert.deepEqual(api.POST(entry),{ok:true});
  assert.deepEqual(api.POST({...entry,seconds:55}),{ok:true});
  assert.deepEqual(api.POST({...entry,device:'b'.repeat(32),seconds:120}),{ok:true});
  assert.equal(api.GET().activity,1);
  assert.equal(api.GET().profiles[0].activity,undefined);
  const stats = api.POST({action:'admin.list',adminKey:ADMIN_KEY}).profiles[0].activity;
  assert.deepEqual(stats,{weeklySeconds:180,totalSeconds:180,lastPlayed:now-1000});
});
