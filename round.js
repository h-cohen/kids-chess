import { BoardEngine } from './board-engine.js';
import { Puzzle } from './puzzle.js';

export function createRound(activity, index, saved) {
  const puzzle = activity.number ? new Puzzle(activity) : null;
  const game = {
    activity, index, puzzle, board:puzzle?.board ?? new BoardEngine(activity),
    clean:true, message:'', moves:[],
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
  } else if (!game.board.play(move)) {
    return {accepted:false};
  }
  const {from,to,promotion} = move;
  game.moves.push(promotion ? {from,to,promotion} : {from,to});
  return {accepted:true, done:game.puzzle?.done ?? false};
}
