// Tablero interactivo táctil para móvil (toque para seleccionar -> toque para mover)

import {
  coordsToSquare,
  findKing,
  getLegalMoves,
  isInCheck,
  pieceColor,
} from './chess-engine.js';
import { getPieceSVG } from './pieces-svg.js';

export class ChessBoardUI {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.orientation = options.orientation || 'w';
    this.showCoords = options.showCoords !== false;
    this.interactive = options.interactive !== false;
    this.choosePromotion = Boolean(options.choosePromotion);
    this.onMove = options.onMove || (() => {});

    this.state = null;
    this.selectedSq = null;
    this.legalForSelected = [];
    this.extras = {
      lastMove: null,
      targets: [],
      highlights: [],
      hintFrom: null,
      hintTo: null,
    };
    this.pendingPromotionMoves = null;

    this.container.classList.add('chess-board-shell');
    this.buildGrid();
  }

  buildGrid() {
    this.container.innerHTML = '';
    this.gridEl = document.createElement('div');
    this.gridEl.className = 'chess-grid';
    this.container.appendChild(this.gridEl);

    this.promoEl = document.createElement('div');
    this.promoEl.className = 'promo-overlay hidden';
    this.container.appendChild(this.promoEl);
  }

  setOrientation(color) {
    this.orientation = color === 'b' ? 'b' : 'w';
    this.render();
  }

  setShowCoords(show) {
    this.showCoords = Boolean(show);
    this.render();
  }

  setInteractive(val) {
    this.interactive = Boolean(val);
    if (!this.interactive) this.clearSelection();
  }

  setState(state, extras = {}) {
    this.state = state;
    this.extras = {
      lastMove: extras.lastMove || null,
      targets: extras.targets || [],
      highlights: extras.highlights || [],
      hintFrom: extras.hintFrom || null,
      hintTo: extras.hintTo || null,
    };
    this.selectedSq = null;
    this.legalForSelected = [];
    this.hidePromotion();
    this.render();
  }

  setHint(fromSq, toSq = null) {
    this.extras.hintFrom = fromSq;
    this.extras.hintTo = toSq;
    this.render();
  }

  clearSelection() {
    this.selectedSq = null;
    this.legalForSelected = [];
    this.hidePromotion();
    this.render();
  }

  flashWrong(sq) {
    if (!sq) return;
    const el = this.gridEl.querySelector(`[data-sq="${sq}"]`);
    if (!el) return;
    el.classList.remove('wrong-square');
    void el.offsetWidth;
    el.classList.add('wrong-square');
    setTimeout(() => el.classList.remove('wrong-square'), 450);
  }

  showPromotionPicker(moves, color) {
    this.pendingPromotionMoves = moves;
    const pieces = color === 'w' ? ['Q', 'R', 'B', 'N'] : ['q', 'r', 'b', 'n'];
    const labels = { q: 'Dama', r: 'Torre', b: 'Alfil', n: 'Caballo' };

    this.promoEl.innerHTML = `
      <div class="promo-card">
        <div class="promo-title">Elige pieza para coronar</div>
        <div class="promo-choices">
          ${pieces.map((p) => {
            const code = p.toLowerCase();
            return `<button type="button" class="promo-btn" data-promo="${code}" aria-label="${labels[code]}">${getPieceSVG(p)}</button>`;
          }).join('')}
        </div>
      </div>
    `;
    this.promoEl.classList.remove('hidden');

    this.promoEl.querySelectorAll('.promo-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const code = btn.dataset.promo;
        const chosen = this.pendingPromotionMoves.find((m) => m.promotion === code) || this.pendingPromotionMoves[0];
        this.hidePromotion();
        if (chosen) this.onMove(chosen);
      });
    });
  }

  hidePromotion() {
    this.pendingPromotionMoves = null;
    if (this.promoEl) {
      this.promoEl.classList.add('hidden');
      this.promoEl.innerHTML = '';
    }
  }

  handleSquareTap(sq, r, c) {
    if (!this.interactive || !this.state) return;

    // Si el destino tocado es una jugada legal desde la casilla seleccionada
    if (this.selectedSq) {
      const matchingMoves = this.legalForSelected.filter((m) => m.to === sq);
      if (matchingMoves.length > 0) {
        if (matchingMoves.length > 1 && this.choosePromotion) {
          this.showPromotionPicker(matchingMoves, this.state.turn);
          return;
        }
        // En lecciones o cuando no hay selector, priorizamos la coronación a Dama
        const queenPromo = matchingMoves.find((m) => m.promotion === 'q');
        const chosen = queenPromo || matchingMoves[0];
        this.selectedSq = null;
        this.legalForSelected = [];
        this.onMove(chosen);
        return;
      }
    }

    // Si toca la misma casilla seleccionada, deseleccionar
    if (this.selectedSq === sq) {
      this.clearSelection();
      return;
    }

    const piece = this.state.board[r][c];
    if (piece && pieceColor(piece) === this.state.turn) {
      this.selectedSq = sq;
      this.legalForSelected = getLegalMoves(this.state, sq);
      this.render();
    } else {
      this.clearSelection();
    }
  }

  render() {
    if (!this.state) return;
    this.gridEl.innerHTML = '';

    const checkColor = isInCheck(this.state, this.state.turn) ? this.state.turn : null;
    const checkKingCoords = checkColor ? findKing(this.state, checkColor) : null;
    const checkKingSq = checkKingCoords ? coordsToSquare(checkKingCoords.r, checkKingCoords.c) : null;

    const legalTargets = new Set(this.legalForSelected.map((m) => m.to));
    const targetStars = new Set(this.extras.targets || []);
    const highlightSet = new Set(this.extras.highlights || []);
    const files = 'abcdefgh';

    for (let visualRow = 0; visualRow < 8; visualRow++) {
      for (let visualCol = 0; visualCol < 8; visualCol++) {
        const r = this.orientation === 'w' ? visualRow : 7 - visualRow;
        const c = this.orientation === 'w' ? visualCol : 7 - visualCol;
        const sq = coordsToSquare(r, c);
        const isLight = (r + c) % 2 === 0;
        const piece = this.state.board[r][c];

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `square ${isLight ? 'sq-light' : 'sq-dark'}`;
        cell.dataset.sq = sq;
        cell.setAttribute('aria-label', `Casilla ${sq}`);

        if (this.extras.lastMove && (this.extras.lastMove.from === sq || this.extras.lastMove.to === sq)) {
          cell.classList.add('sq-last-move');
        }
        if (this.selectedSq === sq) {
          cell.classList.add('sq-selected');
        }
        if (checkKingSq === sq) {
          cell.classList.add('sq-in-check');
        }
        if (highlightSet.has(sq)) {
          cell.classList.add('sq-highlight');
        }
        if (this.extras.hintFrom === sq) {
          cell.classList.add('sq-hint-from');
        }
        if (this.extras.hintTo === sq) {
          cell.classList.add('sq-hint-to');
        }

        // Coordenadas en los bordes del tablero
        if (this.showCoords) {
          if (visualCol === 0) {
            const rankLabel = document.createElement('span');
            rankLabel.className = 'coord-rank';
            rankLabel.textContent = String(8 - r);
            cell.appendChild(rankLabel);
          }
          if (visualRow === 7) {
            const fileLabel = document.createElement('span');
            fileLabel.className = 'coord-file';
            fileLabel.textContent = files[c];
            cell.appendChild(fileLabel);
          }
        }

        // Pieza SVG
        if (piece) {
          const pieceWrap = document.createElement('span');
          pieceWrap.className = 'piece-wrap';
          pieceWrap.innerHTML = getPieceSVG(piece);
          cell.appendChild(pieceWrap);
        }

        // Estrella dorada para objetivos de captura (Unidad 1)
        if (targetStars.has(sq)) {
          const star = document.createElement('span');
          star.className = 'target-badge';
          star.textContent = '★';
          cell.appendChild(star);
        }

        // Indicador de jugada legal
        if (legalTargets.has(sq)) {
          const dot = document.createElement('span');
          dot.className = piece ? 'legal-ring' : 'legal-dot';
          cell.appendChild(dot);
        }

        cell.addEventListener('click', () => this.handleSquareTap(sq, r, c));
        this.gridEl.appendChild(cell);
      }
    }
  }
}
