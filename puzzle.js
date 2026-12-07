import { BoardEngine, opposite } from './board-engine.js';

export class Puzzle {
  constructor(level) {
    this.level = level;
    this.board = new BoardEngine(level);
    this.stars = new Set(level.goal.stars);
    this.remaining = level.moves ?? 1;
    this.done = false;
  }

  candidates(board, from) {
    const {piece, goal} = this.level;
    return board.moves(from).filter(move =>
      (!piece || move.piece === piece) && (!move.promotion || move.promotion === (goal.promotion ?? 'q')));
  }

  evaluate(board, move, stars) {
    const goal = this.level.goal;
    switch (goal.type) {
      case 'stars':
        stars.delete(move.to);
        return stars.size === 0;
      case 'capture':
        return move.to === goal.target && Boolean(move.captured);
      case 'advance':
        return move.to === goal.target;
      case 'promotion':
        return move.promotion === (goal.promotion ?? 'q');
      case 'check':
        return board.inCheck();
      case 'escape':
        if (board.inCheck(move.color)) return false;
        if (goal.escape === 'capture') return Boolean(move.captured);
        if (goal.escape === 'block') return move.piece !== 'k' && !move.captured;
        if (goal.escape === 'move') return move.piece === 'k' && !move.captured;
        return true;
      case 'mate':
        return board.outcome()?.reason === 'mate';
      case 'fork':
        return goal.targets.every(target => board.attacks(move.to, target));
      case 'pin':
        return move.to === goal.target && board.pinsKing(move.to, goal.pinned);
      default:
        throw new Error('Unknown puzzle objective');
    }
  }

  preview(board, move, stars) {
    const next = board.copy();
    const played = next.play(move);
    if (!played) return null;
    if (this.level.safe && next.attacked(played.to, opposite(played.color))) return null;
    const left = new Set(stars);
    const done = this.evaluate(next, played, left);
    if (!done && this.level.mode !== 'standard') next.active = played.color;
    return {board:next, move:played, stars:left, done};
  }

  findMove(board, stars, remaining) {
    if (remaining < 1) return null;
    for (const move of this.candidates(board)) {
      const next = this.preview(board, move, stars);
      if (next && (next.done || this.findMove(next.board, next.stars, remaining - 1))) return move;
    }
    return null;
  }

  hint() {
    return this.findMove(this.board, this.stars, this.remaining);
  }

  tryMove(move) {
    if (this.done || !this.remaining) return {accepted:false};
    const next = this.preview(this.board, move, this.stars);
    if (!next || (!next.done && !this.findMove(next.board, next.stars, this.remaining - 1))) return {accepted:false};
    Object.assign(this, {board:next.board, stars:next.stars, done:next.done, remaining:this.remaining - 1});
    return {accepted:true, ...next};
  }
}

export function botMove(board, random = Math.random) {
  const moves = board.moves();
  if (!moves.length) return null;
  if (random() < (board.config.botRandom ?? 0.72)) return moves[Math.floor(random() * moves.length)];
  const values = {p:1, n:3, b:3, r:5, q:9};
  const rated = moves.map(move => ({move, score:(values[move.captured] ?? 0) + (move.promotion ? 4 : 0) + random() * 2.5}));
  return rated.reduce((best, candidate) => candidate.score > best.score ? candidate : best).move;
}
