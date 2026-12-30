/**
 * Learner Preview inside the Pack Studio's inline item editor (Living Tome V6.5).
 *
 * The preview is a calm, optional, read-only view of the item as a learner meets it. These tests pin the three
 * promises it makes to a teacher and to the existing editor:
 *   1. Collapsed by default: the editor's controls, labels and test ids are exactly what they were, plus one
 *      ≥ 44px toggle whose visible text is its accessible name.
 *   2. Read-only and honest: it follows the unsaved draft, shows the options without marking the answer, mirrors
 *      what the learner's screen really does per mechanic and question mode, and previews repair coaching through
 *      the battle panel's own lookups, so a tip Save would drop is a tip the preview does not show.
 *   3. A light-surface citizen: it lives inside the Guardian Dashboard's fixed-light island, so it carries no
 *      `dark:` utility and every text pair clears WCAG AA 4.5:1 (recomputed from the real Tailwind palette).
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { StudioItemEditor } from './StudioItemEditor';
import { EducatorPackStudio } from './EducatorPackStudio';
import { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ITEM_COUNT } from '@/lib/data/goldenUnitPack';
import { LANTERN_MARKET_PACK } from '@/lib/data/starterUnitPacks';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import type { UnitPackItem } from '@/lib/data/unitPack';

const mockGetContentReviewQueue = jest.fn();

jest.mock('@/lib/data/contentReview', () => ({
    ...jest.requireActual('@/lib/data/contentReview'),
    getContentReviewQueue: (...args: unknown[]) => mockGetContentReviewQueue(...args)
}));

type Language = 'en' | 'zh';

const ITEM_ID = 'past-visited-spot-fix';
/** Spot & Fix, `questionMode: 'typing'`, a hint, an explanation and bilingual coaching on all three wrong options. */
const original = GOLDEN_UNIT_PACK.items.find((item) => item.id === ITEM_ID)!;
/** A plain choice item with no mechanic payload. */
const standardItem = GOLDEN_UNIT_PACK.items.find((item) => !item.interactionPayload)!;
/** Same words as `options`, but in the shuffled order the learner's fix buttons use. */
const shuffledSpotFix = GOLDEN_UNIT_PACK.items.find((item) => item.id === 'past-went-spot-fix')!;
const sentenceBuild = GOLDEN_UNIT_PACK.items.find((item) => item.interactionPayload?.kind === 'sentence-build')!;
/** A Spot & Fix item whose free-production ladder opens with a typing box at the lowest support level. */
const freeInputSpotFix = LANTERN_MARKET_PACK.items.find((item) => item.id === 'lantern-present-lights-spot-fix')!;

const TOGGLE_NAME = 'Learner Preview / 学生端预览';
const COACHING_TOGGLE_NAME = 'Preview Repair Coaching / 预览错因提示';

function tFor(language: Language) {
    return (language === 'zh' ? translations.zh : translations.en) as unknown as (typeof translations)['en'];
}

function renderEditor(item: UnitPackItem, language: Language = 'en') {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    render(<StudioItemEditor item={item} onSave={onSave} onCancel={onCancel} t={tFor(language)} language={language} />);
    return { onSave, onCancel, editor: screen.getByTestId(`studio-editor-${item.id}`) };
}

const toggle = (id = ITEM_ID) => screen.getByTestId(`studio-preview-toggle-${id}`);
const coachingToggle = (id = ITEM_ID) => screen.getByTestId(`studio-preview-coaching-toggle-${id}`);
const preview = (id = ITEM_ID) => screen.getByTestId(`studio-preview-${id}`);
const coachingPanel = (id = ITEM_ID) => screen.getByTestId(`studio-preview-coaching-${id}`);

/** The whole preview card: the main toggle, the expanded section, and the coaching sample inside it. */
function previewCard(id = ITEM_ID): HTMLElement {
    const card = toggle(id).parentElement!;
    expect(card).toHaveAttribute('data-export-private', 'true');
    return card;
}

