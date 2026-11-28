import {
  ACHIEVEMENTS,
  evaluateAchievements,
  newlyEarned,
  nextAchievement,
  type PlayerStats,
} from './achievements';

const zero: PlayerStats = {
  answered: 0,
  bestStreak: 0,
  cardsRead: 0,
  cardsChecked: 0,
  revisionCleared: 0,
  challengesDone: 0,
  papersDone: 0,
  pyqPapersDone: 0,
  masteredTopics: 0,
};

describe('achievements', () => {
  it('have unique ids and positive targets', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.every((a) => a.target > 0)).toBe(true);
  });

  it('are earned from history and report progress', () => {
    const list = evaluateAchievements({ ...zero, answered: 50 });
    const century = list.find((a) => a.def.id === 'CENTURY')!;
    expect(century.earned).toBe(false);
    expect(century.progress).toBe(0.5);
    expect(list.find((a) => a.def.id === 'FIRST_STEPS')!.earned).toBe(true);
  });

  it('reports exactly what a session unlocked', () => {
    const before = { ...zero, answered: 95, bestStreak: 2 };
    const after = { ...before, answered: 105, bestStreak: 3 };
    expect(newlyEarned(before, after).map((a) => a.id)).toEqual(['CENTURY', 'ON_A_ROLL']);
    expect(newlyEarned(after, after)).toEqual([]);
  });

  it('suggests the closest unearned achievement', () => {
    expect(nextAchievement({ ...zero, answered: 1, cardsRead: 9 })?.def.id).toBe('CONCEPT_COLLECTOR');
  });
});
