// Motor de ajedrez completo en JavaScript puro (ES6)
// Representación de tablero: board[row][col], fila 0 = rango 8, col 0 = columna 'a'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Tablas posicionales simples (perspectiva blancas, fila 0 = fila 8)
const PST_PAWN = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 25, 25, 10,  5,  5],
  [0,  0,  0, 22, 22,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0],
];

const PST_KNIGHT = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 10, 15, 15, 10,  0,-30],
  [-30,  5, 15, 20, 20, 15,  5,-30],
  [-30,  0, 15, 20, 20, 15,  0,-30],
  [-30,  5, 10, 15, 15, 10,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50],
];

const PST_BISHOP = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5, 10, 10,  5,  0,-10],
  [-10,  5,  5, 10, 10,  5,  5,-10],
  [-10,  0, 10, 10, 10, 10,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];

const PST_ROOK = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [5, 10, 10, 10, 10, 10, 10,  5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [0,  0,  0,  5,  5,  0,  0,  0],
];

const PST_QUEEN = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5,  5,  5,  5,  0,-10],
  [-5,   0,  5,  5,  5,  5,  0, -5],
  [0,    0,  5,  5,  5,  5,  0, -5],
  [-10,  5,  5,  5,  5,  5,  0,-10],
  [-10,  0,  5,  0,  0,  0,  0,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20],
];

const PST_KING = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [20,  20,  0,  0,  0,  0, 20, 20],
  [20,  30, 10,  0,  0, 10, 30, 20],
];

const PST_BY_TYPE = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING,
};

export function opposite(color) {
  return color === 'w' ? 'b' : 'w';
}

export function pieceColor(p) {
  if (!p) return null;
  return p === p.toUpperCase() ? 'w' : 'b';
}

export function pieceType(p) {
  if (!p) return null;
  return p.toLowerCase();
}

export function squareToCoords(sq) {
  if (typeof sq !== 'string' || sq.length !== 2) return null;
  const c = FILES.indexOf(sq[0]);
  const rank = parseInt(sq[1], 10);
  if (c < 0 || c > 7 || Number.isNaN(rank) || rank < 1 || rank > 8) return null;
  return { r: 8 - rank, c };
}

export function coordsToSquare(r, c) {
  if (r < 0 || r > 7 || c < 0 || c > 7) return null;
  return FILES[c] + String(8 - r);
}

export function cloneState(state) {
  return {
    board: state.board.map((row) => row.slice()),
    turn: state.turn,
    castling: { ...state.castling },
    ep: state.ep,
    halfmove: state.halfmove,
    fullmove: state.fullmove,
  };
}

export function fromFEN(fen) {
  const parts = String(fen).trim().split(/\s+/);
  const rows = parts[0].split('/');
  if (rows.length !== 8) {
    throw new Error(`FEN inválido: ${fen}`);
  }

  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        c += parseInt(ch, 10);
      } else {
        if (c > 7) throw new Error(`FEN inválido en fila ${r}: ${fen}`);
        board[r][c] = ch;
        c += 1;
      }
    }
    if (c !== 8) throw new Error(`FEN longitud incorrecta en fila ${r}: ${fen}`);
  }

  const turn = parts[1] === 'b' ? 'b' : 'w';
  const castlingStr = parts[2] || '-';
  const castling = {
    K: castlingStr.includes('K'),
    Q: castlingStr.includes('Q'),
    k: castlingStr.includes('k'),
    q: castlingStr.includes('q'),
  };
  const ep = parts[3] && parts[3] !== '-' ? parts[3] : null;
  const halfmove = parts[4] ? parseInt(parts[4], 10) || 0 : 0;
  const fullmove = parts[5] ? parseInt(parts[5], 10) || 1 : 1;

  return { board, turn, castling, ep, halfmove, fullmove };
}

export function toFEN(state) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let line = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          line += String(empty);
          empty = 0;
        }
        line += p;
      }
    }
    if (empty > 0) line += String(empty);
    rows.push(line);
  }

  let castling = '';
  if (state.castling.K) castling += 'K';
  if (state.castling.Q) castling += 'Q';
  if (state.castling.k) castling += 'k';
  if (state.castling.q) castling += 'q';
  if (!castling) castling = '-';

  return `${rows.join('/')} ${state.turn} ${castling} ${state.ep || '-'} ${state.halfmove} ${state.fullmove}`;
}

