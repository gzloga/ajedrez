import {
  BOT_ELO_LEVELS,
  START_FEN,
  applyMove,
  chooseBotMove,
  fromFEN,
  getGameStatus,
  getHintForPosition,
  getLegalMoves,
  isCheckmate,
  isInCheck,
  moveToSpanishSAN,
  moveToUCI,
  findMoveByUCI,
  pieceColor,
  pieceType,
} from './chess-engine.js';
import { ChessBoardUI } from './board-ui.js';
import { UNITS, getAllLessons, getLessonById } from './curriculum.js';
import { SoundFX } from './sound.js';
import {
  getNextRecommendedLessonId,
  getUserLevel,
  isLessonUnlocked,
  loadProgress,
  recordExerciseSolved,
  recordGameResult,
  recordLessonComplete,
  resetProgress,
  saveProgress,
} from './storage.js';

const ALL_LESSONS = getAllLessons();

let progress = loadProgress();
SoundFX.setMuted(!progress.settings.sound);

// Estado global de navegación y vistas
let currentTab = 'learn';
let deferredInstallPrompt = null;

// Estado de la lección activa
let activeLesson = null;
let activeUnit = null;
let lessonSession = null;
let lessonBoard = null;
let demoBoard = null;

// Estado de la partida contra la máquina
let playBoard = null;
let playState = null;
let playHistory = [];
let playPlayerColor = 'w';
let playBotThinking = false;
let playGameRecorded = false;

// Referencias DOM
const el = {
  topBar: document.getElementById('top-bar'),
  bottomNav: document.getElementById('bottom-nav'),
  statStreak: document.getElementById('stat-streak'),
  statXP: document.getElementById('stat-xp'),
  btnSoundQuick: document.getElementById('btn-sound-quick'),

  viewLearn: document.getElementById('view-learn'),
  viewLesson: document.getElementById('view-lesson'),
  viewPlay: document.getElementById('view-play'),
  viewProfile: document.getElementById('view-profile'),

  dailyXpText: document.getElementById('daily-xp-text'),
  dailyGoalText: document.getElementById('daily-goal-text'),
  dailyProgressFill: document.getElementById('daily-progress-fill'),
  btnContinueNext: document.getElementById('btn-continue-next'),
  installBanner: document.getElementById('install-banner'),
  btnInstallPwa: document.getElementById('btn-install-pwa'),
  learningPath: document.getElementById('learning-path'),

  btnExitLesson: document.getElementById('btn-exit-lesson'),
  lessonProgressFill: document.getElementById('lesson-progress-fill'),
  lessonHearts: document.getElementById('lesson-hearts'),
  lessonIntroCard: document.getElementById('lesson-intro-card'),
  introUnitBadge: document.getElementById('intro-unit-badge'),
  introIcon: document.getElementById('intro-icon'),
  introTitle: document.getElementById('intro-title'),
  introText: document.getElementById('intro-text'),
  introDemoWrap: document.getElementById('intro-demo-wrap'),
  introDemoBoard: document.getElementById('intro-demo-board'),
  introTip: document.getElementById('intro-tip'),
  btnStartExercises: document.getElementById('btn-start-exercises'),

  lessonStage: document.getElementById('lesson-stage'),
  coachAvatar: document.getElementById('coach-avatar'),
  exerciseCounter: document.getElementById('exercise-counter'),
  exercisePrompt: document.getElementById('exercise-prompt'),
  lessonBoardContainer: document.getElementById('lesson-board'),
  quizOptions: document.getElementById('quiz-options'),
  btnLessonHint: document.getElementById('btn-lesson-hint'),
  btnLessonReset: document.getElementById('btn-lesson-reset'),

  feedbackSheet: document.getElementById('feedback-sheet'),
  feedbackBadge: document.getElementById('feedback-badge'),
  feedbackText: document.getElementById('feedback-text'),
  btnFeedbackNext: document.getElementById('btn-feedback-next'),

  lessonCompleteCard: document.getElementById('lesson-complete-card'),
  completeStars: document.getElementById('complete-stars'),
  completeSubtitle: document.getElementById('complete-subtitle'),
  rewardXP: document.getElementById('reward-xp'),
  rewardStreak: document.getElementById('reward-streak'),
  btnCompleteDone: document.getElementById('btn-complete-done'),

  playBoardContainer: document.getElementById('play-board'),
  botEloSelector: document.getElementById('bot-elo-selector'),
  playPlayerElo: document.getElementById('play-player-elo'),
  playBotDesc: document.getElementById('play-bot-desc'),
  playTurnBadge: document.getElementById('play-turn-badge'),
  playMaterialBadge: document.getElementById('play-material-badge'),
  playHintBanner: document.getElementById('play-hint-banner'),
  playMovesTicker: document.getElementById('play-moves-ticker'),
  btnPlayHint: document.getElementById('btn-play-hint'),
  btnPlayUndo: document.getElementById('btn-play-undo'),
  btnPlayFlip: document.getElementById('btn-play-flip'),
  btnPlayNew: document.getElementById('btn-play-new'),
  gameOverModal: document.getElementById('game-over-modal'),
  gameOverTitle: document.getElementById('game-over-title'),
  gameOverDesc: document.getElementById('game-over-desc'),
  btnGameOverNew: document.getElementById('btn-game-over-new'),

  profileRankTitle: document.getElementById('profile-rank-title'),
  profileLevelNum: document.getElementById('profile-level-num'),
  profileXpTotal: document.getElementById('profile-xp-total'),
  profileEloBadge: document.getElementById('profile-elo-badge'),
  profileLevelFill: document.getElementById('profile-level-fill'),
  profileNextLevel: document.getElementById('profile-next-level'),
  profElo: document.getElementById('prof-elo'),
  profBestElo: document.getElementById('prof-best-elo'),
  profStreak: document.getElementById('prof-streak'),
  profBestStreak: document.getElementById('prof-best-streak'),
  profLessons: document.getElementById('prof-lessons'),
  profWins: document.getElementById('prof-wins'),
  toggleSound: document.getElementById('toggle-sound'),
  toggleCoords: document.getElementById('toggle-coords'),
  toggleUnlockAll: document.getElementById('toggle-unlock-all'),
  btnResetProgress: document.getElementById('btn-reset-progress'),
};

