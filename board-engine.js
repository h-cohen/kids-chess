export const opposite = color => color === 'w' ? 'b' : 'w';

const files = 'abcdefgh';
const name = (x, y) => files[x] + (y + 1);
const coords = square => [files.indexOf(square[0]), Number(square[1]) - 1];
const diagonal = [[1,1], [1,-1], [-1,1], [-1,-1]];
const straight = [[0,1], [0,-1], [1,0], [-1,0]];
const adjacent = [...straight, ...diagonal];
const knight = [[1,2], [2,1], [2,-1], [1,-2], [-1,-2], [-2,-1], [-2,1], [-1,2]];
const directions = {b: diagonal, r: straight, q: adjacent, k: adjacent, n: knight};
let Chess;

export function installChess(constructor) {
  Chess = constructor;
}

export class BoardEngine {
  constructor(config, state) {
    this.config = config;
    [this.cols, this.rows] = config.boardSize;
    this.standard = config.mode === 'standard' && this.cols === 8 && this.rows === 8;
    this.royal = config.mode === 'standard';
    if (this.standard) {
      if (!Chess) throw new Error('Chess library unavailable');
      this.chess = new Chess(state?.fen ?? config.fen);
    } else {
      this.pieces = {...(state?.pieces ?? config.pieces)};
      this.active = state?.turn ?? config.turn ?? 'w';
      this.enPassant = state?.enPassant;
      this.quietMoves = state?.quietMoves ?? 0;
    }
    this.lastMove = state?.lastMove;
    this.history = state?.history ?? new Map();
    if (!this.standard && !state) this.recordPosition();
  }

  get turn() {
    return this.chess?.turn() ?? this.active;
  }

  get(square) {
    if (!this.standard) return this.pieces[square];
    const piece = this.chess.get(square);
    return piece ? piece.color + piece.type : undefined;
  }

  entries() {
    if (!this.standard) return Object.entries(this.pieces);
    return this.chess.board().flat().filter(Boolean).map(piece => [piece.square, piece.color + piece.type]);
  }

  copy() {
    return new BoardEngine(this.config, {
      fen: this.chess?.fen(), pieces: this.pieces, turn: this.active,
      enPassant: this.enPassant, quietMoves: this.quietMoves, lastMove: this.lastMove,
      history: new Map(this.history),
    });
  }

  recordPosition() {
    const position = JSON.stringify([this.active, this.enPassant, Object.entries(this.pieces).sort()]);
    this.repetitions = (this.history.get(position) ?? 0) + 1;
    this.history.set(position, this.repetitions);
  }

  inside(x, y) {
    return x >= 0 && x < this.cols && y >= 0 && y < this.rows;
  }

  gridMoves(from, attackOnly = false) {
    const piece = this.get(from);
    if (!piece) return [];
    const [color, type] = piece;
    const [x,y] = coords(from);
    const moves = [];
    const add = (to, extras = {}) => {
      const move = {from, to, color, piece: type, captured: this.get(to)?.[1], ...extras};
      if (!attackOnly && type === 'p' && Number(to[1]) === (color === 'w' ? this.rows : 1)) {
        for (const promotion of ['q','r','b','n']) moves.push({...move, promotion});
      } else {
        moves.push(move);
      }
    };
    if (type === 'p') {
      const forward = color === 'w' ? 1 : -1;
      const next = y + forward;
      if (!attackOnly && this.inside(x, next) && !this.get(name(x, next))) {
        add(name(x, next));
        const second = next + forward;
        const home = color === 'w' ? 1 : this.rows - 2;
        if (this.config.pawnsDouble && y === home && this.inside(x, second) && !this.get(name(x, second))) {
          add(name(x, second), {double: true});
        }
      }
      for (const step of [-1, 1]) {
        const file = x + step;
        if (!this.inside(file, next)) continue;
        const to = name(file, next);
        const target = this.get(to);
        if (attackOnly || (target && target[0] !== color)) add(to);
        else if (!target && this.enPassant === to && this.get(name(file, y)) === opposite(color) + 'p') {
          add(to, {captured: 'p', captureSquare: name(file, y)});
        }
      }
      return moves;
    }
    for (const [dx,dy] of directions[type]) {
      for (let tx = x + dx, ty = y + dy; this.inside(tx,ty); tx += dx, ty += dy) {
        const to = name(tx, ty);
        const target = this.get(to);
        if (attackOnly || target?.[0] !== color) add(to);
        if (target || type === 'n' || type === 'k') break;
      }
    }
    return moves;
  }

