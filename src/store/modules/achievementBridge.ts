import {
    checkAchievements,
    loadPlayerStats,
    savePlayerStats,
    type Achievement,
    type PlayerAchievementStats
} from '@/components/AchievementSystem';

/**
 * Bridge between the store and the achievement system.
 *
 * `updateAchievementStats` is the single writer of the persisted player
 * achievement stats: it applies incremental updates, saves, and queues any
 * newly unlocked achievement. `getPendingAchievements` drains that queue for
 * the UI, so every unlock is handed over exactly once.
 */
let pendingAchievements: Achievement[] = [];

export function getPendingAchievements() {
    const achievements = [...pendingAchievements];
    pendingAchievements = [];
    return achievements;
}

export function updateAchievementStats(updates: Partial<PlayerAchievementStats>) {
    const stats = loadPlayerStats();
    const newStats = { ...stats };

    // Apply updates (increment values)
    if (updates.totalCorrect !== undefined) newStats.totalCorrect = (newStats.totalCorrect || 0) + updates.totalCorrect;
    if (updates.totalWrong !== undefined) newStats.totalWrong = (newStats.totalWrong || 0) + updates.totalWrong;
    if (updates.totalQuestions !== undefined) newStats.totalQuestions = (newStats.totalQuestions || 0) + updates.totalQuestions;
    if (updates.totalCriticals !== undefined) newStats.totalCriticals = (newStats.totalCriticals || 0) + updates.totalCriticals;
    if (updates.totalGoldEarned !== undefined) newStats.totalGoldEarned = (newStats.totalGoldEarned || 0) + updates.totalGoldEarned;
    if (updates.totalXpEarned !== undefined) newStats.totalXpEarned = (newStats.totalXpEarned || 0) + updates.totalXpEarned;
    if (updates.bossesDefeated !== undefined) newStats.bossesDefeated = (newStats.bossesDefeated || 0) + updates.bossesDefeated;
    if (updates.perfectRuns !== undefined) newStats.perfectRuns = (newStats.perfectRuns || 0) + updates.perfectRuns;
    if (updates.relicsOwned !== undefined) newStats.relicsOwned = Math.max(newStats.relicsOwned || 0, updates.relicsOwned);
    if (updates.potionsUsed !== undefined) newStats.potionsUsed = (newStats.potionsUsed || 0) + updates.potionsUsed;
    if (updates.daysPlayed !== undefined) newStats.daysPlayed = (newStats.daysPlayed || 0) + updates.daysPlayed;
    if (updates.consecutiveDays !== undefined) newStats.consecutiveDays = updates.consecutiveDays;
    if (updates.vocabMastered !== undefined) newStats.vocabMastered = Math.max(newStats.vocabMastered || 0, updates.vocabMastered);
    if (updates.grammarMastered !== undefined) newStats.grammarMastered = Math.max(newStats.grammarMastered || 0, updates.grammarMastered);
    if (updates.fastAnswers !== undefined) newStats.fastAnswers = (newStats.fastAnswers || 0) + updates.fastAnswers;
    if (updates.hintsUsed !== undefined) newStats.hintsUsed = (newStats.hintsUsed || 0) + updates.hintsUsed;
    if (updates.revengeCleared !== undefined) newStats.revengeCleared = (newStats.revengeCleared || 0) + updates.revengeCleared;
    if (updates.levelsCompleted !== undefined) newStats.levelsCompleted = (newStats.levelsCompleted || 0) + updates.levelsCompleted;

    // Update max streak if current streak is higher
    if (updates.currentStreak !== undefined) {
        newStats.currentStreak = updates.currentStreak;
        if (newStats.currentStreak > newStats.maxStreak) {
            newStats.maxStreak = newStats.currentStreak;
        }
    }

    savePlayerStats(newStats);

    // Check for newly unlocked achievements
    const newlyUnlocked = checkAchievements(newStats);
    if (newlyUnlocked.length > 0) {
        pendingAchievements.push(...newlyUnlocked);
    }
}