// ---------------- INICIALIZACIÓN ----------------
function init() {
  registerServiceWorker();
  setupInstallPrompt();
  bindEvents();
  refreshHeaderStats();
  renderLearningPath();
  renderProfile();
  initPlayGame();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    el.installBanner.classList.remove('hidden');
  });

  el.btnInstallPwa.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch {
      // ignorar
    }
    deferredInstallPrompt = null;
    el.installBanner.classList.add('hidden');
  });
}

function bindEvents() {
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  el.btnSoundQuick.addEventListener('click', () => {
    progress.settings.sound = !progress.settings.sound;
    SoundFX.setMuted(!progress.settings.sound);
    saveProgress(progress);
    refreshHeaderStats();
    el.toggleSound.checked = progress.settings.sound;
  });

  el.btnContinueNext.addEventListener('click', () => {
    const nextId = getNextRecommendedLessonId(ALL_LESSONS, progress);
    if (nextId) startLesson(nextId);
  });

  el.btnExitLesson.addEventListener('click', exitLesson);
  el.btnStartExercises.addEventListener('click', beginExercises);
  el.btnLessonHint.addEventListener('click', handleLessonHint);
  el.btnLessonReset.addEventListener('click', resetCurrentExercise);
  el.btnCompleteDone.addEventListener('click', exitLesson);

  // Jugar vs Bot (selector de ELO)
  renderBotEloSelector();

  el.btnPlayHint.addEventListener('click', showPlayHint);
  el.btnPlayUndo.addEventListener('click', undoPlayMove);
  el.btnPlayFlip.addEventListener('click', () => {
    playPlayerColor = playPlayerColor === 'w' ? 'b' : 'w';
    initPlayGame();
  });
  el.btnPlayNew.addEventListener('click', initPlayGame);
  el.btnGameOverNew.addEventListener('click', initPlayGame);

  // Perfil
  el.toggleSound.addEventListener('change', () => {
    progress.settings.sound = el.toggleSound.checked;
    SoundFX.setMuted(!progress.settings.sound);
    saveProgress(progress);
    refreshHeaderStats();
  });

  el.toggleCoords.addEventListener('change', () => {
    progress.settings.coords = el.toggleCoords.checked;
    saveProgress(progress);
    if (lessonBoard) lessonBoard.setShowCoords(progress.settings.coords);
    if (playBoard) playBoard.setShowCoords(progress.settings.coords);
  });

  el.toggleUnlockAll.addEventListener('change', () => {
    progress.settings.unlockAll = el.toggleUnlockAll.checked;
    saveProgress(progress);
    renderLearningPath();
  });

  let resetArmed = false;
  el.btnResetProgress.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      el.btnResetProgress.textContent = 'Toca de nuevo para confirmar reinicio';
      setTimeout(() => {
        resetArmed = false;
        el.btnResetProgress.textContent = 'Reiniciar todo el progreso';
      }, 3500);
      return;
    }
    resetArmed = false;
    el.btnResetProgress.textContent = 'Reiniciar todo el progreso';
    progress = resetProgress();
    SoundFX.setMuted(!progress.settings.sound);
    refreshHeaderStats();
    renderLearningPath();
    renderProfile();
  });
}

