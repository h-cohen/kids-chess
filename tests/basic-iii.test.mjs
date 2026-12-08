import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoardEngine } from '../board-engine.js';
import { Puzzle } from '../puzzle.js';
import { lessonText } from '../lessons.js';

const read = filename => readFile(new URL('../'+filename,import.meta.url)).then(JSON.parse);
const signature = game => JSON.stringify([game.boardSize,Object.entries(game.pieces).sort()]);

test('Basic III has 100 fresh matches at the Basic II difficulty and five solvable warm-ups', async () => {
  const [basicII,basicIII] = await Promise.all([read('basic-ii.json'),read('basic-iii.json')]);
  assert.equal(basicIII.groups.length,5);
  const positions = new Set(basicII.groups.flatMap(group => group.matches.map(signature)));
  const ids = new Set();
  for (const [index,group] of basicIII.groups.entries()) {
    assert.equal(group.matches.length,20);
    assert.ok(new Puzzle(group.warmup).hint(),group.warmup.id);
    assert.ok(lessonText(group.warmup.lesson,'he')?.body);
    assert.ok(lessonText(group.warmup.lesson,'en')?.body);
    ids.add(group.warmup.id);
    for (const [gameIndex,game] of group.matches.entries()) {
      const peer = basicII.groups[index].matches[gameIndex];
      assert.equal(game.mode,peer.mode,game.id);
      assert.equal(game.botRandom,peer.botRandom,game.id);
      assert.deepEqual(game.practiceGoal,peer.practiceGoal,game.id);
      assert.deepEqual(game.boardSize,peer.boardSize,game.id);
      assert.ok(Object.keys(game.pieces).length>=10 && Object.keys(game.pieces).length<=16,game.id);
      const board = new BoardEngine(game);
      assert.ok(board.moves().length && !board.outcome() && !board.inCheck('b'),game.id);
      assert.equal(positions.has(signature(game)),false,game.id);
      positions.add(signature(game));
      ids.add(game.id);
    }
  }
  assert.equal(ids.size,105);
});
