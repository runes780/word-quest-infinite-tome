import { createEmptyCard, fsrs, generatorParameters, Rating, State, Card as FSRSCardType, RecordLogItem } from 'ts-fsrs';
import { DEFAULT_QUESTION_CACHE_POLICY, mergeQuestionCache } from '@/lib/data/questionCachePolicy';
import type { LearningTaskContract } from '@/lib/data/learningTaskContract';
import { db } from '../schema';
import type { CachedQuestion, FSRSCard, StoredQuestionType } from '../schema';

/**
 * FSRS spaced-repetition cards (review scheduling, due queries, retrievability)
 * and the AI question cache (bounded retention policy, context hashing).
 *
 * Dependency direction: `../schema` only.
 */

export const QUESTION_CACHE_TTL_MS = DEFAULT_QUESTION_CACHE_POLICY.ttlMs;
export const QUESTION_CACHE_MAX_TOTAL = DEFAULT_QUESTION_CACHE_POLICY.maxTotal;
export const QUESTION_CACHE_MAX_PER_CONTEXT = DEFAULT_QUESTION_CACHE_POLICY.maxPerContext;

// ========== FSRS Functions ==========


// Initialize FSRS with default parameters
const params = generatorParameters();
const f = fsrs(params);

// Simple hash for question text
export function hashQuestion(text: string): string {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
        const char = text.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return 'q_' + hash.toString(16);
}

// Convert FSRSCard to ts-fsrs Card format
function toFSRSCard(card: FSRSCard): FSRSCardType {
    return {
        due: new Date(card.due),
        stability: card.stability,
        difficulty: card.difficulty,
        elapsed_days: card.elapsed_days,
        scheduled_days: card.scheduled_days,
        reps: card.reps,
        lapses: card.lapses,
        state: card.state as State,
        last_review: card.last_review ? new Date(card.last_review) : undefined,
        learning_steps: 0 // Default learning steps
    };
}

// Convert ts-fsrs Card back to FSRSCard format
function fromFSRSCard(card: FSRSCardType, original: Partial<FSRSCard>): Partial<FSRSCard> {
    return {
        ...original,
        due: card.due.getTime(),
        stability: card.stability,
        difficulty: card.difficulty,
        elapsed_days: card.elapsed_days,
        scheduled_days: card.scheduled_days,
        reps: card.reps,
        lapses: card.lapses,
        state: card.state,
        last_review: card.last_review?.getTime()
    };
}

// Add or update a card after answering
export async function reviewCard(
    questionHash: string,
    rating: 'again' | 'hard' | 'good' | 'easy',
    questionData?: {
        question: string;
        options: string[];
        correct_index: number;
        type: StoredQuestionType;
        explanation?: string;
        hint?: string;
        skillTag?: string;
        learningObjectiveId?: string;
        sourceContextSpan?: string;
        questionMode?: 'choice' | 'typing' | 'fill-blank';
        correctAnswer?: string;
        // Optional task-contract metadata (no new index; stored as-is) so a
        // later SRS re-serve keeps practice-only items out of objective mastery.
        learningTask?: LearningTaskContract;
    }
): Promise<FSRSCard> {
    const ratingMap: Record<string, Rating> = {
        again: Rating.Again,
        hard: Rating.Hard,
        good: Rating.Good,
        easy: Rating.Easy
    };

    const now = new Date();
    const fsrsRating = ratingMap[rating];
    const existing = await db.fsrsCards.where('questionHash').equals(questionHash).first();
    const questionFields: Partial<FSRSCard> = questionData
        ? {
            question: questionData.question,
            options: questionData.options,
            correct_index: questionData.correct_index,
            type: questionData.type,
            explanation: questionData.explanation,
            hint: questionData.hint,
            skillTag: questionData.skillTag,
            learningObjectiveId: questionData.learningObjectiveId,
            sourceContextSpan: questionData.sourceContextSpan,
            questionMode: questionData.questionMode,
            correctAnswer: questionData.correctAnswer,
            learningTask: questionData.learningTask
        }
        : {};

    if (!existing) {
        // Create new card
        const emptyCard = createEmptyCard(now);
        const scheduled = f.repeat(emptyCard, now);
        // Access the result by rating key and cast to RecordLogItem
        const result = scheduled[fsrsRating as keyof typeof scheduled] as RecordLogItem;

        const newCard: FSRSCard = {
            questionHash,
            question: '',
            options: [],
            correct_index: 0,
            ...questionFields,
            ...fromFSRSCard(result.card, {})
        } as FSRSCard;

        const id = await db.fsrsCards.add(newCard);
        return { ...newCard, id };
    } else {
        // Review existing card
        const fsrsCard = toFSRSCard(existing);
        const scheduled = f.repeat(fsrsCard, now);
        const result = scheduled[fsrsRating as keyof typeof scheduled] as RecordLogItem;

        const updated = {
            ...fromFSRSCard(result.card, existing),
            ...questionFields
        };
        await db.fsrsCards.update(existing.id!, updated);
        return { ...existing, ...updated } as FSRSCard;
    }
}

// Get cards due for review
export async function getDueCards(limit = 10): Promise<FSRSCard[]> {
    const now = Date.now();
    return await db.fsrsCards
        .where('due')
        .belowOrEqual(now)
        .limit(limit)
        .toArray();
}

// Get cards due for review with priority (overdue first)
export async function getDueCardsWithPriority(limit = 10): Promise<FSRSCard[]> {
    const now = Date.now();
    const cards = await db.fsrsCards
        .where('due')
        .belowOrEqual(now)
        .toArray();

    // Sort by how overdue they are (most overdue first)
    cards.sort((a, b) => a.due - b.due);
    return cards.slice(0, limit);
}

