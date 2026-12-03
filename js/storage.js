// Persistencia en localStorage y lógica de gamificación (racha, XP, niveles)

const STORAGE_KEY = 'ajedrez_paso_v1';

const LEVELS = [
  { minXP: 0,    title: 'Peón Novato' },
  { minXP: 60,   title: 'Peón Curioso' },
  { minXP: 140,  title: 'Guardián de Torre' },
  { minXP: 240,  title: 'Jinete del Tablero' },
  { minXP: 360,  title: 'Alfil Táctico' },
  { minXP: 500,  title: 'Estratega Real' },
  { minXP: 700,  title: 'Maestro del Tablero' },
  { minXP: 950,  title: 'Gran Maestro' },
];

export function todayLocalISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function yesterdayLocalISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayLocalISO(d);
}

export function createDefaultProgress() {
  return {
    schemaVersion: 2,
    xp: 0,
    dailyXP: 0,
    dailyDate: todayLocalISO(),
    dailyGoal: 50,
    streak: 0,
    bestStreak: 0,
    lastStreakDate: null,
    elo: 400,
    bestElo: 400,
    completedLessons: {}, // { [lessonId]: { stars: 1..3, bestCompletedAt: iso } }
    stats: {
      exercisesSolved: 0,
      gamesPlayed: 0,
      gamesWon: 0,
    },
    settings: {
      sound: true,
      coords: true,
      unlockAll: true,
      botElo: 400,
    },
  };
}

export function loadProgress() {
  const defaults = createDefaultProgress();
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);

    const merged = {
      ...defaults,
      ...parsed,
      completedLessons: { ...(parsed.completedLessons || {}) },
      stats: { ...defaults.stats, ...(parsed.stats || {}) },
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
    };

    let needsSave = false;

    // Migración desde v1: desbloquear todas las lecciones y asignar ELO inicial
    if (!parsed.schemaVersion || parsed.schemaVersion < 2) {
      merged.schemaVersion = 2;
      merged.settings.unlockAll = true;
      if (parsed.settings && !parsed.settings.botElo && parsed.settings.botLevel) {
        const lvl = parsed.settings.botLevel;
        merged.settings.botElo = lvl <= 1 ? 400 : lvl === 2 ? 800 : 1200;
      }
      needsSave = true;
    }

    if (typeof merged.elo !== 'number' || Number.isNaN(merged.elo)) {
      merged.elo = 400;
      needsSave = true;
    }
    if (typeof merged.bestElo !== 'number' || Number.isNaN(merged.bestElo)) {
      merged.bestElo = Math.max(400, merged.elo);
      needsSave = true;
    }

    const today = todayLocalISO();
    if (merged.dailyDate !== today) {
      merged.dailyDate = today;
      merged.dailyXP = 0;
    }

    // Si la última racha activa fue antes de ayer, la racha actual vuelve a 0
    if (merged.lastStreakDate && merged.lastStreakDate !== today && merged.lastStreakDate !== yesterdayLocalISO()) {
      merged.streak = 0;
    }

    if (needsSave) saveProgress(merged);
    return merged;
  } catch {
    return defaults;
  }
}

export function saveProgress(progress) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    }
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

export function resetProgress() {
  const fresh = createDefaultProgress();
  saveProgress(fresh);
  return fresh;
}

export function getUserLevel(xp) {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].minXP) idx = i;
  }
  const current = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const level = idx + 1;

  if (!next) {
    return {
      level,
      title: current.title,
      currentXP: xp,
      nextLevelXP: current.minXP,
      progressPct: 100,
    };
  }

  const span = next.minXP - current.minXP;
  const gained = xp - current.minXP;
  const progressPct = Math.max(0, Math.min(100, Math.round((gained / span) * 100)));

  return {
    level,
    title: current.title,
    currentXP: xp,
    nextLevelXP: next.minXP,
    progressPct,
  };
}

function updateStreakForToday(progress) {
  const today = todayLocalISO();
  const yesterday = yesterdayLocalISO();
  let streakIncreased = false;

  if (progress.lastStreakDate !== today) {
    if (progress.lastStreakDate === yesterday) {
      progress.streak += 1;
    } else {
      progress.streak = 1;
    }
    progress.lastStreakDate = today;
    if (progress.streak > progress.bestStreak) {
      progress.bestStreak = progress.streak;
    }
    streakIncreased = true;
  }
  return streakIncreased;
}

export function recordLessonComplete(progress, lessonId, stars, xpEarned) {
  const prevLevel = getUserLevel(progress.xp).level;
  const today = todayLocalISO();
  if (progress.dailyDate !== today) {
    progress.dailyDate = today;
    progress.dailyXP = 0;
  }

  const prevLesson = progress.completedLessons[lessonId];
  const bestStars = Math.max(prevLesson ? prevLesson.stars : 0, stars);
  progress.completedLessons[lessonId] = {
    stars: bestStars,
    bestCompletedAt: new Date().toISOString(),
  };

  progress.xp += xpEarned;
  progress.dailyXP += xpEarned;
  const streakIncreased = updateStreakForToday(progress);
  saveProgress(progress);

  const levelInfo = getUserLevel(progress.xp);
  return {
    xpEarned,
    newStreak: progress.streak,
    streakIncreased,
    levelUp: levelInfo.level > prevLevel,
    newLevel: levelInfo,
  };
}

export function recordExerciseSolved(progress) {
  progress.stats.exercisesSolved += 1;
  saveProgress(progress);
}

export function calculateNewElo(playerElo, opponentElo, score) {
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  const delta = Math.round(32 * (score - expected));
  const nextElo = Math.max(100, playerElo + delta);
  return {
    eloBefore: playerElo,
    eloAfter: nextElo,
    eloDelta: nextElo - playerElo,
  };
}

export function recordGameResult(progress, outcome, xpEarned = 0, opponentElo = null) {
  const today = todayLocalISO();
  if (progress.dailyDate !== today) {
    progress.dailyDate = today;
    progress.dailyXP = 0;
  }

  const normalized =
    outcome === true ? 'win' : outcome === false ? 'loss' : outcome;

  progress.stats.gamesPlayed += 1;
  if (normalized === 'win') progress.stats.gamesWon += 1;
  if (xpEarned > 0) {
    progress.xp += xpEarned;
    progress.dailyXP += xpEarned;
    updateStreakForToday(progress);
  }

  const oppElo = opponentElo || progress.settings.botElo || 400;
  const score = normalized === 'win' ? 1 : normalized === 'draw' ? 0.5 : 0;
  const currentElo = typeof progress.elo === 'number' ? progress.elo : 400;
  const eloResult = calculateNewElo(currentElo, oppElo, score);
  progress.elo = eloResult.eloAfter;
  progress.bestElo = Math.max(progress.bestElo || 400, eloResult.eloAfter);

  saveProgress(progress);
  return eloResult;
}

export function isLessonUnlocked(lessonId, allLessons, progress) {
  if (progress.settings.unlockAll) return true;
  const idx = allLessons.findIndex((l) => l.id === lessonId);
  if (idx <= 0) return true;
  const prevLesson = allLessons[idx - 1];
  return Boolean(progress.completedLessons[prevLesson.id]);
}

export function getNextRecommendedLessonId(allLessons, progress) {
  for (const lesson of allLessons) {
    if (!progress.completedLessons[lesson.id]) return lesson.id;
  }
  return allLessons[allLessons.length - 1]?.id || null;
}