describe('StudioItemEditor · Learner Preview (Living Tome V6.5)', () => {
    beforeEach(() => {
        mockGetContentReviewQueue.mockResolvedValue([]);
    });

    test('is collapsed by default and leaves the editor untouched: same controls and test ids, plus one 44px toggle whose visible text is its accessible name', () => {
        const { editor } = renderEditor(original);

        // Nothing of the preview is in the document until a teacher asks for it.
        expect(screen.queryByTestId(`studio-preview-${ITEM_ID}`)).not.toBeInTheDocument();
        expect(screen.queryByTestId(`studio-preview-coaching-${ITEM_ID}`)).not.toBeInTheDocument();

        // Every control the editor had is still there, under the same test id.
        ['stem', 'hint', 'status', 'explanation', 'validation', 'save', 'reset', 'cancel'].forEach((part) => {
            expect(screen.getByTestId(`studio-edit-${part}-${ITEM_ID}`)).toBeInTheDocument();
        });
        [1, 2, 3].forEach((index) => {
            expect(screen.getByTestId(`studio-edit-distractor-${ITEM_ID}-${index}`)).toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-${index}`)).toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-tip-zh-${ITEM_ID}-${index}`)).toBeInTheDocument();
        });
        expect(within(editor).getByRole('button', { name: 'Save Edit' })).toBeInTheDocument();
        expect(within(editor).getByRole('button', { name: 'Reset' })).toBeInTheDocument();
        expect(within(editor).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

        // The one addition: a disclosure button with a bilingual label. Its accessible name is its visible text
        // (WCAG 2.5.3), each half carries its language, and it is a 44px target like every other control.
        const button = within(editor).getByRole('button', { name: TOGGLE_NAME });
        expect(button).toBe(toggle());
        expect(button.textContent).toBe(TOGGLE_NAME);
        expect(within(button).getByText('Learner Preview')).toHaveAttribute('lang', 'en');
        expect(within(button).getByText('学生端预览')).toHaveAttribute('lang', 'zh');
        expect(button).toHaveAttribute('type', 'button');
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(button).not.toHaveAttribute('aria-controls');
        expect(button).toHaveClass('min-h-[44px]', 'max-w-full');
        within(editor).getAllByRole('button').forEach((control) => expect(control).toHaveClass('min-h-[44px]'));

        // The editor gained no input of any kind: stem + explanation textareas, hint + 6 coaching inputs.
        expect(within(editor).getAllByRole('textbox')).toHaveLength(9);
        expect(within(editor).getAllByRole('combobox')).toHaveLength(1);
    });

    test('expands into a read-only learner view: mechanic and objective badges, the stem, the options with no answer marked, the hint and the explanation', () => {
        renderEditor(original);
        fireEvent.click(toggle());

        const button = toggle();
        const section = preview();
        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(button).toHaveAttribute('aria-controls', section.id);
        expect(section).toHaveAttribute('aria-labelledby', button.id);
        expect(screen.getByRole('region', { name: TOGGLE_NAME })).toBe(section);

        // Badges: the mechanic the item row shows, and the objective the editor heading shows.
        expect(screen.getByTestId(`studio-preview-mechanic-${ITEM_ID}`)).toHaveTextContent(`Mechanic: ${translations.en.educatorStudio.passage.mechanics['spot-fix']}`);
        expect(screen.getByTestId(`studio-preview-objective-${ITEM_ID}`)).toHaveTextContent(`Objective: ${objectiveTitle(original.learningObjectiveId, 'en')}`);
        expect(section).toHaveTextContent(translations.en.educatorStudio.editor.previewMechanicNotes['spot-fix']);
        expect(section).toHaveTextContent(translations.en.educatorStudio.editor.previewNote);

        // The stem and the explanation exactly as Save would write them.
        expect(screen.getByTestId(`studio-preview-stem-${ITEM_ID}`)).toHaveTextContent(original.question);
        expect(screen.getByTestId(`studio-preview-explanation-${ITEM_ID}`)).toHaveTextContent(original.explanation);
        expect(screen.getByTestId(`studio-preview-explanation-${ITEM_ID}`)).toHaveTextContent(translations.en.educatorStudio.editor.previewExplanationNote);

        // Every option, in the learner's order, and nothing that marks the keyed answer.
        const options = screen.getByTestId(`studio-preview-options-${ITEM_ID}`);
        const rows = within(options).getAllByRole('listitem').map((row) => row.textContent);
        expect(rows).toEqual(original.options.map((option, index) => `${String.fromCharCode(65 + index)}${option}`));
        expect(options.querySelector('[data-correct], [aria-label], [aria-disabled], [data-state]')).toBeNull();
        expect(section).not.toHaveTextContent('✓');
        expect(section).not.toHaveTextContent('Answer key');
        expect(section).toHaveTextContent(translations.en.educatorStudio.editor.previewOptionsNote);

        // The hint, behind the learner's own Hint button label.
        const hint = screen.getByTestId(`studio-preview-hint-${ITEM_ID}`);
        expect(hint).toHaveAttribute('data-state', 'shown');
        expect(hint).toHaveTextContent(translations.en.battle.hint);
        expect(hint).toHaveTextContent(original.hint!);

        // Read-only: the only control inside the section is the second toggle, and it is closed.
        const controls = within(section).getAllByRole('button');
        expect(controls).toEqual([coachingToggle()]);
        expect(within(section).queryAllByRole('textbox')).toHaveLength(0);
        expect(within(section).queryAllByRole('combobox')).toHaveLength(0);
        expect(within(section).queryAllByRole('checkbox')).toHaveLength(0);
        expect(within(section).queryAllByRole('link')).toHaveLength(0);
        expect(coachingToggle()).toHaveAttribute('aria-expanded', 'false');
        expect(coachingToggle()).not.toHaveAttribute('aria-controls');
        expect(screen.queryByTestId(`studio-preview-coaching-${ITEM_ID}`)).not.toBeInTheDocument();

        // Collapsing takes the whole view away again.
        fireEvent.click(toggle());
        expect(screen.queryByTestId(`studio-preview-${ITEM_ID}`)).not.toBeInTheDocument();
        expect(toggle()).toHaveAttribute('aria-expanded', 'false');
        expect(toggle()).not.toHaveAttribute('aria-controls');
    });

    test('follows the unsaved draft live: stem, hint and explanation update as the teacher types, Reset restores them, and nothing is saved', () => {
        const { onSave } = renderEditor(original);
        fireEvent.click(toggle());

        fireEvent.change(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`), { target: { value: '  Yesterday, Mia ___ (visit) the old library.  ' } });
        // Trimmed, exactly as Save would write it.
        expect(screen.getByTestId(`studio-preview-stem-${ITEM_ID}`)).toHaveTextContent('Yesterday, Mia ___ (visit) the old library.');
        expect(screen.getByTestId(`studio-preview-stem-${ITEM_ID}`)).not.toHaveTextContent('clockwork');

        fireEvent.change(screen.getByTestId(`studio-edit-explanation-${ITEM_ID}`), { target: { value: 'A clearer explanation typed during review.' } });
        expect(screen.getByTestId(`studio-preview-explanation-${ITEM_ID}`)).toHaveTextContent('A clearer explanation typed during review.');

        // Clearing the hint removes the learner's Hint button; typing a new one brings it back.
        fireEvent.change(screen.getByTestId(`studio-edit-hint-${ITEM_ID}`), { target: { value: '   ' } });
        expect(screen.getByTestId(`studio-preview-hint-${ITEM_ID}`)).toHaveAttribute('data-state', 'none');
        expect(screen.getByTestId(`studio-preview-hint-${ITEM_ID}`)).toHaveTextContent(translations.en.educatorStudio.editor.previewNoHint);
        fireEvent.change(screen.getByTestId(`studio-edit-hint-${ITEM_ID}`), { target: { value: 'Find the word that tells you when it happened.' } });
        expect(screen.getByTestId(`studio-preview-hint-${ITEM_ID}`)).toHaveAttribute('data-state', 'shown');
        expect(screen.getByTestId(`studio-preview-hint-${ITEM_ID}`)).toHaveTextContent('Find the word that tells you when it happened.');

        // An emptied stem is said in words rather than shown as a blank box.
        fireEvent.change(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`), { target: { value: '' } });
        expect(screen.getByTestId(`studio-preview-stem-${ITEM_ID}`)).toHaveTextContent(translations.en.educatorStudio.editor.previewEmptyStem);

        // Reset restores the saved text, and the preview follows it back.
        fireEvent.click(screen.getByTestId(`studio-edit-reset-${ITEM_ID}`));
        expect(screen.getByTestId(`studio-preview-stem-${ITEM_ID}`)).toHaveTextContent(original.question);
        expect(screen.getByTestId(`studio-preview-explanation-${ITEM_ID}`)).toHaveTextContent(original.explanation);
        expect(onSave).not.toHaveBeenCalled();
    });

    test('previews the repair coaching for the first coached wrong option: the learner\'s heading, the English tip, and its Chinese twin', () => {
        renderEditor(original);
        fireEvent.click(toggle());

        const button = coachingToggle();
        expect(button).toHaveClass('min-h-[44px]', 'max-w-full');
        expect(within(preview()).getByRole('button', { name: COACHING_TOGGLE_NAME })).toBe(button);
        expect(button.textContent).toBe(COACHING_TOGGLE_NAME);
        expect(within(button).getByText('Preview Repair Coaching')).toHaveAttribute('lang', 'en');
        expect(within(button).getByText('预览错因提示')).toHaveAttribute('lang', 'zh');

        fireEvent.click(button);
        const panel = coachingPanel();
        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(button).toHaveAttribute('aria-controls', panel.id);
        expect(panel).toHaveAttribute('data-state', 'sample');

        // The first wrong option in the learner's list (B · visits), under the exact heading the battle panel uses.
        expect(panel).toHaveTextContent(translations.en.educatorStudio.editor.coachingPrompt);
        expect(within(panel).getByText('visits')).toBeInTheDocument();
        expect(within(panel).getByText('B')).toBeInTheDocument();
        expect(panel).toHaveTextContent(translations.en.battle.distractorCoaching.heading);
        expect(within(panel).queryByText('visit')).not.toBeInTheDocument();
        expect(within(panel).queryByText('visited')).not.toBeInTheDocument();

        const shownTip = within(panel).getByText(original.distractorFeedback!.visits.tip);
        expect(shownTip).toHaveAttribute('lang', 'en');
        expect(shownTip.closest('[data-testid="studio-preview-coaching-past-visited-spot-fix"]')).not.toBeNull();
        // The bilingual twin is labelled in words and carries its own language.
        expect(panel).toHaveTextContent(translations.en.educatorStudio.editor.coachingZhLabel);
        expect(within(panel).getByText(original.distractorFeedback!.visits.tipZh!)).toHaveAttribute('lang', 'zh');
        expect(panel).not.toHaveTextContent(translations.en.educatorStudio.editor.coachingFallbackNote);

        fireEvent.click(button);
        expect(screen.queryByTestId(`studio-preview-coaching-${ITEM_ID}`)).not.toBeInTheDocument();
        expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    test('on a Chinese interface the sample shows the Chinese tip first with the English twin labelled in words', () => {
        renderEditor(original, 'zh');
        fireEvent.click(toggle());
        expect(screen.getByRole('button', { name: TOGGLE_NAME })).toHaveAttribute('aria-expanded', 'true');
        expect(preview()).toHaveTextContent(translations.zh.educatorStudio.editor.previewNote);
        expect(screen.getByTestId(`studio-preview-mechanic-${ITEM_ID}`)).toHaveTextContent(translations.zh.educatorStudio.passage.mechanics['spot-fix']);
        expect(screen.getByTestId(`studio-preview-hint-${ITEM_ID}`)).toHaveTextContent(translations.zh.battle.hint);

        fireEvent.click(coachingToggle());
        const panel = coachingPanel();
        expect(panel).toHaveTextContent(tFor('zh').battle.distractorCoaching.heading);
        const shownTip = within(panel).getByText(original.distractorFeedback!.visits.tipZh!);
        expect(shownTip).toHaveAttribute('lang', 'zh');
        expect(panel).toHaveTextContent(translations.zh.educatorStudio.editor.coachingEnLabel);
        expect(within(panel).getByText(original.distractorFeedback!.visits.tip)).toHaveAttribute('lang', 'en');
    });

    test('is honest about what Save will keep: a Chinese-only tip is not previewed, a tip typed now is, and no coaching at all is said in words', () => {
        renderEditor(original);
        fireEvent.click(toggle());
        fireEvent.click(coachingToggle());

        // Blank the English tip of "visits" but keep its Chinese one: the sanitizer drops a Chinese-only entry, so
        // Save would not keep it — and the preview moves on to the next coached option (C · visit).
        fireEvent.change(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-1`), { target: { value: '   ' } });
        expect(coachingPanel()).toHaveAttribute('data-state', 'sample');
        expect(within(coachingPanel()).getByText('visit')).toBeInTheDocument();
        expect(within(coachingPanel()).getByText('C')).toBeInTheDocument();
        expect(coachingPanel()).toHaveTextContent(original.distractorFeedback!.visit.tip);
        expect(coachingPanel()).not.toHaveTextContent(original.distractorFeedback!.visits.tip);

        // Typing a fresh English tip brings "visits" back as the first coached option, with the new words at once.
        fireEvent.change(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-1`), { target: { value: 'Visits is the present habit form. Yesterday points to the past.' } });
        expect(within(coachingPanel()).getByText('visits')).toBeInTheDocument();
        expect(within(coachingPanel()).getByText('B')).toBeInTheDocument();
        expect(coachingPanel()).toHaveTextContent('Visits is the present habit form. Yesterday points to the past.');

        // With no English tip left on any wrong option, nothing will be saved and the preview says so.
        fireEvent.change(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-1`), { target: { value: '' } });
        fireEvent.change(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-2`), { target: { value: '' } });
        fireEvent.change(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-3`), { target: { value: '' } });
        expect(coachingPanel()).toHaveAttribute('data-state', 'none');
        expect(coachingPanel()).toHaveTextContent(translations.en.educatorStudio.editor.coachingNone);
        expect(within(coachingPanel()).queryByText(translations.en.battle.distractorCoaching.heading)).not.toBeInTheDocument();

        // An item that never had coaching reads the same way.
        const bare: UnitPackItem = { ...standardItem, id: 'bare-choice', hint: undefined, distractorFeedback: undefined };
        renderEditor(bare);
        fireEvent.click(toggle('bare-choice'));
        fireEvent.click(coachingToggle('bare-choice'));
        expect(coachingPanel('bare-choice')).toHaveAttribute('data-state', 'none');
        expect(coachingPanel('bare-choice')).toHaveTextContent(translations.en.educatorStudio.editor.coachingNone);
    });

    test('tells a Chinese-interface teacher when the learner will fall back to the English tip, and marks that tip as English', () => {
        renderEditor(original, 'zh');
        fireEvent.click(toggle());
        // Remove only the Chinese tip of "visits": a learner on a Chinese interface now sees the English tip.
        fireEvent.change(screen.getByTestId(`studio-edit-tip-zh-${ITEM_ID}-1`), { target: { value: '' } });
        fireEvent.click(coachingToggle());
        const panel = coachingPanel();
        expect(within(panel).getByText('visits')).toBeInTheDocument();
        const shownTip = within(panel).getByText(original.distractorFeedback!.visits.tip);
        expect(shownTip).toHaveAttribute('lang', 'en');
        expect(panel).toHaveTextContent(translations.zh.educatorStudio.editor.coachingFallbackNote);
        // No "English tip" twin label: the fallback tip is not its own twin.
        expect(within(panel).queryByText(translations.zh.educatorStudio.editor.coachingEnLabel)).not.toBeInTheDocument();
        expect(panel).not.toHaveTextContent(original.distractorFeedback!.visits.tipZh!);
    });

    test('mirrors the learner screen for every mechanic and question mode: tiles, fix options in their own order, typed and fill-blank inputs', () => {
        // Sentence Builder is built from tiles: no option list reaches the learner.
        renderEditor(sentenceBuild);
        fireEvent.click(toggle(sentenceBuild.id));
        expect(screen.getByTestId(`studio-preview-mechanic-${sentenceBuild.id}`)).toHaveTextContent('Sentence Builder');
        expect(screen.queryByTestId(`studio-preview-options-${sentenceBuild.id}`)).not.toBeInTheDocument();
        expect(preview(sentenceBuild.id)).toHaveTextContent(translations.en.educatorStudio.editor.previewMechanicNotes['sentence-build']);
        expect(preview(sentenceBuild.id)).not.toHaveTextContent(sentenceBuild.options[0]);

        // Spot & Fix shows `fixOptions` in the learner's shuffled order, and the sample's letter follows that order.
        renderEditor(shuffledSpotFix);
        fireEvent.click(toggle(shuffledSpotFix.id));
        const rows = within(screen.getByTestId(`studio-preview-options-${shuffledSpotFix.id}`)).getAllByRole('listitem').map((row) => row.textContent);
        expect(rows).toEqual((shuffledSpotFix.interactionPayload as { fixOptions: string[] }).fixOptions.map((option, index) => `${String.fromCharCode(65 + index)}${option}`));
        fireEvent.click(coachingToggle(shuffledSpotFix.id));
        // "go" is the first coached wrong option in the authored list; the learner's fix buttons show it third.
        expect(within(coachingPanel(shuffledSpotFix.id)).getByText('go')).toBeInTheDocument();
        expect(within(coachingPanel(shuffledSpotFix.id)).getByText('C')).toBeInTheDocument();

        // The free-production ladder is mentioned where it applies.
        renderEditor(freeInputSpotFix);
        fireEvent.click(toggle(freeInputSpotFix.id));
        expect(preview(freeInputSpotFix.id)).toHaveTextContent(translations.en.educatorStudio.editor.previewSpotFixFreeNote);

        // A standard choice item: the row's own label, no mechanic note, the options as authored.
        renderEditor(standardItem);
        fireEvent.click(toggle(standardItem.id));
        expect(screen.getByTestId(`studio-preview-mechanic-${standardItem.id}`)).toHaveTextContent(`Mechanic: ${translations.en.educatorStudio.standardChoice}`);
        expect(screen.getByTestId(`studio-preview-options-${standardItem.id}`)).toBeInTheDocument();
        expect(preview(standardItem.id)).not.toHaveTextContent('The learner first taps');

        // Typing and fill-blank modes show no options at all, each with its own sentence.
        const typing: UnitPackItem = { ...standardItem, id: 'typing-standard', questionMode: 'typing' };
        renderEditor(typing);
        fireEvent.click(toggle(typing.id));
        expect(screen.queryByTestId(`studio-preview-options-${typing.id}`)).not.toBeInTheDocument();
        expect(preview(typing.id)).toHaveTextContent(translations.en.educatorStudio.editor.previewTypingNote);

        const fillBlank: UnitPackItem = { ...standardItem, id: 'fill-blank-standard', questionMode: 'fill-blank' };
        renderEditor(fillBlank);
        fireEvent.click(toggle(fillBlank.id));
        expect(screen.queryByTestId(`studio-preview-options-${fillBlank.id}`)).not.toBeInTheDocument();
        expect(preview(fillBlank.id)).toHaveTextContent(translations.en.educatorStudio.editor.previewFillBlankNote);
    });

    test('keeps long authored text inside a phone: the card, its options and its tips wrap instead of overflowing', () => {
        renderEditor(original);
        fireEvent.click(toggle());
        fireEvent.click(coachingToggle());

        // The section clips whatever it holds, and the two toggles can never be wider than the editor.
        expect(preview()).toHaveClass('overflow-hidden');
        expect(toggle()).toHaveClass('max-w-full', 'text-left');
        expect(coachingToggle()).toHaveClass('max-w-full', 'text-left');

        // Every authored text (a stem, an option, a hint, an explanation, a tip, a twin) breaks anywhere, so a long
        // word or an unspaced Chinese sentence can never push the card past a 375px viewport.
        const authored = [
            screen.getByTestId(`studio-preview-stem-${ITEM_ID}`),
            screen.getByTestId(`studio-preview-explanation-${ITEM_ID}`).querySelector('span'),
            screen.getByTestId(`studio-preview-hint-${ITEM_ID}`).querySelector('span'),
            ...Array.from(screen.getByTestId(`studio-preview-options-${ITEM_ID}`).querySelectorAll('li > span + span')),
            coachingPanel().querySelector('.bg-white > p[lang]'),
            coachingPanel().querySelector('.bg-white span[lang]')
        ];
        expect(authored).toHaveLength(9);
        expect(authored.every((element) => element !== null)).toBe(true);
        authored.forEach((element) => expect(element).toHaveClass('[overflow-wrap:anywhere]'));

        // Rows and panels give that text a shrinkable box to wrap in.
        within(screen.getByTestId(`studio-preview-options-${ITEM_ID}`)).getAllByRole('listitem').forEach((row) => expect(row).toHaveClass('min-w-0'));
        expect(coachingPanel().querySelector('.bg-white')).toHaveClass('min-w-0');
        expect(preview().querySelectorAll(':scope > div.min-w-0')).toHaveLength(3);
        // The badges wrap rather than push the card wide.
        expect(screen.getByTestId(`studio-preview-mechanic-${ITEM_ID}`).parentElement).toHaveClass('flex-wrap');
        expect(screen.getByTestId(`studio-preview-mechanic-${ITEM_ID}`)).toHaveClass('max-w-full');
        expect(screen.getByTestId(`studio-preview-objective-${ITEM_ID}`)).toHaveClass('max-w-full');
    });

    test('inside the Pack Studio the toggle rides along without changing any row, badge count or existing control', async () => {
        render(<EducatorPackStudio t={translations.en} />);
        await screen.findByTestId('studio-items');
        const rowsBefore = screen.getAllByTestId(/^studio-item-/).length;
        expect(rowsBefore).toBe(GOLDEN_UNIT_PACK_ITEM_COUNT);

        fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
        const editor = screen.getByTestId(`studio-editor-${ITEM_ID}`);
        expect(within(editor).getByRole('button', { name: TOGGLE_NAME })).toHaveAttribute('aria-expanded', 'false');
        // Collapsed, the studio reads exactly as before: same badge counts, same checkboxes, same Edited state.
        expect(screen.getAllByText('Spot & Fix')).toHaveLength(7);
        expect(screen.getAllByText('Evidence Highlight')).toHaveLength(4);
        expect(screen.getAllByRole('checkbox')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(screen.queryByTestId(`studio-edited-${ITEM_ID}`)).not.toBeInTheDocument();

        fireEvent.click(toggle());
        expect(screen.getByRole('region', { name: TOGGLE_NAME })).toBeInTheDocument();
        // The preview badge reads "Mechanic: Spot & Fix", so the row-badge counts the studio tests rely on are untouched.
        expect(screen.getAllByText('Spot & Fix')).toHaveLength(7);
        expect(screen.getAllByTestId(/^studio-item-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(screen.getAllByRole('checkbox')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(screen.getByTestId(`studio-item-${ITEM_ID}`)).toHaveAttribute('data-enabled', 'true');

        // Cancel still closes the editor and hands focus back to the Edit button.
        fireEvent.click(screen.getByTestId(`studio-edit-cancel-${ITEM_ID}`));
        expect(screen.queryByTestId(`studio-editor-${ITEM_ID}`)).not.toBeInTheDocument();
        expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).toHaveFocus();
        expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).toHaveAttribute('aria-expanded', 'false');
    });

    test('inside a Chinese studio the toggle keeps its bilingual name and the preview reads in Chinese', async () => {
        render(<EducatorPackStudio t={tFor('zh')} language="zh" />);
        await screen.findByTestId('studio-items');
        expect(screen.getAllByText('排雷修复')).toHaveLength(7);
        fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
        expect(screen.getAllByText('排雷修复')).toHaveLength(7);
        fireEvent.click(screen.getByRole('button', { name: TOGGLE_NAME }));
        expect(screen.getByRole('region', { name: TOGGLE_NAME })).toHaveTextContent('题型: 排雷修复');
        expect(screen.getAllByText('排雷修复')).toHaveLength(7);
        fireEvent.click(screen.getByRole('button', { name: COACHING_TOGGLE_NAME }));
        expect(screen.getByTestId(`studio-preview-coaching-${ITEM_ID}`)).toHaveTextContent(original.distractorFeedback!.visits.tipZh!);
    });
});

// ---- Contrast, recomputed from the real Tailwind palette (the editor sits in the dashboard's fixed-light island) ------

const theme = readFileSync(join(__dirname, '..', '..', '..', 'node_modules', 'tailwindcss', 'theme.css'), 'utf-8');

/** sRGB channels (0–1) of a Tailwind palette entry: `oklch(L% C H)` or `#rgb` / `#rrggbb`. */
function paletteChannels(name: string): [number, number, number] {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`unexpected palette name ${name}`);
    const declared = theme.match(new RegExp(`--color-${name}:\\s*([^;]+);`));
    if (!declared) throw new Error(`tailwindcss/theme.css has no --color-${name}`);
    const value = declared[1].trim();
    const oklch = value.match(/^oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)$/);
    if (oklch) return oklchToSrgb(Number(oklch[1]) / 100, Number(oklch[2]), Number(oklch[3]));
    const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
        const digits = hex[1].length === 3 ? hex[1].split('').map((digit) => digit + digit).join('') : hex[1];
        return [0, 2, 4].map((offset) => parseInt(digits.slice(offset, offset + 2), 16) / 255) as [number, number, number];
    }
    throw new Error(`--color-${name} is ${value}; this test reads oklch() and hex entries only`);
}