// Get total cards and due count for stats
export async function getSRSStats(): Promise<{ total: number; due: number; new: number; learning: number; review: number }> {
    const now = Date.now();
    const all = await db.fsrsCards.toArray();

    return {
        total: all.length,
        due: all.filter(c => c.due <= now).length,
        new: all.filter(c => c.state === State.New).length,
        learning: all.filter(c => c.state === State.Learning || c.state === State.Relearning).length,
        review: all.filter(c => c.state === State.Review).length
    };
}

// Delete a card
export async function deleteCard(questionHash: string): Promise<void> {
    await db.fsrsCards.where('questionHash').equals(questionHash).delete();
}

// Get card by question text (for display in mistake notebook)
export async function getCardByQuestionText(questionText: string): Promise<FSRSCard | null> {
    const hash = hashQuestion(questionText);
    const card = await db.fsrsCards.where('questionHash').equals(hash).first();
    return card || null;
}

// Calculate memory retrievability (probability of recall)
// Based on FSRS formula: R = e^(-t/S) where t = elapsed time, S = stability
export function calculateRetrievability(card: FSRSCard): number {
    if (card.state === 0) return 1; // New card, not yet learned

    const now = Date.now();
    const lastReview = card.last_review || card.due - (card.scheduled_days * 24 * 60 * 60 * 1000);
    const elapsedDays = (now - lastReview) / (24 * 60 * 60 * 1000);

    if (card.stability <= 0) return 0;

    // R = e^(-t/S) where t is in days and S is stability in days
    const retrievability = Math.exp(-elapsedDays / card.stability);
    return Math.max(0, Math.min(1, retrievability));
}

// Get human-readable memory status
export function getMemoryStatus(card: FSRSCard): {
    retrievability: number;
    stability: number;
    status: 'new' | 'learning' | 'strong' | 'weak' | 'forgotten';
    daysUntilDue: number;
    statusEmoji: string;
    statusText: { en: string; zh: string };
} {
    const retrievability = calculateRetrievability(card);
    const now = Date.now();
    const daysUntilDue = (card.due - now) / (24 * 60 * 60 * 1000);

    let status: 'new' | 'learning' | 'strong' | 'weak' | 'forgotten';
    let statusEmoji: string;
    let statusText: { en: string; zh: string };

    if (card.state === 0) {
        status = 'new';
        statusEmoji = '🆕';
        statusText = { en: 'New', zh: '新卡片' };
    } else if (card.state === 1 || card.state === 3) {
        status = 'learning';
        statusEmoji = '📖';
        statusText = { en: 'Learning', zh: '学习中' };
    } else if (retrievability >= 0.9) {
        status = 'strong';
        statusEmoji = '💪';
        statusText = { en: 'Strong', zh: '记忆牢固' };
    } else if (retrievability >= 0.7) {
        status = 'weak';
        statusEmoji = '⚠️';
        statusText = { en: 'Needs Review', zh: '需要复习' };
    } else {
        status = 'forgotten';
        statusEmoji = '🔴';
        statusText = { en: 'Forgotten', zh: '几乎遗忘' };
    }

    return {
        retrievability,
        stability: card.stability,
        status,
        daysUntilDue,
        statusEmoji,
        statusText
    };
}

// ========== Cache Functions ==========

async function persistQuestionCacheRows(rows: CachedQuestion[]): Promise<void> {
    await db.questionCache.clear();
    if (rows.length === 0) return;
    const payload = rows.map(({ id, ...rest }) => {
        void id;
        return rest;
    });
    await db.questionCache.bulkAdd(payload);
}

export async function cacheQuestions(questions: CachedQuestion[]): Promise<void> {
    if (!Array.isArray(questions) || questions.length === 0) return;
    await db.transaction('rw', db.questionCache, async () => {
        const existing = await db.questionCache.toArray();
        const retained = mergeQuestionCache(existing, questions);
        await persistQuestionCacheRows(retained);
    });
}

export async function getCachedQuestions(contextHash: string, limit = 10): Promise<CachedQuestion[]> {
    if (!contextHash || limit <= 0) return [];

    return db.transaction('rw', db.questionCache, async () => {
        // Applying retention policy on read keeps cache size bounded over time.
        const retained = mergeQuestionCache(await db.questionCache.toArray(), []);
        await persistQuestionCacheRows(retained);

        const contextRows = await db.questionCache
            .where('contextHash').equals(contextHash)
            .toArray();

        const sorted = contextRows.sort((a, b) => b.timestamp - a.timestamp);
        const unused = sorted.filter((q) => !q.used);
        const used = sorted.filter((q) => q.used);
        const selected = [
            ...unused.slice(0, limit),
            ...used.slice(0, Math.max(0, limit - unused.length))
        ];

        const ids = selected
            .map((row) => row.id)
            .filter((id): id is number => typeof id === 'number');
        if (ids.length > 0) {
            await db.questionCache.where('id').anyOf(ids).modify({ used: true });
        }

        return selected;
    });
}

export async function markQuestionsAsUsed(ids: number[]): Promise<void> {
    if (!Array.isArray(ids) || ids.length === 0) return;
    await db.questionCache.where('id').anyOf(ids).modify({ used: true });
}

export async function getCachedQuestionsCount(): Promise<number> {
    return await db.questionCache.count();
}

export function hashContext(context: string): string {
    let hash = 0;
    for (let i = 0; i < context.length; i++) {
        const char = context.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return hash.toString(16);
}
