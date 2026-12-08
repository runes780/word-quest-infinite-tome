import {
    appendMaterialText,
    buildOfflineEvidencePlan,
    cardsToMonsters,
    createAttachmentId,
    extensionFor,
    formatAttachmentSize,
    materialKindFor,
    readFileAsText,
    removeInsertedText
} from './inputHelpers';
import type { FSRSCard } from '@/db/db';

function makeFile(name: string, type: string, content = 'hello'): File {
    return new File([content], name, { type });
}

describe('inputHelpers', () => {
    test('extracts lowercase extensions and classifies attachment kinds safely', () => {
        expect(extensionFor('Lesson.TXT')).toBe('txt');
        expect(extensionFor('no-extension')).toBe('');

        expect(materialKindFor(makeFile('photo.png', 'image/png'))).toBe('image');
        expect(materialKindFor(makeFile('notes.md', ''))).toBe('text');
        expect(materialKindFor(makeFile('vocab.csv', 'text/csv'))).toBe('text');
        expect(materialKindFor(makeFile('sheet.pdf', 'application/pdf'))).toBe('document');
        expect(materialKindFor(makeFile('essay.docx', ''))).toBe('document');
        expect(materialKindFor(makeFile('archive.zip', 'application/zip'))).toBe('unsupported');
    });

    test('formats byte sizes cleanly', () => {
        expect(formatAttachmentSize(512)).toBe('512 B');
        expect(formatAttachmentSize(2048)).toBe('2 KB');
        expect(formatAttachmentSize(1.5 * 1024 * 1024)).toBe('1.5 MB');
    });

    test('appends and removes inserted attachment text cleanly', () => {
        expect(appendMaterialText('', 'Line A')).toBe('Line A');
        expect(appendMaterialText('Line A', '   ')).toBe('Line A');
        const combined = appendMaterialText('Line A', 'Line B');
        expect(combined).toBe('Line A\n\nLine B');

        expect(removeInsertedText(combined, 'Line B')).toBe('Line A');
        expect(removeInsertedText(combined, 'Line A')).toBe('Line B');
        expect(removeInsertedText('Line A', 'Missing')).toBe('Line A');
    });

    test('reads file content as text and creates unique attachment ids', async () => {
        const text = await readFileAsText(makeFile('story.txt', 'text/plain', 'Mia visited the library.'));
        expect(text).toBe('Mia visited the library.');
        const id1 = createAttachmentId();
        const id2 = createAttachmentId();
        expect(id1.length).toBeGreaterThan(0);
        expect(id1).not.toBe(id2);
    });

    test('converts FSRS cards to monsters with safe defaults and builds a deterministic offline plan', () => {
        const card = {
            id: 42,
            questionHash: 'q-42',
            type: 'grammar',
            question: 'Yesterday, Mia ___ (visit) the library.',
            options: ['visited', 'visits', 'visit', 'visiting'],
            correct_index: 0,
            explanation: 'Yesterday signals the past.'
        } as FSRSCard;

        const [monster] = cardsToMonsters([card]);
        expect(monster.id).toBe(42);
        expect(monster.correctAnswer).toBe('visited');
        expect(monster.questionMode).toBe('choice');
        expect(monster.sourceContextSpan).toBe('daily_plan');

        const plan = buildOfflineEvidencePlan(Date.UTC(2026, 11, 8, 4, 0, 0));
        expect(plan.planId).toBe('offline_evidence_plan_2026-12-08');
        expect(plan.steps).toHaveLength(1);
        expect(plan.steps[0].objectiveId).toBe('vocab_context_meaning');
        expect(plan.steps[0].supportLevel).toBe(3);
    });
});