function switchTab(tab) {
  currentTab = tab;
  el.topBar.classList.remove('hidden');
  el.bottomNav.classList.remove('hidden');
  el.viewLesson.classList.add('hidden');

  el.viewLearn.classList.toggle('hidden', tab !== 'learn');
  el.viewPlay.classList.toggle('hidden', tab !== 'play');
  el.viewProfile.classList.toggle('hidden', tab !== 'profile');

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  if (tab === 'learn') renderLearningPath();
  if (tab === 'profile') renderProfile();
}

function refreshHeaderStats() {
  el.statStreak.textContent = String(progress.streak);
  el.statXP.textContent = String(progress.xp);
  el.btnSoundQuick.textContent = progress.settings.sound ? '🔊' : '🔇';

  const goal = progress.dailyGoal || 50;
  const pct = Math.min(100, Math.round((progress.dailyXP / goal) * 100));
  el.dailyXpText.textContent = String(progress.dailyXP);
  el.dailyGoalText.textContent = String(goal);
  el.dailyProgressFill.style.width = `${pct}%`;
}

// ---------------- RUTA DE APRENDIZAJE ----------------
function renderLearningPath() {
  const nextId = getNextRecommendedLessonId(ALL_LESSONS, progress);
  el.learningPath.innerHTML = '';

  UNITS.forEach((unit) => {
    const unitEl = document.createElement('div');
    unitEl.className = 'unit-card';

    const header = document.createElement('div');
    header.className = 'unit-header';
    header.style.background = `linear-gradient(135deg, ${unit.color}, ${unit.accent})`;
    header.innerHTML = `
      <div class="unit-tag">Unidad ${unit.number}</div>
      <h2 class="unit-title">${unit.title}</h2>
      <p class="unit-subtitle">${unit.subtitle}</p>
    `;
    unitEl.appendChild(header);

    const nodesWrap = document.createElement('div');
    nodesWrap.className = 'unit-nodes';

    unit.lessons.forEach((lesson, idx) => {
      const unlocked = isLessonUnlocked(lesson.id, ALL_LESSONS, progress);
      const completed = progress.completedLessons[lesson.id];
      const isCurrent = lesson.id === nextId && unlocked;

      const wrap = document.createElement('div');
      const offsetMod = idx % 4;
      const offsetClass = offsetMod === 1 ? 'offset-left' : offsetMod === 3 ? 'offset-right' : '';
      wrap.className = `path-node-wrap ${offsetClass}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'path-node-btn';
      if (!unlocked) btn.classList.add('locked');
      if (isCurrent) btn.classList.add('current');
      btn.disabled = !unlocked;
      btn.style.background = unit.color;
      btn.style.color = '#ffffff';
      btn.style.boxShadow = `0 5px 0 ${unit.accent}`;
      btn.setAttribute('aria-label', `${lesson.title}${unlocked ? '' : ' (bloqueada)'}`);
      btn.innerHTML = unlocked ? lesson.icon : '🔒';

      if (unlocked) {
        btn.addEventListener('click', () => startLesson(lesson.id));
      }

      const title = document.createElement('div');
      title.className = 'node-title';
      title.textContent = lesson.title;

      const stars = document.createElement('div');
      stars.className = 'node-stars';
      const starCount = completed ? completed.stars : 0;
      stars.innerHTML = [1, 2, 3]
        .map((n) => `<span class="${n <= starCount ? 'star-on' : ''}">★</span>`)
        .join('');

      wrap.appendChild(btn);
      wrap.appendChild(title);
      wrap.appendChild(stars);
      nodesWrap.appendChild(wrap);
    });

    unitEl.appendChild(nodesWrap);
    el.learningPath.appendChild(unitEl);
  });
}

// ---------------- LECCIÓN INTERACTIVA ----------------
function startLesson(lessonId) {
  const found = getLessonById(lessonId);
  if (!found) return;

  activeLesson = found.lesson;
  activeUnit = found.unit;
  lessonSession = {
    index: 0,
    mistakes: 0,
    hintLevel: 0,
    state: null,
    remainingTargets: new Set(),
    sequenceStep: 0,
    locked: false,
  };

  el.topBar.classList.add('hidden');
  el.bottomNav.classList.add('hidden');
  el.viewLearn.classList.add('hidden');
  el.viewPlay.classList.add('hidden');
  el.viewProfile.classList.add('hidden');
  el.viewLesson.classList.remove('hidden');

  el.lessonCompleteCard.classList.add('hidden');
  el.lessonStage.classList.add('hidden');
  el.feedbackSheet.classList.add('hidden');
  el.lessonIntroCard.classList.remove('hidden');

  el.introUnitBadge.textContent = `Unidad ${activeUnit.number}`;
  el.introIcon.textContent = activeLesson.icon;
  el.introTitle.textContent = activeLesson.title;
  el.introText.textContent = activeLesson.intro.text;
  el.introTip.textContent = `💡 Consejo: ${activeLesson.intro.tip}`;
  el.coachAvatar.textContent = activeLesson.icon;

  if (activeLesson.intro.demoFen) {
    el.introDemoWrap.classList.remove('hidden');
    demoBoard = new ChessBoardUI(el.introDemoBoard, {
      orientation: 'w',
      showCoords: false,
      interactive: true,
      onMove: (move) => {
        SoundFX.playMove();
        const next = applyMove(demoBoard.state, move);
        next.turn = 'w';
        demoBoard.setState(next);
      },
    });
    demoBoard.setState(fromFEN(activeLesson.intro.demoFen), {
      highlights: activeLesson.intro.highlightSquares || [],
    });
  } else {
    el.introDemoWrap.classList.add('hidden');
  }

  updateLessonHeader();
}

function exitLesson() {
  activeLesson = null;
  lessonSession = null;
  el.feedbackSheet.classList.add('hidden');
  switchTab(currentTab === 'play' || currentTab === 'profile' ? currentTab : 'learn');
}

function beginExercises() {
  el.lessonIntroCard.classList.add('hidden');
  el.lessonStage.classList.remove('hidden');

  lessonBoard = new ChessBoardUI(el.lessonBoardContainer, {
    orientation: 'w',
    showCoords: progress.settings.coords,
    interactive: true,
    choosePromotion: false,
    onMove: handleLessonBoardMove,
  });

  loadCurrentExercise();
}

function updateLessonHeader() {
  if (!activeLesson || !lessonSession) return;
  const total = activeLesson.exercises.length;
  const pct = Math.round((lessonSession.index / total) * 100);
  el.lessonProgressFill.style.width = `${pct}%`;
  const heartsLeft = Math.max(0, 3 - lessonSession.mistakes);
  el.lessonHearts.textContent = String(heartsLeft);
}

function loadCurrentExercise() {
  const ex = activeLesson.exercises[lessonSession.index];
  lessonSession.hintLevel = 0;
  lessonSession.sequenceStep = 0;
  lessonSession.locked = false;
  lessonSession.state = fromFEN(ex.fen);
  lessonSession.remainingTargets = new Set(ex.targets || []);

  el.feedbackSheet.classList.add('hidden');
  el.exerciseCounter.textContent = `Ejercicio ${lessonSession.index + 1} de ${activeLesson.exercises.length}`;
  el.exercisePrompt.textContent = ex.prompt;
  el.btnLessonHint.disabled = false;
  el.btnLessonReset.classList.toggle('hidden', ex.type !== 'capture_targets');

  updateLessonHeader();

  const orientation = ex.playerColor || lessonSession.state.turn || 'w';
  lessonBoard.setOrientation(orientation);
  lessonBoard.setInteractive(ex.type !== 'quiz');
  lessonBoard.setState(lessonSession.state, {
    targets: Array.from(lessonSession.remainingTargets),
    highlights: ex.highlightSquares || [],
  });

  if (ex.type === 'quiz') {
    el.quizOptions.classList.remove('hidden');
    renderQuizOptions(ex);
  } else {
    el.quizOptions.classList.add('hidden');
    el.quizOptions.innerHTML = '';
  }
}

function resetCurrentExercise() {
  if (!activeLesson || !lessonSession) return;
  loadCurrentExercise();
}

function renderQuizOptions(ex) {
  el.quizOptions.innerHTML = '';
  ex.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiz-option-btn';
    btn.textContent = optText;
    btn.addEventListener('click', () => {
      if (lessonSession.locked) return;
      if (idx === ex.correctIndex) {
        btn.classList.add('correct');
        markExerciseSuccess(ex.explanation);
      } else {
        btn.classList.add('wrong');
        btn.disabled = true;
        recordLessonMistake('Esa no es la respuesta correcta. ¡Prueba otra opción!');
      }
    });
    el.quizOptions.appendChild(btn);
  });
}

function handleLessonBoardMove(move) {
  if (!activeLesson || !lessonSession || lessonSession.locked) return;
  const ex = activeLesson.exercises[lessonSession.index];
  const uci = moveToUCI(move);

  if (ex.type === 'capture_targets') {
    const next = applyMove(lessonSession.state, move);
    if (lessonSession.remainingTargets.has(move.to)) {
      lessonSession.remainingTargets.delete(move.to);
      SoundFX.playCapture();
    } else {
      SoundFX.playMove();
    }

    if (lessonSession.remainingTargets.size === 0) {
      lessonBoard.setState(next, { lastMove: move, targets: [] });
      markExerciseSuccess(ex.explanation);
      return;
    }

    // Mantener el turno del jugador para encadenar capturas
    next.turn = ex.playerColor;
    next.ep = null;
    lessonSession.state = next;
    lessonBoard.setState(next, {
      lastMove: move,
      targets: Array.from(lessonSession.remainingTargets),
    });
    return;
  }

  if (ex.type === 'find_move') {
    const next = applyMove(lessonSession.state, move);
    const isMatch =
      (ex.acceptedMoves && ex.acceptedMoves.includes(uci)) ||
      (ex.anyCheckmate && isCheckmate(next)) ||
      (ex.anyLegalEscape && !isInCheck(next, ex.playerColor));

    if (isMatch) {
      if (isCheckmate(next) || isInCheck(next, next.turn)) SoundFX.playCheck();
      else if (move.captured) SoundFX.playCapture();
      else SoundFX.playMove();

      lessonBoard.setState(next, { lastMove: move });
      markExerciseSuccess(ex.explanation);
    } else {
      lessonBoard.flashWrong(move.to);
      lessonBoard.clearSelection();
      recordLessonMistake('Esa jugada no resuelve el reto. Observa bien o pulsa 💡 Pista.');
    }
    return;
  }

  if (ex.type === 'sequence') {
    const step = ex.steps[lessonSession.sequenceStep];
    if (!step || !step.acceptedMoves.includes(uci)) {
      lessonBoard.flashWrong(move.to);
      lessonBoard.clearSelection();
      recordLessonMistake('No es esa jugada. Busca la continuación forzada.');
      return;
    }

    let next = applyMove(lessonSession.state, move);
    if (isCheckmate(next) || isInCheck(next, next.turn)) SoundFX.playCheck();
    else if (move.captured) SoundFX.playCapture();
    else SoundFX.playMove();

    lessonSession.state = next;
    lessonBoard.setState(next, { lastMove: move });

    if (step.reply) {
      lessonSession.locked = true;
      setTimeout(() => {
        if (!lessonSession) return;
        const replyMove = findMoveByUCI(lessonSession.state, step.reply);
        if (replyMove) {
          lessonSession.state = applyMove(lessonSession.state, replyMove);
          SoundFX.playMove();
          lessonBoard.setState(lessonSession.state, { lastMove: replyMove });
        }
        lessonSession.sequenceStep += 1;
        lessonSession.locked = false;
      }, 360);
    } else {
      lessonSession.sequenceStep += 1;
      if (lessonSession.sequenceStep >= ex.steps.length) {
        markExerciseSuccess(ex.explanation);
      }
    }
  }
}

function handleLessonHint() {
  if (!activeLesson || !lessonSession || lessonSession.locked) return;
  const ex = activeLesson.exercises[lessonSession.index];
  lessonSession.hintLevel += 1;

  let firstUCI = null;
  if (ex.type === 'capture_targets' && ex.solutionPath?.length) {
    firstUCI = ex.solutionPath[0];
  } else if (ex.type === 'find_move' && ex.acceptedMoves?.length) {
    firstUCI = ex.acceptedMoves[0];
  } else if (ex.type === 'sequence' && ex.steps?.[lessonSession.sequenceStep]?.acceptedMoves?.length) {
    firstUCI = ex.steps[lessonSession.sequenceStep].acceptedMoves[0];
  }

  if (firstUCI && ex.type !== 'quiz') {
    const fromSq = firstUCI.slice(0, 2);
    const toSq = lessonSession.hintLevel >= 2 ? firstUCI.slice(2, 4) : null;
    lessonBoard.setHint(fromSq, toSq);
  }

  el.exercisePrompt.textContent = `${ex.prompt} — 💡 ${ex.hint}`;
}

function recordLessonMistake(message) {
  lessonSession.mistakes += 1;
  SoundFX.playError();
  updateLessonHeader();
  showFeedback(false, 'Casi... ¡inténtalo otra vez!', message, 'Seguir intentando', () => {
    el.feedbackSheet.classList.add('hidden');
  });
}

function markExerciseSuccess(explanation) {
  lessonSession.locked = true;
  lessonBoard.setInteractive(false);
  recordExerciseSolved(progress);
  SoundFX.playSuccess();

  const isLast = lessonSession.index + 1 >= activeLesson.exercises.length;
  showFeedback(true, '¡Muy bien!', explanation, isLast ? 'Finalizar lección' : 'Siguiente ejercicio', () => {
    el.feedbackSheet.classList.add('hidden');
    lessonSession.index += 1;
    if (lessonSession.index >= activeLesson.exercises.length) {
      finishLesson();
    } else {
      loadCurrentExercise();
    }
  });
}

function showFeedback(isCorrect, title, text, btnText, onAction) {
  el.feedbackSheet.classList.remove('hidden', 'is-correct', 'is-wrong');
  el.feedbackSheet.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
  el.feedbackBadge.textContent = isCorrect ? `✓ ${title}` : `✕ ${title}`;
  el.feedbackText.textContent = text;
  el.btnFeedbackNext.textContent = btnText;
  el.btnFeedbackNext.className = `btn-3d btn-block ${isCorrect ? 'btn-emerald' : 'btn-coral'}`;
  el.btnFeedbackNext.onclick = onAction;
}

function finishLesson() {
  el.lessonProgressFill.style.width = '100%';
  el.lessonStage.classList.add('hidden');
  el.lessonCompleteCard.classList.remove('hidden');

  const mistakes = lessonSession.mistakes;
  const stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
  const xpEarned = activeLesson.xpReward;
  const result = recordLessonComplete(progress, activeLesson.id, stars, xpEarned);

  SoundFX.playComplete();
  refreshHeaderStats();

  el.completeStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  el.completeSubtitle.textContent = result.levelUp
    ? `¡Subiste a Nivel ${result.newLevel.level}: ${result.newLevel.title}!`
    : `Dominaste "${activeLesson.title}".`;
  el.rewardXP.textContent = `+${xpEarned} XP`;
  el.rewardStreak.textContent = `🔥 ${result.newStreak}`;
}

// ---------------- JUGAR CONTRA LA MÁQUINA ----------------
function renderBotEloSelector() {
  const currentElo = progress.settings.botElo || 400;
  el.botEloSelector.innerHTML = '';

  BOT_ELO_LEVELS.forEach((tier) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `elo-btn${tier.elo === currentElo ? ' active' : ''}`;
    btn.dataset.botElo = String(tier.elo);
    btn.innerHTML = `
      <span class="elo-btn-num">${tier.elo}</span>
      <span class="elo-btn-lbl">${tier.label}</span>
    `;
    btn.addEventListener('click', () => {
      progress.settings.botElo = tier.elo;
      saveProgress(progress);
      updateBotEloUI();
    });
    el.botEloSelector.appendChild(btn);
  });

  updateBotEloUI();
}

function updateBotEloUI() {
  const currentElo = progress.settings.botElo || 400;
  const tier = BOT_ELO_LEVELS.find((t) => t.elo === currentElo) || BOT_ELO_LEVELS[0];

  el.botEloSelector.querySelectorAll('.elo-btn').forEach((btn) => {
    btn.classList.toggle('active', parseInt(btn.dataset.botElo, 10) === tier.elo);
  });

  el.playPlayerElo.textContent = `Tu ELO: ${progress.elo || 400}`;
  el.playBotDesc.textContent = `Rival ${tier.elo} ELO (${tier.label}): ${tier.desc}`;
}

function initPlayGame() {
  playState = fromFEN(START_FEN);
  playHistory = [];
  playBotThinking = false;
  playGameRecorded = false;

  el.gameOverModal.classList.add('hidden');
  el.playHintBanner.classList.add('hidden');

  updateBotEloUI();

  if (!playBoard) {
    playBoard = new ChessBoardUI(el.playBoardContainer, {
      orientation: playPlayerColor,
      showCoords: progress.settings.coords,
      interactive: true,
      choosePromotion: true,
      onMove: handlePlayMove,
    });
  } else {
    playBoard.setOrientation(playPlayerColor);
    playBoard.setShowCoords(progress.settings.coords);
  }

  updatePlayUI();

  if (playState.turn !== playPlayerColor) {
    triggerBotTurn();
  }
}

function handlePlayMove(move) {
  if (playBotThinking || playState.turn !== playPlayerColor) return;
  if (getGameStatus(playState) !== 'playing') return;

  el.playHintBanner.classList.add('hidden');
  const san = moveToSpanishSAN(playState, move);
  playHistory.push({ state: playState, move, san });
  playState = applyMove(playState, move);

  playMoveSound(playState, move);
  updatePlayUI(move);

  const status = getGameStatus(playState);
  if (status !== 'playing') {
    handlePlayGameOver(status);
    return;
  }

  triggerBotTurn();
}

function triggerBotTurn() {
  playBotThinking = true;
  playBoard.setInteractive(false);
  updatePlayTurnText();

  setTimeout(() => {
    const elo = progress.settings.botElo || 400;
    const botMove = chooseBotMove(playState, elo);
    if (botMove) {
      const san = moveToSpanishSAN(playState, botMove);
      playHistory.push({ state: playState, move: botMove, san });
      playState = applyMove(playState, botMove);
      playMoveSound(playState, botMove);
      updatePlayUI(botMove);
    }

    playBotThinking = false;
    const status = getGameStatus(playState);
    if (status !== 'playing') {
      handlePlayGameOver(status);
    } else {
      playBoard.setInteractive(true);
      updatePlayTurnText();
    }
  }, 380);
}

function playMoveSound(stateAfter, move) {
  if (isInCheck(stateAfter, stateAfter.turn)) SoundFX.playCheck();
  else if (move.captured) SoundFX.playCapture();
  else SoundFX.playMove();
}

function updatePlayUI(lastMove = null) {
  playBoard.setState(playState, { lastMove });
  playBoard.setInteractive(!playBotThinking && playState.turn === playPlayerColor && getGameStatus(playState) === 'playing');
  updatePlayTurnText();
  updateMaterialBadge();

  if (playHistory.length === 0) {
    el.playMovesTicker.textContent =
      playPlayerColor === 'w'
        ? 'Juegas con Blancas. Toca un peón o un caballo para empezar.'
        : 'Juegas con Negras. La máquina hará la primera jugada.';
  } else {
    const pairs = [];
    for (let i = 0; i < playHistory.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const wSan = playHistory[i]?.san || '';
      const bSan = playHistory[i + 1]?.san || '';
      pairs.push(`${num}. ${wSan}${bSan ? ' ' + bSan : ''}`);
    }
    el.playMovesTicker.textContent = pairs.slice(-6).join('   ');
    el.playMovesTicker.scrollLeft = el.playMovesTicker.scrollWidth;
  }

  el.btnPlayUndo.disabled = playBotThinking || playHistory.length === 0;
}

function updatePlayTurnText() {
  const status = getGameStatus(playState);
  if (status !== 'playing') {
    el.playTurnBadge.textContent = 'Partida finalizada';
    return;
  }
  if (playBotThinking) {
    el.playTurnBadge.textContent = 'La máquina está pensando...';
  } else {
    const colorName = playPlayerColor === 'w' ? 'Blancas' : 'Negras';
    const checkSuffix = isInCheck(playState, playPlayerColor) ? ' · ¡En Jaque!' : '';
    el.playTurnBadge.textContent = `Tu turno (${colorName})${checkSuffix}`;
  }
}

function updateMaterialBadge() {
  const vals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let whitePts = 0;
  let blackPts = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = playState.board[r][c];
      if (!p) continue;
      const v = vals[pieceType(p)] || 0;
      if (pieceColor(p) === 'w') whitePts += v;
      else blackPts += v;
    }
  }
  const diff = playPlayerColor === 'w' ? whitePts - blackPts : blackPts - whitePts;
  if (diff > 0) el.playMaterialBadge.textContent = `Ventaja +${diff}`;
  else if (diff < 0) el.playMaterialBadge.textContent = `Desventaja ${diff}`;
  else el.playMaterialBadge.textContent = 'Igualado';
}

function showPlayHint() {
  if (playBotThinking || playState.turn !== playPlayerColor) return;
  if (getGameStatus(playState) !== 'playing') return;
  const hint = getHintForPosition(playState);
  if (!hint) return;
  playBoard.setHint(hint.move.from, hint.move.to);
  el.playHintBanner.textContent = `💡 Sugerencia (${hint.san}): ${hint.reason}`;
  el.playHintBanner.classList.remove('hidden');
}

function undoPlayMove() {
  if (playBotThinking || playHistory.length === 0) return;
  el.gameOverModal.classList.add('hidden');
  el.playHintBanner.classList.add('hidden');

  // Retrocedemos hasta el turno del jugador
  while (playHistory.length > 0) {
    const popped = playHistory.pop();
    playState = popped.state;
    if (playState.turn === playPlayerColor) break;
  }

  const lastEntry = playHistory[playHistory.length - 1];
  updatePlayUI(lastEntry ? lastEntry.move : null);
}

function handlePlayGameOver(status) {
  playBoard.setInteractive(false);
  el.gameOverModal.classList.remove('hidden');

  let outcome = 'draw';
  let xp = 10;
  let title = 'Tablas (Empate)';
  let desc = 'Buena partida. ¡Sigue practicando para ganar la próxima!';

  if (status === 'checkmate') {
    const loser = playState.turn;
    const won = loser !== playPlayerColor;
    if (won) {
      outcome = 'win';
      xp = 30;
      title = '¡Jaque Mate! ¡Ganaste!';
      desc = `Excelente partida.`;
      SoundFX.playComplete();
    } else {
      outcome = 'loss';
      xp = 5;
      title = 'Jaque Mate de la máquina';
      desc = 'No pasa nada, cada partida enseña algo nuevo.';
      SoundFX.playError();
    }
  } else if (status === 'stalemate') {
    outcome = 'draw';
    xp = 10;
    title = 'Empate por Rey Ahogado';
    desc = 'El bando al turno no tenía jugadas legales sin estar en jaque.';
  }

  if (!playGameRecorded) {
    playGameRecorded = true;
    const oppElo = progress.settings.botElo || 400;
    const eloRes = recordGameResult(progress, outcome, xp, oppElo);
    const sign = eloRes.eloDelta >= 0 ? `+${eloRes.eloDelta}` : String(eloRes.eloDelta);
    desc += ` Tu ELO: ${eloRes.eloBefore} → ${eloRes.eloAfter} (${sign}) · +${xp} XP`;
    refreshHeaderStats();
    updateBotEloUI();
  }

  el.gameOverTitle.textContent = title;
  el.gameOverDesc.textContent = desc;
}

// ---------------- PERFIL ----------------
function renderProfile() {
  const levelInfo = getUserLevel(progress.xp);
  el.profileRankTitle.textContent = levelInfo.title;
  el.profileLevelNum.textContent = String(levelInfo.level);
  el.profileXpTotal.textContent = String(progress.xp);
  el.profileEloBadge.textContent = String(progress.elo || 400);
  el.profileLevelFill.style.width = `${levelInfo.progressPct}%`;
  el.profileNextLevel.textContent =
    levelInfo.progressPct >= 100
      ? '¡Has alcanzado el rango máximo!'
      : `Faltan ${Math.max(0, levelInfo.nextLevelXP - progress.xp)} XP para el siguiente nivel`;

  const completedCount = Object.keys(progress.completedLessons).length;
  el.profElo.textContent = String(progress.elo || 400);
  el.profBestElo.textContent = String(progress.bestElo || progress.elo || 400);
  el.profStreak.textContent = String(progress.streak);
  el.profBestStreak.textContent = String(progress.bestStreak);
  el.profLessons.textContent = `${completedCount}/${ALL_LESSONS.length}`;
  el.profWins.textContent = String(progress.stats.gamesWon);

  el.toggleSound.checked = Boolean(progress.settings.sound);
  el.toggleCoords.checked = Boolean(progress.settings.coords);
  el.toggleUnlockAll.checked = Boolean(progress.settings.unlockAll);
}

init();