export function findKing(state, color) {
  const target = color === 'w' ? 'K' : 'k';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (state.board[r][c] === target) {
        return { r, c };
      }
    }
  }
  return null;
}

export function isSquareAttacked(state, r, c, byColor) {
  const board = state.board;

  // Peones
  const pawnChar = byColor === 'w' ? 'P' : 'p';
  const pawnDir = byColor === 'w' ? 1 : -1; // desde dónde ataca el peón hacia (r, c)
  const pr = r + pawnDir;
  if (pr >= 0 && pr < 8) {
    if (c - 1 >= 0 && board[pr][c - 1] === pawnChar) return true;
    if (c + 1 < 8 && board[pr][c + 1] === pawnChar) return true;
  }

  // Caballos
  const knightChar = byColor === 'w' ? 'N' : 'n';
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2],  [1, 2],  [2, -1],  [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === knightChar) {
      return true;
    }
  }

  // Rey
  const kingChar = byColor === 'w' ? 'K' : 'k';
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = r + dr;
      const kc = c + dc;
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8 && board[kr][kc] === kingChar) {
        return true;
      }
    }
  }

  // Alfiles y Dama (diagonales)
  const bishopChar = byColor === 'w' ? 'B' : 'b';
  const queenChar = byColor === 'w' ? 'Q' : 'q';
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p === bishopChar || p === queenChar) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Torres y Dama (ortogonales)
  const rookChar = byColor === 'w' ? 'R' : 'r';
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr][nc];
      if (p) {
        if (p === rookChar || p === queenChar) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function isInCheck(state, color) {
  const king = findKing(state, color);
  if (!king) return false; // Mini-tableros didácticos sin rey
  return isSquareAttacked(state, king.r, king.c, opposite(color));
}

function generatePseudoMoves(state, fromSq = null) {
  const moves = [];
  const turn = state.turn;
  const board = state.board;
  const enemy = opposite(turn);

  let minR = 0, maxR = 7, minC = 0, maxC = 7;
  if (fromSq) {
    const coords = squareToCoords(fromSq);
    if (!coords) return [];
    minR = maxR = coords.r;
    minC = maxC = coords.c;
  }

  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const piece = board[r][c];
      if (!piece || pieceColor(piece) !== turn) continue;

      const from = coordsToSquare(r, c);
      const type = pieceType(piece);

      if (type === 'p') {
        const dir = turn === 'w' ? -1 : 1;
        const startRow = turn === 'w' ? 6 : 1;
        const promoRow = turn === 'w' ? 0 : 7;

        // Avance 1 casilla
        const nr1 = r + dir;
        if (nr1 >= 0 && nr1 < 8 && !board[nr1][c]) {
          const to1 = coordsToSquare(nr1, c);
          if (nr1 === promoRow) {
            for (const prom of ['q', 'r', 'b', 'n']) {
              moves.push({ from, to: to1, piece, captured: null, promotion: prom, isCastle: false, isEnPassant: false });
            }
          } else {
            moves.push({ from, to: to1, piece, captured: null, promotion: null, isCastle: false, isEnPassant: false });
            // Avance 2 casillas desde fila inicial
            const nr2 = r + dir * 2;
            if (r === startRow && nr2 >= 0 && nr2 < 8 && !board[nr2][c]) {
              moves.push({ from, to: coordsToSquare(nr2, c), piece, captured: null, promotion: null, isCastle: false, isEnPassant: false });
            }
          }
        }

        // Capturas diagonales + al paso
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc < 0 || nc >= 8 || nr1 < 0 || nr1 >= 8) continue;
          const target = board[nr1][nc];
          const to = coordsToSquare(nr1, nc);
          if (target && pieceColor(target) === enemy) {
            if (nr1 === promoRow) {
              for (const prom of ['q', 'r', 'b', 'n']) {
                moves.push({ from, to, piece, captured: target, promotion: prom, isCastle: false, isEnPassant: false });
              }
            } else {
              moves.push({ from, to, piece, captured: target, promotion: null, isCastle: false, isEnPassant: false });
            }
          } else if (state.ep && state.ep === to) {
            const epPawn = board[r][nc];
            if (epPawn && pieceColor(epPawn) === enemy && pieceType(epPawn) === 'p') {
              moves.push({ from, to, piece, captured: epPawn, promotion: null, isCastle: false, isEnPassant: true });
            }
          }
        }
      } else if (type === 'n') {
        const offsets = [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2],  [1, 2],  [2, -1],  [2, 1],
        ];
        for (const [dr, dc] of offsets) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
          const target = board[nr][nc];
          if (!target || pieceColor(target) === enemy) {
            moves.push({ from, to: coordsToSquare(nr, nc), piece, captured: target || null, promotion: null, isCastle: false, isEnPassant: false });
          }
        }
      } else if (type === 'b' || type === 'r' || type === 'q') {
        const dirs = [];
        if (type === 'b' || type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        if (type === 'r' || type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);

        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const target = board[nr][nc];
            const to = coordsToSquare(nr, nc);
            if (!target) {
              moves.push({ from, to, piece, captured: null, promotion: null, isCastle: false, isEnPassant: false });
            } else {
              if (pieceColor(target) === enemy) {
                moves.push({ from, to, piece, captured: target, promotion: null, isCastle: false, isEnPassant: false });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (type === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
            const target = board[nr][nc];
            if (!target || pieceColor(target) === enemy) {
              moves.push({ from, to: coordsToSquare(nr, nc), piece, captured: target || null, promotion: null, isCastle: false, isEnPassant: false });
            }
          }
        }

        // Enroques
        const homeRow = turn === 'w' ? 7 : 0;
        const rookChar = turn === 'w' ? 'R' : 'r';
        if (r === homeRow && c === 4 && !isInCheck(state, turn)) {
          // Enroque corto
          const canShort = turn === 'w' ? state.castling.K : state.castling.k;
          if (
            canShort &&
            board[homeRow][7] === rookChar &&
            !board[homeRow][5] &&
            !board[homeRow][6] &&
            !isSquareAttacked(state, homeRow, 5, enemy) &&
            !isSquareAttacked(state, homeRow, 6, enemy)
          ) {
            moves.push({
              from,
              to: coordsToSquare(homeRow, 6),
              piece,
              captured: null,
              promotion: null,
              isCastle: true,
              isEnPassant: false,
            });
          }

          // Enroque largo
          const canLong = turn === 'w' ? state.castling.Q : state.castling.q;
          if (
            canLong &&
            board[homeRow][0] === rookChar &&
            !board[homeRow][1] &&
            !board[homeRow][2] &&
            !board[homeRow][3] &&
            !isSquareAttacked(state, homeRow, 3, enemy) &&
            !isSquareAttacked(state, homeRow, 2, enemy)
          ) {
            moves.push({
              from,
              to: coordsToSquare(homeRow, 2),
              piece,
              captured: null,
              promotion: null,
              isCastle: true,
              isEnPassant: false,
            });
          }
        }
      }
    }
  }

  return moves;
}

