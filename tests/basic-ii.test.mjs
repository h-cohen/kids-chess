import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoardEngine } from '../board-engine.js';
import { Puzzle } from '../puzzle.js';
import { lessonText } from '../lessons.js';
import { canPlay } from '../progression.js';

test('Basic II provides five warm-ups and 100 distinct, playable, small-board matches', async () => {
  const {groups} = JSON.parse(await readFile(new URL('../basic-ii.json', import.meta.url)));
  assert.equal(groups.length,5);
  const positions = new Set();
  const ids = new Set();
  for (const group of groups) {
    assert.equal(group.matches.length,20);
    assert.ok(new Puzzle(group.warmup).hint(),group.warmup.id);
    assert.ok(lessonText(group.warmup.lesson,'he')?.body);
    assert.ok(lessonText(group.warmup.lesson,'en')?.body);
    ids.add(group.warmup.id);
    for (const match of group.matches) {
      const board = new BoardEngine(match);
      assert.ok([4,5].includes(board.rows) && board.cols === board.rows,match.id);
      assert.ok(board.entries().length >= 10 && board.entries().length <= 16,match.id);
      assert.ok(board.moves().length && !board.outcome() && !board.inCheck('b'),match.id);
      ids.add(match.id);
      positions.add(JSON.stringify([match.boardSize,Object.entries(match.pieces).sort()]));
    }
  }
  assert.equal(ids.size,105);
  assert.equal(positions.size,100);
  assert.ok(groups.every((group,i) => !i || group.matches[0].botRandom < groups[i-1].matches[0].botRandom));
});

test('Basic II groups are gated by their own warm-up but matches retain the two-step skip', () => {
  const trail = [
    {id:'b2-puzzle',world:0},
    ...Array.from({length:5}, (_,i) => ({id:'b2-game-'+i,matchNumber:i+1,world:0})),
    {id:'b2-puzzle-next',world:1},
    {id:'b2-game-next',matchNumber:6,world:1},
  ];
  assert.equal(canPlay(trail,1,new Set(['level_1_1'])),false);
  assert.equal(canPlay(trail,3,new Set(['b2-puzzle'])),true);
  assert.equal(canPlay(trail,4,new Set(['b2-puzzle'])),false);
  assert.equal(canPlay(trail,6,new Set(trail.slice(0,5).map(entry=>entry.id))),false);
  assert.equal(canPlay(trail,6,new Set(trail.slice(0,6).map(entry=>entry.id))),true);
});
