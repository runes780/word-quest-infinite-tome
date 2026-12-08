/**
 * Pure helpers for the learner desk's material intake and local practice routes (extracted from
 * `InputSection.tsx`, Pedagogy V2 / P14).
 *
 * Everything here is framework-free and side-effect free apart from the standard browser APIs it
 * names explicitly (`crypto`, `FileReader`), and it only imports types, so the module stays
 * loadable without a store, a database or an AI provider. Kind detection, attachment text
 * bookkeeping and the offline evidence plan are unchanged and pinned by `inputHelpers.test.ts`.
 */

import type { FSRSCard } from '@/db/db';
import type { PracticePlan, PracticePlanStep } from '@/lib/data/dailyPracticePlan';
import type { Monster } from '@/store/gameStore';

/* ---------------------------------------------------------------------------------------------- */
/* Material attachments                                                                            */
/* ---------------------------------------------------------------------------------------------- */

export type AttachmentSource = 'picker' | 'paste' | 'drop';
export type AttachmentStatus = 'extracting' | 'ready' | 'error' | 'unsupported';
export type AttachmentKind = 'image' | 'text' | 'document' | 'unsupported';

export interface MaterialAttachment {
    id: string;
    name: string;
    size: number;
    mimeType: string;
    source: AttachmentSource;
    kind: AttachmentKind;
    status: AttachmentStatus;
    previewUrl?: string;
    extractedText?: string;
    insertedText?: string;
    error?: string;
}

export const MATERIAL_ACCEPT = [
    'image/*',
    '.txt',
    '.md',
    '.markdown',
    '.csv',
    'text/plain',
    'text/markdown',
    'text/csv'
].join(',');

export const createAttachmentId = () => {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID();
    }
    return `attachment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export const extensionFor = (fileName: string) => {
    const match = /\.([^.]+)$/.exec(fileName.toLowerCase());
    return match?.[1] || '';
};

export const materialKindFor = (file: File): AttachmentKind => {
    const extension = extensionFor(file.name);
    if (file.type.startsWith('image/')) return 'image';
    if (file.type.startsWith('text/')) return 'text';
    if (['txt', 'md', 'markdown', 'csv'].includes(extension)) return 'text';
    // PDF/DOC/DOCX cannot be reliably parsed in the browser yet; they must not
    // be presented as prepared content. Real parsing is future work.
    if (file.type === 'application/pdf' || extension === 'pdf') return 'document';
    if (
        file.type === 'application/msword' ||
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        ['doc', 'docx'].includes(extension)
    ) {
        return 'document';
    }
    return 'unsupported';
};

export const formatAttachmentSize = (size: number) => {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

export const appendMaterialText = (current: string, inserted: string) => {
    if (!inserted.trim()) return current;
    return current.trim() ? `${current}\n\n${inserted}` : inserted;
};

export const removeInsertedText = (current: string, inserted: string) => {
    const variants = [
        `\n\n${inserted}`,
        `${inserted}\n\n`,
        inserted
    ];

    for (const variant of variants) {
        if (current.includes(variant)) {
            return current.replace(variant, '').replace(/\n{3,}/g, '\n\n').trimStart();
        }
    }

    return current;
};

export const readFileAsText = (file: File) => {
    if (typeof file.text === 'function') {
        return file.text();
    }

    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('Could not read file'));
        reader.readAsText(file);
    });
};

/* ---------------------------------------------------------------------------------------------- */
/* Local practice routes                                                                            */
/* ---------------------------------------------------------------------------------------------- */

export function cardsToMonsters(cards: FSRSCard[], step?: PracticePlanStep): Monster[] {
    return cards.map((card, idx) => ({
        id: card.id || Date.now() + idx,
        type: card.type || 'vocab' as const,
        question: card.question,
        options: card.options,
        correct_index: card.correct_index,
        explanation: card.explanation || '',
        hint: card.hint,
        skillTag: card.skillTag || `${card.type || 'vocab'}_review`,
        difficulty: 'medium' as const,
        questionMode: card.questionMode || 'choice' as const,
        correctAnswer: card.correctAnswer || card.options[card.correct_index] || '',
        learningObjectiveId: card.learningObjectiveId || step?.objectiveId,
        supportLevel: step?.supportLevel,
        attemptKind: step?.attemptKind,
        sourceContextSpan: card.sourceContextSpan || 'daily_plan',
        learningTask: card.learningTask
    }));
}

export function buildOfflineEvidencePlan(now = Date.now()): PracticePlan {
    return {
        planId: `offline_evidence_plan_${new Date(now).toISOString().slice(0, 10)}`,
        title: 'Local evidence expedition',
        estimatedMinutes: 9,
        generatedAt: now,
        rationale: 'A public-safe controlled practice route is available without AI or network access.',
        evidence: [{
            label: 'Source',
            value: 'Reviewed local content',
            source: 'starter'
        }],
        steps: [{
            id: 'offline_vocab_context_meaning',
            type: 'practice',
            title: 'Build vocabulary meaning from context',
            objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_context',
            estimatedMinutes: 3,
            questionCount: 2,
            supportLevel: 3,
            attemptKind: 'practice',
            assessmentRole: 'practice',
            rationale: 'Start with visible support, then let route decisions fade or restore it.',
            evidence: [{
                label: 'Source',
                value: 'Reviewed local starter pack',
                source: 'starter'
            }]
        }]
    };
}