export function applyMove(state, move) {
  const next = cloneState(state);
  const from = squareToCoords(move.from);
  const to = squareToCoords(move.to);
  const piece = next.board[from.r][from.c];
  const color = pieceColor(piece);
  const type = pieceType(piece);

  next.board[from.r][from.c] = null;

  // En passant: quitar el peón capturado en la fila de origen
  if (move.isEnPassant) {
    next.board[from.r][to.c] = null;
  }

  // Promoción
  if (move.promotion) {
    next.board[to.r][to.c] = color === 'w' ? move.promotion.toUpperCase() : move.promotion.toLowerCase();
  } else {
    next.board[to.r][to.c] = piece;
  }

  // Enroque: mover también la torre
  if (move.isCastle) {
    const row = from.r;
    if (to.c === 6) {
      next.board[row][5] = next.board[row][7];
      next.board[row][7] = null;
    } else if (to.c === 2) {
      next.board[row][3] = next.board[row][0];
      next.board[row][0] = null;
    }
  }

  // Actualizar derechos de enroque
  if (type === 'k') {
    if (color === 'w') {
      next.castling.K = false;
      next.castling.Q = false;
    } else {
      next.castling.k = false;
      next.castling.q = false;
    }
  }
  if (move.from === 'h1' || move.to === 'h1') next.castling.K = false;
  if (move.from === 'a1' || move.to === 'a1') next.castling.Q = false;
  if (move.from === 'h8' || move.to === 'h8') next.castling.k = false;
  if (move.from === 'a8' || move.to === 'a8') next.castling.q = false;

  // Casilla al paso (ep)
  if (type === 'p' && Math.abs(to.r - from.r) === 2) {
    next.ep = coordsToSquare((from.r + to.r) / 2, from.c);
  } else {
    next.ep = null;
  }

  // Contadores
  if (type === 'p' || move.captured) {
    next.halfmove = 0;
  } else {
    next.halfmove += 1;
  }

  if (state.turn === 'b') {
    next.fullmove += 1;
  }

  next.turn = opposite(state.turn);
  return next;
}

