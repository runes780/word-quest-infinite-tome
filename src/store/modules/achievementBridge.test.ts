import {
    getPendingAchievements,
    updateAchievementStats
} from '@/store/modules/achievementBridge';
import {
    checkAchievements,
    loadPlayerStats,
    savePlayerStats,
    type Achievement,
    type PlayerAchievementStats
} from '@/components/AchievementSystem';

jest.mock('@/components/AchievementSystem', () => ({
    loadPlayerStats: jest.fn(),
    savePlayerStats: jest.fn(),
    checkAchievements: jest.fn(() => [])
}));

const mockedLoadPlayerStats = jest.mocked(loadPlayerStats);
const mockedSavePlayerStats = jest.mocked(savePlayerStats);
const mockedCheckAchievements = jest.mocked(checkAchievements);

const zeroStats = (): PlayerAchievementStats => ({
    totalCorrect: 0,
    totalWrong: 0,
    totalQuestions: 0,
    maxStreak: 0,
    currentStreak: 0,
    totalCriticals: 0,
    totalGoldEarned: 0,
    totalXpEarned: 0,
    bossesDefeated: 0,
    perfectRuns: 0,
    relicsOwned: 0,
    potionsUsed: 0,
    daysPlayed: 0,
    consecutiveDays: 0,
    vocabMastered: 0,
    grammarMastered: 0,
    fastAnswers: 0,
    hintsUsed: 0,
    revengeCleared: 0,
    levelsCompleted: 0
});

const achievement = (id: string): Achievement => ({ id } as unknown as Achievement);

describe('achievementBridge', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockedLoadPlayerStats.mockReturnValue(zeroStats());
        mockedCheckAchievements.mockReturnValue([]);
        // Drain any unlocks left over from a previous test.
        getPendingAchievements();
    });

    describe('updateAchievementStats', () => {
        test('increments counters on top of the persisted stats and saves the result', () => {
            mockedLoadPlayerStats.mockReturnValue({
                ...zeroStats(),
                totalCorrect: 4,
                totalQuestions: 10,
                totalGoldEarned: 30
            });

            updateAchievementStats({
                totalCorrect: 1,
                totalQuestions: 1,
                totalGoldEarned: 5,
                totalXpEarned: 8,
                totalCriticals: 1,
                fastAnswers: 1,
                revengeCleared: 1,
                hintsUsed: 1,
                potionsUsed: 1,
                levelsCompleted: 1,
                perfectRuns: 1,
                bossesDefeated: 1,
                daysPlayed: 1,
                totalWrong: 1
            });

            expect(mockedSavePlayerStats).toHaveBeenCalledWith(expect.objectContaining({
                totalCorrect: 5,
                totalQuestions: 11,
                totalGoldEarned: 35,
                totalXpEarned: 8,
                totalCriticals: 1,
                fastAnswers: 1,
                revengeCleared: 1,
                hintsUsed: 1,
                potionsUsed: 1,
                levelsCompleted: 1,
                perfectRuns: 1,
                bossesDefeated: 1,
                daysPlayed: 1,
                totalWrong: 1
            }));
        });

        test('leaves every field that is not in the partial update untouched', () => {
            mockedLoadPlayerStats.mockReturnValue({ ...zeroStats(), totalWrong: 3, perfectRuns: 2, relicsOwned: 1 });

            updateAchievementStats({ totalCorrect: 1 });

            expect(mockedSavePlayerStats).toHaveBeenCalledWith(expect.objectContaining({
                totalCorrect: 1,
                totalWrong: 3,
                perfectRuns: 2,
                relicsOwned: 1,
                // Fields absent from the update are not derived or reset.
                totalQuestions: 0,
                totalGoldEarned: 0,
                currentStreak: 0
            }));
        });

        test('treats a missing persisted counter as zero instead of producing NaN', () => {
            mockedLoadPlayerStats.mockReturnValue({ ...zeroStats(), totalCorrect: undefined as unknown as number });

            updateAchievementStats({ totalCorrect: 2 });

            expect(mockedSavePlayerStats).toHaveBeenCalledWith(expect.objectContaining({ totalCorrect: 2 }));
        });

        test('ownership and mastery counts only ever grow (max, never sum)', () => {
            mockedLoadPlayerStats.mockReturnValue({ ...zeroStats(), relicsOwned: 3, vocabMastered: 5, grammarMastered: 2 });

            updateAchievementStats({ relicsOwned: 1, vocabMastered: 2, grammarMastered: 4 });

            expect(mockedSavePlayerStats).toHaveBeenCalledWith(expect.objectContaining({
                relicsOwned: 3,
                vocabMastered: 5,
                grammarMastered: 4
            }));
        });

        test('sets the current streak and raises maxStreak only when it is beaten', () => {
            mockedLoadPlayerStats.mockReturnValue({ ...zeroStats(), maxStreak: 6 });

            updateAchievementStats({ currentStreak: 4 });
            expect(mockedSavePlayerStats).toHaveBeenLastCalledWith(expect.objectContaining({ currentStreak: 4, maxStreak: 6 }));

            updateAchievementStats({ currentStreak: 9 });
            expect(mockedSavePlayerStats).toHaveBeenLastCalledWith(expect.objectContaining({ currentStreak: 9, maxStreak: 9 }));
        });

        test('copies consecutiveDays as an absolute value', () => {
            updateAchievementStats({ consecutiveDays: 7 });

            expect(mockedSavePlayerStats).toHaveBeenCalledWith(expect.objectContaining({ consecutiveDays: 7 }));
        });

        test('checks achievements against the saved stats, not the previous ones', () => {
            mockedLoadPlayerStats.mockReturnValue({ ...zeroStats(), totalCorrect: 9 });

            updateAchievementStats({ totalCorrect: 1 });

            expect(mockedCheckAchievements).toHaveBeenCalledTimes(1);
            expect(mockedCheckAchievements).toHaveBeenCalledWith(expect.objectContaining({ totalCorrect: 10 }));
        });
    });

    describe('getPendingAchievements', () => {
        test('returns an empty list and saves nothing when nothing was unlocked', () => {
            expect(getPendingAchievements()).toEqual([]);
            expect(mockedSavePlayerStats).not.toHaveBeenCalled();
        });

        test('hands over each newly unlocked achievement exactly once', () => {
            const first = achievement('first_correct');
            const second = achievement('ten_correct');
            mockedCheckAchievements.mockReturnValueOnce([first]).mockReturnValueOnce([second]);

            updateAchievementStats({ totalCorrect: 1 });
            updateAchievementStats({ totalCorrect: 1 });

            expect(getPendingAchievements()).toEqual([first, second]);
            expect(getPendingAchievements()).toEqual([]);
        });

        test('returns a copy, so the queue cannot be mutated through an earlier handover', () => {
            const unlocked = achievement('streak_5');
            mockedCheckAchievements.mockReturnValueOnce([unlocked]);

            updateAchievementStats({ currentStreak: 5 });
            const handedOver = getPendingAchievements();
            handedOver.push(achievement('injected'));

            updateAchievementStats({ currentStreak: 6 });
            expect(getPendingAchievements()).toEqual([]);
        });
    });
});
