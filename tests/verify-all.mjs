import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOT_ELO_LEVELS,
  START_FEN,
  applyMove,
  chooseBotMove,
  findMoveByUCI,
  fromFEN,
  getGameStatus,
  getHintForPosition,
  getLegalMoves,
  isCheckmate,
  isInCheck,
  isStalemate,
  moveToSpanishSAN,
  moveToUCI,
  toFEN,
} from '../js/chess-engine.js';
import { UNITS, getAllLessons } from '../js/curriculum.js';
import {
  calculateNewElo,
  createDefaultProgress,
  getUserLevel,
  isLessonUnlocked,
  recordGameResult,
  recordLessonComplete,
} from '../js/storage.js';

test('Motor: posición inicial tiene 20 jugadas legales', () => {
  const state = fromFEN(START_FEN);
  const moves = getLegalMoves(state);
  assert.equal(moves.length, 20);
  assert.equal(toFEN(state), START_FEN);
});

test('Motor: detecta Jaque Mate del Pastor', () => {
  let state = fromFEN(START_FEN);
  for (const uci of ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']) {
    const move = findMoveByUCI(state, uci);
    assert.ok(move, `Jugada esperada legal: ${uci}`);
    state = applyMove(state, move);
  }
  assert.equal(isCheckmate(state), true);
  assert.equal(getGameStatus(state), 'checkmate');
});

test('Motor: detecta Rey Ahogado (stalemate)', () => {
  const state = fromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(isInCheck(state, 'b'), false);
  assert.equal(isStalemate(state), true);
  assert.equal(getGameStatus(state), 'stalemate');
});

test('Motor: enroque legal y bloqueo si pasa por casilla atacada', () => {
  const canCastle = fromFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.ok(findMoveByUCI(canCastle, 'e1g1'), 'Enroque corto debe ser legal');
  assert.ok(findMoveByUCI(canCastle, 'e1c1'), 'Enroque largo debe ser legal');

  // Alfil negro en c4 ataca f1 (paso del enroque corto)
  const blockedCastle = fromFEN('4k3/8/8/8/2b5/8/8/R3K2R w KQ - 0 1');
  assert.equal(findMoveByUCI(blockedCastle, 'e1g1'), null, 'No debe permitir enrocar pasando por jaque en f1');
});

