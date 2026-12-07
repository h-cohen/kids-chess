import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlay } from '../progression.js';

const trail = [
  ...Array.from({length:5}, (_,i) => ({id:'a'+i,number:i+1,world:0})),
  {id:'boss1',world:0},
  ...Array.from({length:4}, (_,i) => ({id:'b'+i,number:i+6,world:1})),
  {id:'boss2',world:1},
];
const open = ids => trail.map((_,i) => canPlay(trail, i, new Set(ids))).flatMap((allowed,i) => allowed ? [i] : []);

test('players can skip up to two puzzles from the earliest unfinished puzzle', () => {
  assert.deepEqual(open([]), [0,1,2]);
  assert.deepEqual(open(['a1','a2']), [0,1,2]);
  assert.deepEqual(open(['a0','a1','a2']), [0,1,2,3,4]);
});

test('each boss and the following world require all earlier activities', () => {
  const puzzles = ['a0','a1','a2','a3','a4'];
  assert.deepEqual(open(puzzles), [0,1,2,3,4,5]);
  assert.deepEqual(open([...puzzles,'boss1']), [0,1,2,3,4,5,6,7,8]);
});