/** CSS Color 4 oklch → sRGB, each out-of-gamut channel clipped as a browser clips it. */
function oklchToSrgb(lightness: number, chroma: number, hueDegrees: number): [number, number, number] {
    const hue = (hueDegrees * Math.PI) / 180;
    const a = chroma * Math.cos(hue);
    const b = chroma * Math.sin(hue);
    const lRoot = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const mRoot = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const sRoot = (lightness - 0.0894841775 * a - 1.2914855489 * b) ** 3;
    const linear = [
        +4.0767416621 * lRoot - 3.3077115913 * mRoot + 0.2309699292 * sRoot,
        -1.2684380046 * lRoot + 2.6097574011 * mRoot - 0.3413193965 * sRoot,
        -0.0041960863 * lRoot - 0.7034186143 * mRoot + 1.707614701 * sRoot
    ];
    const gamma = (channel: number) => (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055);
    const clip = (channel: number) => Math.min(1, Math.max(0, channel));
    return linear.map((channel) => gamma(clip(channel))) as [number, number, number];
}

function relativeLuminance([red, green, blue]: [number, number, number]): number {
    const linear = (channel: number) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrastRatio(ink: string, surface: string): number {
    const inkLuminance = relativeLuminance(paletteChannels(ink));
    const surfaceLuminance = relativeLuminance(paletteChannels(surface));
    return (Math.max(inkLuminance, surfaceLuminance) + 0.05) / (Math.min(inkLuminance, surfaceLuminance) + 0.05);
}

/** Font-size and family utilities share the `text-` prefix with colour utilities; they are never colours. */
const NOT_A_COLOUR = /^text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|left|center|right|justify|start|end|nowrap|truncate|balance|pretty|sans|serif|mono|\[[\d.]+(?:px|rem|em)\])$/;