export function getLegalMoves(state, fromSq = null) {
  const pseudo = generatePseudoMoves(state, fromSq);
  const moverColor = state.turn;
  return pseudo.filter((move) => {
    const next = applyMove(state, move);
    return !isInCheck(next, moverColor);
  });
}

export function moveToUCI(move) {
  return move.from + move.to + (move.promotion || '');
}

export function findMoveByUCI(state, uci) {
  if (!uci) return null;
  const clean = uci.trim().toLowerCase();
  const legal = getLegalMoves(state, clean.slice(0, 2));
  return legal.find((m) => moveToUCI(m) === clean) || null;
}

export function isCheckmate(state) {
  if (!isInCheck(state, state.turn)) return false;
  return getLegalMoves(state).length === 0;
}

export function isStalemate(state) {
  if (isInCheck(state, state.turn)) return false;
  return getLegalMoves(state).length === 0;
}

export function isInsufficientMaterial(state) {
  const pieces = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const t = pieceType(p);
      if (t === 'p' || t === 'r' || t === 'q') return false;
      if (t !== 'k') {
        pieces.push({ color: pieceColor(p), type: t, squareColor: (r + c) % 2 });
      }
    }
  }
  if (pieces.length <= 1) return true; // K vs K, K+N vs K, K+B vs K
  if (pieces.length === 2 && pieces[0].type === 'b' && pieces[1].type === 'b') {
    return pieces[0].squareColor === pieces[1].squareColor;
  }
  return false;
}

export function getGameStatus(state) {
  const legal = getLegalMoves(state);
  if (legal.length === 0) {
    if (isInCheck(state, state.turn)) return 'checkmate';
    return 'stalemate';
  }
  if (state.halfmove >= 100 || isInsufficientMaterial(state)) {
    return 'draw';
  }
  return 'playing';
}

const SAN_LETTER_ES = {
  p: '',
  n: 'C',
  b: 'A',
  r: 'T',
  q: 'D',
  k: 'R',
};

export function moveToSpanishSAN(state, move) {
  if (move.isCastle) {
    const next = applyMove(state, move);
    const suffix = isCheckmate(next) ? '#' : isInCheck(next, next.turn) ? '+' : '';
    return (move.to[0] === 'g' ? 'O-O' : 'O-O-O') + suffix;
  }

  const type = pieceType(move.piece);
  let san = SAN_LETTER_ES[type];

  if (type !== 'p') {
    const siblings = getLegalMoves(state).filter(
      (m) => pieceType(m.piece) === type && m.to === move.to && m.from !== move.from
    );
    if (siblings.length > 0) {
      const sameFile = siblings.some((m) => m.from[0] === move.from[0]);
      const sameRank = siblings.some((m) => m.from[1] === move.from[1]);
      if (!sameFile) {
        san += move.from[0];
      } else if (!sameRank) {
        san += move.from[1];
      } else {
        san += move.from;
      }
    }
  } else if (move.captured) {
    san += move.from[0];
  }

  if (move.captured) {
    san += 'x';
  }

  san += move.to;

  if (move.promotion) {
    san += '=' + SAN_LETTER_ES[move.promotion];
  }

  const next = applyMove(state, move);
  if (isCheckmate(next)) {
    san += '#';
  } else if (isInCheck(next, next.turn)) {
    san += '+';
  }

  return san;
}