  attacks(from, to) {
    const color = this.get(from)?.[0];
    if (!color) return false;
    return this.standard
      ? this.chess.attackers(to, color).includes(from)
      : this.gridMoves(from, true).some(move => move.to === to);
  }

  attacked(square, color) {
    return this.standard ? this.chess.isAttacked(square, color)
      : this.entries().some(([from, piece]) => piece[0] === color && this.attacks(from, square));
  }

  pinsKing(from, pinned) {
    const enemy = this.get(pinned)?.[0];
    if (!enemy || enemy === this.get(from)?.[0] || !this.attacks(from, pinned)) return false;
    const king = this.entries().find(([,piece]) => piece === enemy + 'k')?.[0];
    if (!king || pinned === king || this.attacks(from, king)) return false;
    const copy = this.copy();
    if (copy.standard) copy.chess.remove(pinned);
    else delete copy.pieces[pinned];
    return copy.attacks(from, king);
  }

  inCheck(color = this.turn) {
    if (this.standard && color === this.turn) return this.chess.isCheck();
    const king = this.entries().find(([, piece]) => piece === color + 'k');
    return Boolean(king && this.attacked(king[0], opposite(color)));
  }

  moves(from) {
    if (from && this.get(from)?.[0] !== this.turn) return [];
    if (this.standard) return this.chess.moves({verbose:true, ...(from && {square:from})});
    const sources = from ? [from] : this.entries().filter(([,piece]) => piece[0] === this.turn).map(([sq]) => sq);
    const candidates = sources.flatMap(square => this.gridMoves(square));
    if (!this.royal) return candidates;
    return candidates.filter(move => {
      if (move.captured === 'k') return false;
      const copy = this.copy();
      copy.applyGrid(move);
      return !copy.inCheck(move.color);
    });
  }

  play({from, to, promotion}) {
    const move = this.moves(from).find(candidate => candidate.to === to &&
      (candidate.promotion ?? '') === (promotion ?? (candidate.promotion ? 'q' : '')));
    if (!move) return null;
    if (this.standard) this.chess.move({from, to, promotion:move.promotion});
    else {
      this.applyGrid(move);
      this.recordPosition();
    }
    this.lastMove = move;
    return move;
  }

  applyGrid(move) {
    delete this.pieces[move.from];
    if (move.captureSquare) delete this.pieces[move.captureSquare];
    this.pieces[move.to] = move.color + (move.promotion ?? move.piece);
    this.active = opposite(move.color);
    this.quietMoves = move.captured || move.piece === 'p' ? 0 : this.quietMoves + 1;
    this.enPassant = move.double ? move.from[0] + ((Number(move.from[1]) + Number(move.to[1])) / 2) : undefined;
  }

  outcome() {
    const enemy = this.turn;
    const mover = opposite(enemy);
    if (this.standard) {
      if (this.chess.isCheckmate()) return {winner:mover, reason:'mate'};
      if (this.chess.isDraw()) return {winner:null, reason:this.chess.isStalemate() ? 'stalemate' : 'draw'};
      return null;
    }
    if (!this.royal && this.config.mode !== 'puzzle') {
      if (!this.entries().some(([, piece]) => piece[0] === enemy)) return {winner:mover, reason:'pieces'};
      if (this.config.win === 'queen' && this.lastMove?.captured === 'q') return {winner:mover, reason:'queen'};
      if (this.config.mode === 'breakthrough' && this.lastMove?.promotion) return {winner:mover, reason:'promotion'};
    }
    if (!this.moves().length) {
      return this.royal && this.inCheck() ? {winner:mover, reason:'mate'} : {winner:null, reason:'stalemate'};
    }
    if (this.royal) {
      const material = this.entries().filter(([,piece]) => piece[1] !== 'k');
      if (!material.length || (material.length === 1 && 'bn'.includes(material[0][1][1]))) return {winner:null, reason:'draw'};
    }
    if (this.repetitions >= 3 || this.quietMoves >= 100) return {winner:null, reason:'draw'};
    return null;
  }
}
