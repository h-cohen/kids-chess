import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardEngine, installChess } from '../board-engine.js';
import { Chess } from '../assets/chess-1.4.0.mjs';
import { readFile } from 'node:fs/promises';
import { Puzzle } from '../puzzle.js';

installChess(Chess);

test('a bishop cannot jump a blocker on a 4×4 board', () => {
  const board = new BoardEngine({ boardSize: [4, 4], mode: 'puzzle', pieces: {a1:'wb', b2:'wp', d4:'br'} });
  assert.equal(board.moves('a1').length, 0);
});

test('a knight can jump and take the rival queen to win', () => {
  const board = new BoardEngine({ boardSize: [5, 5], mode: 'elimination', win: 'queen', pieces: {a1:'wn', a2:'wp', b3:'bq', e5:'br'} });
  assert.equal(board.play({ from: 'a1', to: 'b3' }).captured, 'q');
  assert.deepEqual(board.outcome(), { winner: 'w', reason: 'queen' });
});

test('a mini-board pawn can capture en passant after a double push', () => {
  const board = new BoardEngine({ boardSize: [6, 6], mode: 'elimination', pawnsDouble: true, pieces: {a5:'bp', b3:'wp', f1:'wr'} , turn: 'b' });
  board.play({from:'a5', to:'a3'});
  board.play({from:'b3', to:'a4'});
  assert.equal(board.get('a3'), undefined);
  assert.equal(board.get('a4'), 'wp');
});

test('mini-chess respects checks and detects checkmate', () => {
  const board = new BoardEngine({ boardSize: [6, 6], mode: 'standard', pieces: {a6:'bk', c5:'wk', b4:'wq'} });
  board.play({from:'b4', to:'b5'});
  assert.deepEqual(board.outcome(), {winner:'w', reason:'mate'});
});

test('standard games delegate castling and FEN checkmate to chess.js', () => {
  const board = new BoardEngine({ boardSize:[8,8], mode:'standard', fen:'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1' });
  assert.ok(board.play({from:'e1',to:'g1'}));
  assert.equal(board.get('f1'), 'wr');
  const mate = new BoardEngine({boardSize:[8,8],mode:'standard',fen:'k7/1Q6/2K5/8/8/8/8/8 b - - 0 1'});
  assert.deepEqual(mate.outcome(), {winner:'w',reason:'mate'});
});

test('every riddle has a legal solution within its move limit', async () => {
  const {chapters} = JSON.parse(await readFile(new URL('../levels.json', import.meta.url)));
  assert.deepEqual(chapters.map(chapter => chapter.levels.length), [12,14,12,14,16]);
  assert.equal(new Set(chapters.flatMap(chapter => chapter.levels.map(level => level.id))).size, 68);
  for (const chapter of chapters) {
    const boss = new BoardEngine(chapter.boss);
    assert.ok(boss.moves().length, chapter.boss.title);
    for (const level of chapter.levels) {
      assert.ok(level.instruction.split(/\s+/).length < 12, level.id);
      const puzzle = new Puzzle(level);
      assert.ok(puzzle.remaining >= 1 && puzzle.remaining <= 2, level.id);
      if (level.mode === 'standard') {
        assert.equal(puzzle.board.inCheck('w'), level.goal.type === 'escape', level.id);
        assert.equal(puzzle.board.inCheck('b'), false, level.id);
      }
      while (!puzzle.done && puzzle.remaining > 0) {
        const move = puzzle.hint();
        assert.ok(move, `${level.id} ${level.title}`);
        assert.ok(puzzle.tryMove(move).accepted, level.id);
      }
      assert.ok(puzzle.done, level.id);
    }
  }
});