/** Border widths share the `border-` prefix with border colours (`border-2` is never a colour). */
const NOT_A_BORDER_COLOUR = /^border-(?:[0-9]+|x|y|t|b|l|r|rtl|ltr|solid|dashed|dotted|double|none|hidden|inherit|current)$/;

/** The palette name of the colour utility an element declares itself, or `undefined`. */
function ownColour(element: Element, prefix: 'bg' | 'text' | 'border'): string | undefined {
    for (const entry of Array.from(element.classList)) {
        if (!entry.startsWith(`${prefix}-`)) continue;
        if (prefix === 'text' && NOT_A_COLOUR.test(entry)) continue;
        if (prefix === 'border' && NOT_A_BORDER_COLOUR.test(entry)) continue;
        if (entry.includes('/')) throw new Error(`translucent tint "${entry}" is not supported by this check; use a solid surface`);
        return entry.slice(prefix.length + 1);
    }
    return undefined;
}

/** The text colour an element inherits: the nearest `text-<colour>` up the tree. */
function inheritedInk(element: Element): string {
    for (let node: Element | null = element; node; node = node.parentElement) {
        const ink = ownColour(node, 'text');
        if (ink) return ink;
    }
    throw new Error(`no text-<colour> utility above <${element.tagName.toLowerCase()}>`);
}