export function evaluateBoard(state) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const color = pieceColor(p);
      const type = pieceType(p);
      const val = PIECE_VALUES[type] || 0;
      const pstRow = color === 'w' ? r : 7 - r;
      const pst = PST_BY_TYPE[type] ? PST_BY_TYPE[type][pstRow][c] : 0;
      if (color === 'w') {
        score += val + pst;
      } else {
        score -= val + pst;
      }
    }
  }
  return score;
}

export const BOT_ELO_LEVELS = [
  { elo: 400,  label: 'Novato',       desc: 'Muy suave, ideal para tus primeras partidas' },
  { elo: 600,  label: 'Principiante', desc: 'Comete despistes frecuentes' },
  { elo: 800,  label: 'Aprendiz',     desc: 'Aprovecha capturas directas' },
  { elo: 1000, label: 'Aficionado',   desc: 'Calcula tácticas simples' },
  { elo: 1200, label: 'Club',         desc: 'Juego sólido a 2 jugadas' },
  { elo: 1500, label: 'Avanzado',     desc: 'Cálculo más profundo y firme' },
];

function orderMoves(moves) {
  return moves.slice().sort((a, b) => {
    const scoreA = (a.captured ? PIECE_VALUES[pieceType(a.captured)] : 0) + (a.promotion ? 800 : 0);
    const scoreB = (b.captured ? PIECE_VALUES[pieceType(b.captured)] : 0) + (b.promotion ? 800 : 0);
    return scoreB - scoreA;
  });
}