test('Motor: captura al paso (en passant) y coronación', () => {
  const epState = fromFEN('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
  const epMove = findMoveByUCI(epState, 'e5d6');
  assert.ok(epMove);
  assert.equal(epMove.isEnPassant, true);
  const afterEp = applyMove(epState, epMove);
  assert.equal(afterEp.board[3][3], null, 'El peón negro en d5 debe desaparecer tras captura al paso');

  const promoState = fromFEN('7k/P7/8/8/8/8/8/4K3 w - - 0 1');
  const promoQ = findMoveByUCI(promoState, 'a7a8q');
  const promoN = findMoveByUCI(promoState, 'a7a8n');
  assert.ok(promoQ && promoN);
  assert.equal(applyMove(promoState, promoQ).board[0][0], 'Q');
  assert.equal(applyMove(promoState, promoN).board[0][0], 'N');
});

test('Motor: pieza clavada no puede descubrir jaque a su propio Rey', () => {
  const pinned = fromFEN('4r2k/8/8/8/8/8/4R3/4K3 w - - 0 1');
  const rookMoves = getLegalMoves(pinned, 'e2').map(moveToUCI);
  assert.ok(rookMoves.includes('e2e8'));
  assert.equal(rookMoves.includes('e2d2'), false, 'La torre clavada no puede salir de la columna e');
});

test('Motor: mini-tableros sin reyes funcionan sin lanzar errores', () => {
  const mini = fromFEN('8/8/p7/8/8/8/8/R7 w - - 0 1');
  assert.equal(isInCheck(mini, 'w'), false);
  const move = findMoveByUCI(mini, 'a1a6');
  assert.ok(move);
  const next = applyMove(mini, move);
  assert.equal(next.board[2][0], 'R');
});

test('Currículum: 5 unidades, 18 lecciones y todos los ejercicios son válidos y resolubles', () => {
  assert.equal(UNITS.length, 5);
  const lessons = getAllLessons();
  assert.equal(lessons.length, 18);

  const ids = new Set();
  for (const lesson of lessons) {
    assert.ok(!ids.has(lesson.id), `ID duplicado: ${lesson.id}`);
    ids.add(lesson.id);
    assert.ok(lesson.title.length > 0);
    assert.ok(lesson.intro.text.length > 0);
    assert.ok(lesson.exercises.length >= 3, `Lección ${lesson.id} debe tener al menos 3 ejercicios`);

    for (let i = 0; i < lesson.exercises.length; i++) {
      const ex = lesson.exercises[i];
      const tag = `${lesson.id} #${i + 1}`;
      assert.ok(ex.prompt && ex.hint && ex.explanation, `Faltan textos en ${tag}`);
      let state = fromFEN(ex.fen);

      if (ex.type === 'capture_targets') {
        const remaining = new Set(ex.targets);
        assert.ok(ex.solutionPath && ex.solutionPath.length > 0, `Falta solutionPath en ${tag}`);
        for (const uci of ex.solutionPath) {
          const m = findMoveByUCI(state, uci);
          assert.ok(m, `Jugada ilegal "${uci}" en ${tag}`);
          remaining.delete(m.to);
          state = applyMove(state, m);
          state.turn = ex.playerColor;
          state.ep = null;
        }
        assert.equal(remaining.size, 0, `solutionPath no captura todos los objetivos en ${tag}`);
      } else if (ex.type === 'find_move') {
        assert.ok(ex.acceptedMoves && ex.acceptedMoves.length > 0, `Faltan acceptedMoves en ${tag}`);
        for (const uci of ex.acceptedMoves) {
          const m = findMoveByUCI(state, uci);
          assert.ok(m, `acceptedMove ilegal "${uci}" en ${tag}`);
          const next = applyMove(state, m);
          if (ex.anyCheckmate) {
            assert.equal(isCheckmate(next), true, `Se esperaba mate tras "${uci}" en ${tag}`);
          }
        }
      } else if (ex.type === 'sequence') {
        assert.ok(ex.steps && ex.steps.length >= 2, `Secuencia corta en ${tag}`);
        let seqState = state;
        for (let sIdx = 0; sIdx < ex.steps.length; sIdx++) {
          const step = ex.steps[sIdx];
          const chosenUCI = step.acceptedMoves.find((u) => findMoveByUCI(seqState, u));
          assert.ok(chosenUCI, `Ninguna jugada legal en paso ${sIdx + 1} de ${tag}`);
          const m = findMoveByUCI(seqState, chosenUCI);
          seqState = applyMove(seqState, m);
          if (step.reply) {
            const r = findMoveByUCI(seqState, step.reply);
            assert.ok(r, `Respuesta rival ilegal "${step.reply}" en paso ${sIdx + 1} de ${tag}`);
            seqState = applyMove(seqState, r);
          }
        }
      } else if (ex.type === 'quiz') {
        assert.ok(Array.isArray(ex.options) && ex.options.length >= 2, `Opciones inválidas en ${tag}`);
        assert.ok(ex.correctIndex >= 0 && ex.correctIndex < ex.options.length, `correctIndex fuera de rango en ${tag}`);
      } else {
        assert.fail(`Tipo desconocido "${ex.type}" en ${tag}`);
      }
    }
  }
});

test('Bot IA y Pistas devuelven jugadas válidas en los 6 niveles ELO (400-1500)', () => {
  assert.deepEqual(
    BOT_ELO_LEVELS.map((t) => t.elo),
    [400, 600, 800, 1000, 1200, 1500]
  );

  const mid = fromFEN('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6');
  for (const tier of BOT_ELO_LEVELS) {
    const startMs = Date.now();
    const move = chooseBotMove(mid, tier.elo);
    const elapsed = Date.now() - startMs;
    assert.ok(move, `Bot ELO ${tier.elo} debe devolver una jugada`);
    assert.ok(findMoveByUCI(mid, moveToUCI(move)), `Bot ELO ${tier.elo} devolvió jugada ilegal`);
    assert.ok(elapsed < 1500, `Bot ELO ${tier.elo} tardó demasiado: ${elapsed}ms`);
  }

  const hint = getHintForPosition(mid);
  assert.ok(hint && hint.move && hint.reason.length > 0);
  assert.ok(moveToSpanishSAN(mid, hint.move).length > 0);
});

test('Progreso: todas las lecciones desbloqueadas por defecto, modo secuencial y cálculo ELO', () => {
  const lessons = getAllLessons();
  const prog = createDefaultProgress();

  assert.equal(prog.settings.unlockAll, true);
  assert.equal(prog.elo, 400);
  for (const l of lessons) {
    assert.equal(isLessonUnlocked(l.id, lessons, prog), true, `Lección ${l.id} debe estar desbloqueada`);
  }

  // Cuando el usuario activa modo secuencial (unlockAll: false)
  prog.settings.unlockAll = false;
  assert.equal(isLessonUnlocked('u1-torre', lessons, prog), true);
  assert.equal(isLessonUnlocked('u1-alfil', lessons, prog), false);

  const res = recordLessonComplete(prog, 'u1-torre', 3, 20);
  assert.equal(res.xpEarned, 20);
  assert.equal(res.newStreak, 1);
  assert.equal(isLessonUnlocked('u1-alfil', lessons, prog), true);
  assert.equal(getUserLevel(20).title, 'Peón Novato');
  assert.equal(getUserLevel(60).title, 'Peón Curioso');

  // Cálculo ELO en partidas
  const winVs600 = calculateNewElo(400, 600, 1);
  assert.ok(winVs600.eloAfter > 400 && winVs600.eloDelta > 16);

  const eloAfterWin = recordGameResult(prog, 'win', 30, 600);
  assert.equal(prog.elo, eloAfterWin.eloAfter);
  assert.equal(prog.bestElo, eloAfterWin.eloAfter);

  const eloAfterLoss = recordGameResult(prog, 'loss', 5, 400);
  assert.ok(eloAfterLoss.eloAfter < eloAfterWin.eloAfter);
  assert.equal(prog.bestElo, eloAfterWin.eloAfter);
});