/** The surface an element sits on: the nearest `bg-<colour>` up the tree, else the white card. */
function inheritedSurface(element: Element): string {
    for (let node: Element | null = element; node; node = node.parentElement) {
        const surface = ownColour(node, 'bg');
        if (surface) return surface;
    }
    return 'white';
}

describe('the Learner Preview is a light-surface citizen', () => {
    test('carries no dark: utility, and every text pair in the expanded card clears WCAG AA (4.5:1) in both languages', () => {
        const shortfalls: string[] = [];
        let checked = 0;
        (['en', 'zh'] as const).forEach((language) => {
            const { unmount } = render(<StudioItemEditor item={original} onSave={jest.fn()} onCancel={jest.fn()} t={tFor(language)} language={language} />);
            fireEvent.click(toggle());
            fireEvent.click(coachingToggle());
            const card = previewCard();
            // No `dark:` variant anywhere in the card, so nothing changes when the app is dark.
            card.querySelectorAll('*').forEach((element) => {
                Array.from(element.classList).forEach((entry) => expect(entry.startsWith('dark:')).toBe(false));
            });
            Array.from(card.classList).forEach((entry) => expect(entry.startsWith('dark:')).toBe(false));
            card.querySelectorAll('*').forEach((element) => {
                const hasDirectText = Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim());
                if (!hasDirectText) return;
                checked += 1;
                const ink = inheritedInk(element);
                const surface = inheritedSurface(element);
                const ratio = contrastRatio(ink, surface);
                if (!(ratio >= 4.5)) shortfalls.push(`${language} <${element.tagName.toLowerCase()}> "${(element.textContent ?? '').slice(0, 40)}": ${ink} on ${surface} = ${ratio.toFixed(2)}:1`);
            });
            // The two toggles are identified by a border as well as by text: the border must hold 3:1 against its fill.
            [[toggle(), 'main toggle'], [coachingToggle(), 'coaching toggle']].forEach(([button, label]) => {
                const fill = ownColour(button as Element, 'bg')!;
                const border = ownColour(button as Element, 'border')!;
                const ratio = contrastRatio(border, fill);
                if (!(ratio >= 3)) shortfalls.push(`${language} ${label} border: ${border} on ${fill} = ${ratio.toFixed(2)}:1 (needs 3:1)`);
            });
            // The main toggle's hover / open fill keeps its ink readable.
            expect(contrastRatio('slate-900', 'slate-100')).toBeGreaterThanOrEqual(4.5);
            expect(contrastRatio('amber-900', 'amber-100')).toBeGreaterThanOrEqual(4.5);
            unmount();
        });
        // The scan really looked at the expanded card in both languages: note, badges, stem, options, hint, explanation, toggles, sample, twin.
        expect(checked).toBeGreaterThanOrEqual(40);
        expect(shortfalls).toEqual([]);
    });

    test('reads the palette reader honestly (anchors)', () => {
        expect(contrastRatio('white', 'black')).toBeCloseTo(21, 0);
        expect(contrastRatio('amber-600', 'white')).toBeCloseTo(3.19, 1);
        expect(ownColour(previewToggleFixture('text-xs font-black text-amber-900'), 'text')).toBe('amber-900');
    });
});

/** A throwaway element so the anchor test can exercise `ownColour` against a real class list. */
function previewToggleFixture(classes: string): Element {
    const element = document.createElement('span');
    element.className = classes;
    return element;
}