function minimax(state, depth, alpha, beta, maximizingWhite, budget = null) {
  if (budget && ++budget.nodes >= budget.limit) {
    return evaluateBoard(state);
  }

  const legal = getLegalMoves(state);
  if (legal.length === 0) {
    if (isInCheck(state, state.turn)) {
      // Mate: preferimos mates más rápidos
      return state.turn === 'w' ? -90000 - depth : 90000 + depth;
    }
    return 0; // Ahogado
  }

  if (depth === 0) {
    return evaluateBoard(state);
  }

  const ordered = orderMoves(legal);

  if (maximizingWhite) {
    let best = -Infinity;
    for (const m of ordered) {
      const val = minimax(applyMove(state, m), depth - 1, alpha, beta, false, budget);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of ordered) {
      const val = minimax(applyMove(state, m), depth - 1, alpha, beta, true, budget);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

function scoreMovesAtDepth(state, depth, budget = null) {
  const legal = orderMoves(getLegalMoves(state));
  const isWhite = state.turn === 'w';
  return legal.map((move) => {
    const next = applyMove(state, move);
    const score = minimax(next, Math.max(0, depth - 1), -Infinity, Infinity, !isWhite, budget);
    return {
      move,
      scoreForMover: isWhite ? score : -score,
    };
  }).sort((a, b) => b.scoreForMover - a.scoreForMover);
}

export function chooseBotMove(state, eloOrLevel = 400) {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  // Compatibilidad con niveles antiguos 1/2/3 -> 400/800/1200
  const elo = eloOrLevel < 100
    ? (eloOrLevel <= 1 ? 400 : eloOrLevel === 2 ? 800 : 1200)
    : eloOrLevel;

  if (elo <= 400) {
    // Novato (400): muy amigable y permisivo
    const scored = scoreMovesAtDepth(state, 1);
    const mateMove = scored.find((s) => s.scoreForMover > 50000);
    if (mateMove) return mateMove.move;

    if (Math.random() < 0.3) {
      const pool = scored.slice(0, Math.min(4, scored.length));
      return pool[Math.floor(Math.random() * pool.length)].move;
    }
    const widePool = scored.slice(0, Math.min(Math.max(4, Math.ceil(scored.length * 0.85)), scored.length));
    return widePool[Math.floor(Math.random() * widePool.length)].move;
  }

  if (elo <= 600) {
    // Principiante (600): ve mates directos, mezcla jugadas buenas y despistes
    const scored = scoreMovesAtDepth(state, 1);
    const mateMove = scored.find((s) => s.scoreForMover > 50000);
    if (mateMove) return mateMove.move;

    if (Math.random() < 0.55) {
      const pool = scored.slice(0, Math.min(3, scored.length));
      return pool[Math.floor(Math.random() * pool.length)].move;
    }
    const widePool = scored.slice(0, Math.min(Math.max(4, Math.ceil(scored.length * 0.6)), scored.length));
    return widePool[Math.floor(Math.random() * widePool.length)].move;
  }

  if (elo <= 800) {
    // Aprendiz (800): aprovecha capturas directas con algo de variedad
    const scored = scoreMovesAtDepth(state, 1);
    const bestScore = scored[0].scoreForMover;
    if (Math.random() < 0.8) {
      const close = scored.filter((s) => bestScore - s.scoreForMover <= 80);
      const pool = close.slice(0, Math.min(2, close.length));
      return pool[Math.floor(Math.random() * pool.length)].move;
    }
    const pool = scored.slice(0, Math.min(4, scored.length));
    return pool[Math.floor(Math.random() * pool.length)].move;
  }

  if (elo <= 1000) {
    // Aficionado (1000): búsqueda de profundidad 2 con ligera imprecisión
    const scored = scoreMovesAtDepth(state, 2);
    const bestScore = scored[0].scoreForMover;
    const close = scored.filter((s) => bestScore - s.scoreForMover <= 60);
    const pool = close.slice(0, Math.min(3, close.length));
    return pool[Math.floor(Math.random() * pool.length)].move;
  }

  if (elo <= 1200) {
    // Club (1200): profundidad 2 sólida
    const scored = scoreMovesAtDepth(state, 2);
    const bestScore = scored[0].scoreForMover;
    const tied = scored.filter((s) => bestScore - s.scoreForMover <= 10);
    return tied[Math.floor(Math.random() * tied.length)].move;
  }

  // Avanzado (1500): profundidad 3 con poda alpha-beta y límite de nodos para respuesta rápida en móvil
  const budget = { nodes: 0, limit: 7000 };
  const scored = scoreMovesAtDepth(state, 3, budget);
  const bestScore = scored[0].scoreForMover;
  const tied = scored.filter((s) => s.scoreForMover === bestScore);
  return tied[Math.floor(Math.random() * tied.length)].move;
}

export function getHintForPosition(state) {
  const scored = scoreMovesAtDepth(state, 2);
  if (scored.length === 0) return null;

  const bestMove = scored[0].move;
  const next = applyMove(state, bestMove);
  let reason = 'Mejora el control del tablero y la actividad de tus piezas.';

  if (isCheckmate(next)) {
    reason = '¡Jaque mate directo! Termina la partida con esta jugada.';
  } else if (isInCheck(next, next.turn)) {
    reason = 'Da jaque al rey rival y gana iniciativa.';
  } else if (bestMove.promotion) {
    reason = '¡Corona tu peón para conseguir una pieza poderosa!';
  } else if (bestMove.isCastle) {
    reason = 'Enrócate para poner a tu rey a salvo y activar la torre.';
  } else if (bestMove.captured) {
    const capName = {
      p: 'un peón',
      n: 'un caballo',
      b: 'un alfil',
      r: 'una torre',
      q: 'la dama',
    }[pieceType(bestMove.captured)] || 'una pieza';
    reason = `Captura ${capName} para ganar ventaja material.`;
  } else if (['e4', 'd4', 'e5', 'd5', 'c4', 'f3', 'c3', 'f6', 'c6'].includes(bestMove.to)) {
    reason = 'Desarrolla o refuerza el control del centro.';
  }

  return {
    move: bestMove,
    san: moveToSpanishSAN(state, bestMove),
    reason,
  };
}
