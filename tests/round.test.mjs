import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRound, playRoundMove, roundOutcome } from '../round.js';

const {chapters} = JSON.parse(await readFile(new URL('../levels.json', import.meta.url)));

test('a saved puzzle restores collected stars and its remaining move limit', () => {
  const activity = chapters[0].levels[2];
  const game = createRound(activity, 0);
  const move = game.puzzle.hint();
  assert.ok(playRoundMove(game, move).accepted);
  const saved = {id:activity.id, moves:game.moves, clean:false};
  const restored = createRound(activity, 0, saved);
  assert.equal(restored.clean, false);
  assert.equal(restored.board.get(move.to), 'wr');
  assert.equal(restored.puzzle.stars.size, 1);
  assert.equal(restored.puzzle.remaining, 1);
  assert.ok(playRoundMove(restored, restored.puzzle.hint()).done);
});

test('a saved boss round knows when the bot still needs to play', () => {
  const activity = chapters[0].boss;
  const game = createRound(activity, 0);
  assert.ok(playRoundMove(game, {from:'a1',to:'a3'}).accepted);
  const restored = createRound(activity, 0, {id:activity.id,moves:game.moves});
  assert.equal(restored.board.turn, 'b');
  assert.ok(playRoundMove(restored, restored.board.moves()[0]).accepted);
  assert.equal(restored.board.turn, 'w');
});

test('a checkpoint with an invalid move starts a fresh round', () => {
  const activity = chapters[0].levels[0];
  const restored = createRound(activity, 0, {id:activity.id,moves:[{from:'a1',to:'b2'}]});
  assert.equal(restored.board.get('a1'), 'wr');
  assert.equal(restored.moves.length, 0);
});

test('a practice capture target ends a game before elimination and survives a reload', () => {
  const activity = chapters[0].practice[0];
  const game = createRound(activity, 0);
  assert.ok(playRoundMove(game, {from:'a1',to:'a3'}).accepted);
  assert.equal(roundOutcome(game), null);
  assert.ok(playRoundMove(game, {from:'b4',to:'b3'}).accepted);
  assert.ok(playRoundMove(game, {from:'a3',to:'b3'}).accepted);
  assert.deepEqual(roundOutcome(game), {winner:'w',reason:'practice'});
  const restored = createRound(activity, 0, {id:activity.id,moves:game.moves});
  assert.deepEqual(roundOutcome(restored), {winner:'w',reason:'practice'});
});
