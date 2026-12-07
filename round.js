import { BoardEngine } from './board-engine.js';
import { Puzzle } from './puzzle.js';

export function createRound(activity, index, saved) {
  const puzzle = activity.goal ? new Puzzle(activity) : null;
  const game = {
    activity, index, puzzle, board:puzzle?.board ?? new BoardEngine(activity),
    clean:true, message:'', moves:[], captures:{w:0,b:0},
  };
  if (saved?.id !== activity.id || !Array.isArray(saved.moves)) return game;
  game.clean = saved.clean !== false;
  for (const move of saved.moves) {
    if (!move || !/^[a-h][1-8]$/.test(move.from) || !/^[a-h][1-8]$/.test(move.to) ||
        !playRoundMove(game, move).accepted) return createRound(activity, index);
  }
  return game;
}

export function playRoundMove(game, move) {
  if (game.puzzle) {
    const result = game.puzzle.tryMove(move);
    if (!result.accepted) return result;
    game.board = game.puzzle.board;
  } else {
    const played = game.board.play(move);
    if (!played) return {accepted:false};
    if (played.captured) game.captures[played.color]++;
  }
  const {from,to,promotion} = move;
  game.moves.push(promotion ? {from,to,promotion} : {from,to});
  return {accepted:true, done:game.puzzle?.done ?? false};
}

export function roundOutcome(game) {
  const goal = game.activity.practiceGoal;
  if (goal) {
    if (goal.captures && game.captures.w >= goal.captures) return {winner:'w',reason:'practice'};
    if (goal.captures && game.captures.b >= goal.captures) return {winner:'b',reason:'practice'};
    if (goal.check && game.board.turn === 'b' && game.board.inCheck()) return {winner:'w',reason:'practice'};
  }
  const outcome = game.board.outcome();
  if (outcome || !goal?.turns || game.moves.length < goal.turns * 2) return outcome;
  if (goal.captures && game.captures.w !== game.captures.b) {
    return {winner:game.captures.w > game.captures.b ? 'w' : 'b',reason:'practice'};
  }
  return {winner:null,reason:'draw'};
}
