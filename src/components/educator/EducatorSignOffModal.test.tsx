import { useRef, useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { EducatorSignOffModal, type SignOffQueueEntry } from './EducatorSignOffModal';
import { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import type { UnitPackItem } from '@/lib/data/unitPack';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

const byId = (id: string): UnitPackItem => GOLDEN_UNIT_PACK.items.find((item) => item.id === id)!;
const SPOT_FIX = byId('past-visited-spot-fix');
const PROBE = GOLDEN_UNIT_PACK.items.find((item) => item.assessmentRole === 'delayed-probe')!;
const READING = GOLDEN_UNIT_PACK.items.find((item) => item.learningObjectiveId === 'reading_inference')!;
/** Synthetic uncoached copy of a real practice item so the queue's advisory-never-blocks rule stays pinned even now that all 124 built-in items are coached. */
const UNCOACHED: UnitPackItem = { ...byId('past-played-spot-fix'), distractorFeedback: undefined };

/** Three real Golden Pack items in studio order: a coached Spot & Fix, a Memory Echo, and an uncoached mechanic item. */
const QUEUE: SignOffQueueEntry[] = [SPOT_FIX, PROBE, UNCOACHED].map((item) => ({ key: `starter-golden-${item.id}`, item }));

interface HarnessProps {
    items?: readonly SignOffQueueEntry[];
    initialApproved?: string[];
    t?: (typeof translations)['en'];
    language?: 'en' | 'zh';
}

/** Owns the approval set the way the studio does, so the queue's callbacks can be observed end to end. */
function Harness({ items = QUEUE, initialApproved = [], t = translations.en, language = 'en' }: HarnessProps) {
    const [approved, setApproved] = useState<ReadonlySet<string>>(() => new Set(initialApproved));
    const [open, setOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<SignOffQueueEntry | null>(null);
    const [closes, setCloses] = useState(0);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    return (
        <>
            <button ref={triggerRef} type="button" data-testid="trigger" onClick={() => setOpen(true)}>Open sign-off</button>
            <output data-testid="approved-keys">{Array.from(approved).join(',')}</output>
            <output data-testid="closes">{closes}</output>
            {editTarget && <output data-testid="edit-target">{editTarget.key}|{editTarget.item.question}</output>}
            {open && (
                <EducatorSignOffModal
                    items={items}
                    approvedKeys={approved}
                    onApprove={(key) => setApproved((previous) => new Set(previous).add(key))}
                    onRevoke={(key) => setApproved((previous) => {
                        const next = new Set(previous);
                        next.delete(key);
                        return next;
                    })}
                    onEdit={(key, item) => { setEditTarget({ key, item }); setOpen(false); }}
                    onClose={() => { setOpen(false); setCloses((count) => count + 1); }}
                    returnFocusTo={triggerRef}
                    t={t}
                    language={language}
                />
            )}
        </>
    );
}

const openQueue = () => fireEvent.click(screen.getByTestId('trigger'));
const dialog = () => screen.getByRole('dialog');
const position = () => screen.getByTestId('signoff-position');
const approveButton = () => screen.getByTestId('signoff-approve-item') as HTMLButtonElement;
const checkRow = (id: string) => screen.getByTestId(`signoff-check-${id}`);

describe('EducatorSignOffModal', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('opens as a labelled modal dialog, focuses Close, and shows the first item in full with its answer key marked cleanly', () => {
        render(<Harness />);
        openQueue();

        expect(screen.getByRole('dialog', { name: 'Educator Sign-Off Queue' })).toBe(dialog());
        expect(dialog()).toHaveAttribute('aria-modal', 'true');
        expect(dialog()).toHaveAttribute('data-export-private', 'true');
        expect(dialog()).toHaveAttribute('data-reduce-motion', 'false');
        expect(screen.getByTestId('signoff-close')).toHaveFocus();
        expect(screen.getByTestId('signoff-close').className).toContain('min-h-[44px]');
        expect(position()).toHaveTextContent('Item 1 of 3');
        expect(screen.getByTestId('signoff-queue-progress')).toHaveTextContent('Sign-Off: 0 / 3 approved');

        const item = screen.getByTestId('signoff-item');
        expect(item).toHaveAttribute('data-item-id', SPOT_FIX.id);
        expect(screen.getByTestId('signoff-stem')).toHaveTextContent(SPOT_FIX.question);
        expect(screen.getByTestId('signoff-hint')).toHaveTextContent(SPOT_FIX.hint as string);
        expect(screen.getByTestId('signoff-explanation')).toHaveTextContent(SPOT_FIX.explanation);
        expect(screen.getByTestId('signoff-role')).toHaveTextContent('Assessment role: Practice');
        expect(item).toHaveTextContent('Objective: Basic Past Tense');
        expect(screen.getByTestId('signoff-gremlin')).toHaveTextContent('Gremlin: Clock-Thief Gremlin');
        expect(screen.getByTestId('signoff-approval-state')).toHaveAttribute('data-state', 'pending');
        expect(screen.getByTestId('signoff-approval-state')).toHaveTextContent('Sign-off: Needs review');

        // Every option is listed, and exactly the keyed answer carries the "Answer key" mark (icon + text, never colour alone).
        const options = within(screen.getByTestId('signoff-options')).getAllByRole('listitem');
        expect(options.map((option) => option.textContent)).toEqual([
            'A.visitedAnswer key', 'B.visits', 'C.visit', 'D.visiting'
        ]);
        options.forEach((option, index) => expect(option).toHaveAttribute('data-answer', index === SPOT_FIX.correctIndex ? 'true' : 'false'));
        expect(screen.getByTestId(`signoff-option-${SPOT_FIX.correctIndex}`)).toHaveTextContent('Answer key');

        // Bilingual coaching preview for each wrong option, and none for the answer.
        expect(within(screen.getByTestId('signoff-coaching')).getAllByRole('listitem').map((row) => row.getAttribute('data-state'))).toEqual(['bilingual', 'bilingual', 'bilingual']);
        expect(screen.getByTestId('signoff-coaching-1')).toHaveTextContent('If a student picks “visits”:');
        expect(screen.getByTestId('signoff-coaching-1')).toHaveTextContent(SPOT_FIX.distractorFeedback!.visits.tip);
        expect(screen.getByTestId('signoff-coaching-1')).toHaveTextContent(SPOT_FIX.distractorFeedback!.visits.tipZh);
        expect(screen.queryByTestId('signoff-coaching-0')).not.toBeInTheDocument();
    });

    test('shows the live five-check audit with pass, advisory and blocking states that carry text, not colour alone', () => {
        render(<Harness />);
        openQueue();

        const checks = screen.getByTestId('signoff-checks');
        expect(within(checks).getAllByRole('listitem').map((row) => row.getAttribute('data-testid'))).toEqual([
            'signoff-check-no-stem-leak', 'signoff-check-no-hint-leak', 'signoff-check-distractor-coaching', 'signoff-check-gremlin-tagged', 'signoff-check-measurement-context'
        ]);
        within(checks).getAllByRole('listitem').forEach((row) => {
            expect(row).toHaveAttribute('data-state', 'pass');
            expect(row).toHaveTextContent('Passed');
        });
        expect(checkRow('no-stem-leak')).toHaveTextContent('Stem does not print the answer');
        expect(checkRow('no-stem-leak')).toHaveTextContent('The stem never prints the answer "visited".');
        expect(checkRow('gremlin-tagged')).toHaveTextContent('Misconception Gremlin attached');
        expect(checkRow('measurement-context')).toHaveTextContent('Measurement context valid');
        expect(approveButton()).toBeEnabled();
        expect(screen.queryByTestId('signoff-blocked')).not.toBeInTheDocument();
    });

    test('approves one item at a time, advancing to the next unapproved item, and finishes on an honest all-approved state', () => {
        render(<Harness />);
        openQueue();

        fireEvent.click(approveButton());
        expect(screen.getByTestId('approved-keys')).toHaveTextContent(`starter-golden-${SPOT_FIX.id}`);
        expect(position()).toHaveTextContent('Item 2 of 3');
        expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', PROBE.id);
        expect(screen.getByTestId('signoff-role')).toHaveTextContent('Assessment role: Memory Echo · 24h');
        expect(screen.getByTestId('signoff-queue-progress')).toHaveTextContent('Sign-Off: 1 / 3 approved');
        expect(screen.queryByTestId('signoff-all-approved')).not.toBeInTheDocument();

        fireEvent.click(approveButton());
        expect(screen.getByTestId('approved-keys')).toHaveTextContent(`starter-golden-${SPOT_FIX.id},starter-golden-${PROBE.id}`);
        expect(position()).toHaveTextContent('Item 3 of 3');
        expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', UNCOACHED.id);
        // An uncoached mechanic item is an advisory, never a veto: the educator's judgment decides.
        expect(checkRow('distractor-coaching')).toHaveAttribute('data-state', 'advisory');
        expect(checkRow('distractor-coaching')).toHaveTextContent('Advisory');
        expect(checkRow('distractor-coaching')).toHaveTextContent('No bilingual tip for');
        expect(screen.getByTestId('signoff-coaching-1')).toHaveTextContent('No bilingual coaching for this option');
        expect(approveButton()).toBeEnabled();

        // The last approval stays on the item and announces the finished state; there is still no "approve all" anywhere.
        fireEvent.click(approveButton());
        expect(screen.getByTestId('approved-keys').textContent?.split(',')).toHaveLength(3);
        expect(position()).toHaveTextContent('Item 3 of 3');
        expect(screen.getByTestId('signoff-all-approved')).toHaveTextContent('Every selected item is approved');
        expect(screen.getByTestId('signoff-all-approved')).toHaveTextContent('All 3 items carry your educator-approved stamp.');
        expect(screen.getByTestId('signoff-queue-progress')).toHaveTextContent('Sign-Off: 3 / 3 approved');
        expect(screen.queryByTestId('signoff-approve-item')).not.toBeInTheDocument();
        expect(screen.getByTestId('signoff-revoke-item')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /approve all/i })).not.toBeInTheDocument();
        expect(within(dialog()).queryByRole('button', { name: /all/i })).not.toBeInTheDocument();
        expect(screen.getByTestId('signoff-next-unapproved')).toBeDisabled();
    });

    test('blocks approval while a check fails, explains why, and points the disabled button at the explanation', () => {
        const leaky: UnitPackItem = { ...SPOT_FIX, hint: 'The answer is visited.' };
        render(<Harness items={[{ key: 'leaky', item: leaky }, { key: 'probe', item: PROBE }]} />);
        openQueue();

        expect(checkRow('no-hint-leak')).toHaveAttribute('data-state', 'blocking');
        expect(checkRow('no-hint-leak')).toHaveTextContent('Blocks approval');
        expect(checkRow('no-hint-leak')).toHaveTextContent('The hint prints the answer "visited". Point to the clue instead.');
        expect(approveButton()).toBeDisabled();
        expect(approveButton()).toHaveAccessibleDescription('Fix the blocking issue first: tap Edit This Item, correct the item, then approve it.');
        expect(screen.getByTestId('signoff-blocked')).toHaveAttribute('role', 'alert');
        expect(dialog()).toHaveAttribute('data-ready', 'false');

        fireEvent.click(approveButton());
        expect(screen.getByTestId('approved-keys')).toHaveTextContent(/^$/);
        expect(position()).toHaveTextContent('Item 1 of 2');

        // A blocked item can still be stepped past: the rest of the queue is not held hostage by one bad item.
        fireEvent.click(screen.getByTestId('signoff-next'));
        expect(position()).toHaveTextContent('Item 2 of 2');
        expect(approveButton()).toBeEnabled();
        expect(dialog()).toHaveAttribute('data-ready', 'true');
    });

    test('revokes an approval on request and returns the item to the needs-review state', () => {
        render(<Harness initialApproved={[QUEUE[0].key]} />);
        // Opens on the first item still waiting, not on an approved one.
        openQueue();
        expect(position()).toHaveTextContent('Item 2 of 3');

        fireEvent.click(screen.getByTestId('signoff-previous'));
        expect(position()).toHaveTextContent('Item 1 of 3');
        expect(screen.getByTestId('signoff-approval-state')).toHaveAttribute('data-state', 'approved');
        expect(screen.getByTestId('signoff-approval-state')).toHaveTextContent('Sign-off: Approved');
        expect(dialog()).toHaveAttribute('data-approved', 'true');

        fireEvent.click(screen.getByTestId('signoff-revoke-item'));
        expect(screen.getByTestId('approved-keys')).toHaveTextContent(/^$/);
        expect(screen.getByTestId('signoff-approval-state')).toHaveAttribute('data-state', 'pending');
        expect(screen.getByTestId('signoff-approval-state')).toHaveTextContent('Sign-off: Needs review');
        expect(approveButton()).toBeEnabled();
        expect(position()).toHaveTextContent('Item 1 of 3');
    });

    test('hands an item to the editor with its exact key and content, closing the queue', () => {
        render(<Harness />);
        openQueue();
        fireEvent.click(screen.getByTestId('signoff-next'));
        fireEvent.click(screen.getByTestId('signoff-edit-item'));

        expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();
        expect(screen.getByTestId('edit-target')).toHaveTextContent(`starter-golden-${PROBE.id}|${PROBE.question}`);
        // Closing for an edit is not an Escape: the close counter is untouched.
        expect(screen.getByTestId('closes')).toHaveTextContent(/^0$/);
    });

    test('closes on Escape, returns focus to the trigger, and traps Tab inside the dialog', () => {
        render(<Harness />);
        const trigger = screen.getByTestId('trigger');
        fireEvent.click(trigger);
        expect(screen.getByTestId('signoff-close')).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();
        expect(screen.getByTestId('closes')).toHaveTextContent(/^1$/);
        expect(trigger).toHaveFocus();

        // Re-open: Tab from the last control wraps to the first, and Shift+Tab from the first wraps to the last.
        fireEvent.click(trigger);
        const focusable = Array.from(dialog().querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        expect(first).toBe(screen.getByTestId('signoff-close'));
        expect(last).toBe(screen.getByTestId('signoff-edit-item'));
        last.focus();
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(first).toHaveFocus();
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(last).toHaveFocus();
        // Clicking the backdrop closes too, and focus still comes back to the trigger.
        fireEvent.click(screen.getByTestId('signoff-backdrop'));
        expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    test('every control is at least 44px, the review body is a labelled focusable scroll region, and a step resets its scroll', () => {
        render(<Harness />);
        openQueue();

        within(dialog()).getAllByRole('button').forEach((button) => expect(button.className).toContain('min-h-[44px]'));
        const region = screen.getByTestId('signoff-scroll-region');
        expect(region).toHaveAttribute('role', 'region');
        expect(region).toHaveAttribute('tabindex', '0');
        expect(region).toHaveAccessibleName('Item review (scrolls)');
        // Previous is disabled on the first item, Next on the last; both stay 44px while disabled.
        expect(screen.getByTestId('signoff-previous')).toBeDisabled();
        expect(screen.getByTestId('signoff-previous').className).toContain('min-h-[44px]');
        expect(screen.getByTestId('signoff-next')).toBeEnabled();
        region.scrollTop = 240;
        fireEvent.click(screen.getByTestId('signoff-next'));
        expect(region.scrollTop).toBe(0);
        expect(screen.getByTestId('signoff-previous')).toBeEnabled();
        fireEvent.click(screen.getByTestId('signoff-next'));
        expect(position()).toHaveTextContent('Item 3 of 3');
        expect(screen.getByTestId('signoff-next')).toBeDisabled();
        expect(screen.getByTestId('signoff-previous')).toBeEnabled();
        expect(screen.getByTestId('signoff-next').className).toContain('min-h-[44px]');
    });

    test('jumps to the next unapproved item and wraps around, skipping approved ones', () => {
        render(<Harness initialApproved={[QUEUE[0].key, QUEUE[1].key]} />);
        openQueue();
        expect(position()).toHaveTextContent('Item 3 of 3');
        // Only the current item is unapproved, so there is nowhere else to jump to.
        expect(screen.getByTestId('signoff-next-unapproved')).toBeDisabled();

        fireEvent.click(screen.getByTestId('signoff-previous'));
        expect(position()).toHaveTextContent('Item 2 of 3');
        expect(screen.getByTestId('signoff-next-unapproved')).toBeEnabled();
        fireEvent.click(screen.getByTestId('signoff-next-unapproved'));
        expect(position()).toHaveTextContent('Item 3 of 3');
    });

    test('explains an empty queue instead of offering a blank review', () => {
        render(<Harness items={[]} />);
        openQueue();
        expect(screen.getByTestId('signoff-empty')).toHaveTextContent('Nothing to review');
        expect(screen.queryByTestId('signoff-item')).not.toBeInTheDocument();
        expect(screen.queryByTestId('signoff-approve-item')).not.toBeInTheDocument();
        expect(screen.getByTestId('signoff-close')).toHaveFocus();
    });

    test('switches the entrance animation off under prefers-reduced-motion', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        render(<Harness />);
        openQueue();
        expect(dialog()).toHaveAttribute('data-reduce-motion', 'true');
    });

    test('renders the queue fully in Chinese for a zh studio', () => {
        render(<Harness t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
        openQueue();

        expect(screen.getByRole('dialog', { name: '教师签字确认队列' })).toBeInTheDocument();
        expect(position()).toHaveTextContent('第 1 / 3 题');
        expect(screen.getByTestId('signoff-queue-progress')).toHaveTextContent('签字确认：0 / 3 已通过');
        expect(screen.getByTestId('signoff-role')).toHaveTextContent('测评角色：练习');
        expect(screen.getByTestId('signoff-gremlin')).toHaveTextContent('捣蛋鬼：时光偷词怪');
        expect(screen.getByTestId('signoff-approval-state')).toHaveTextContent('签字确认：待审核');
        expect(screen.getByTestId('signoff-option-0')).toHaveTextContent('答案');
        expect(screen.getByTestId('signoff-coaching-1')).toHaveTextContent('如果学生选了“visits”：');
        expect(checkRow('no-stem-leak')).toHaveTextContent('题干没有印出答案');
        expect(checkRow('no-stem-leak')).toHaveTextContent('题干没有印出答案“visited”。');
        expect(screen.getByRole('button', { name: '通过此题' })).toBe(screen.getByTestId('signoff-approve-item'));
        expect(screen.getByRole('button', { name: '编辑此题' })).toBe(screen.getByTestId('signoff-edit-item'));
        expect(screen.getByTestId('signoff-previous')).toHaveTextContent('上一题');
        expect(screen.getByTestId('signoff-next')).toHaveTextContent('下一题');
        expect(screen.getByTestId('signoff-next-unapproved')).toHaveTextContent('下一题未通过');

        fireEvent.click(screen.getByTestId('signoff-approve-item'));
        expect(position()).toHaveTextContent('第 2 / 3 题');
        expect(screen.getByTestId('signoff-role')).toHaveTextContent('测评角色：记忆回声 · 24 小时');
        fireEvent.click(screen.getByTestId('signoff-approve-item'));
        expect(checkRow('distractor-coaching')).toHaveTextContent('提醒');
        fireEvent.click(screen.getByTestId('signoff-approve-item'));
        expect(screen.getByTestId('signoff-all-approved')).toHaveTextContent('所有已选题目均已通过');
        expect(screen.getByRole('button', { name: '撤销通过' })).toBeInTheDocument();
    });

    test('a blocked item explains itself in Chinese, and the privacy note is bilingual', () => {
        const zh = translations.zh as unknown as (typeof translations)['en'];
        const leaky: UnitPackItem = { ...READING, question: 'Read: "Mia went home." What did Mia do?', type: 'grammar', learningObjectiveId: 'past_tense_basic', correctAnswer: 'went', correctIndex: 0, options: ['went', 'go', 'goes', 'going'], hint: 'The answer is went.' };
        render(<Harness items={[{ key: 'leaky', item: leaky }]} t={zh} language="zh" />);
        openQueue();
        expect(checkRow('no-stem-leak')).toHaveAttribute('data-state', 'blocking');
        expect(checkRow('no-stem-leak')).toHaveTextContent('题干直接印出了答案“went”。语法形式题的题干应给出动词原形或线索。');
        expect(checkRow('no-hint-leak')).toHaveTextContent('提示印出了答案“went”。请改为指向线索。');
        expect(approveButton()).toBeDisabled();
        expect(approveButton()).toHaveAccessibleDescription('请先修正阻止项：点击“编辑此题”，修改后再通过。');
        expect(screen.getByTestId('signoff-privacy')).toHaveTextContent('隐私说明：通过标记是匿名的本地工作流印章（educator-approved），不会保存或导出教师姓名、邮箱、学校或设备信息。');
    });

    test('carries the explicit anti-PII note: approvals are anonymous local stamps and automated checks never replace the educator', () => {
        render(<Harness />);
        openQueue();
        const note = screen.getByTestId('signoff-privacy');
        expect(note).toHaveTextContent('approvals are anonymous local workflow stamps (educator-approved)');
        expect(note).toHaveTextContent('No teacher name, email, school, or device detail is stored or exported');
        expect(note).toHaveTextContent('Automated checks support — never replace — your classroom judgment.');
        expect(document.body.textContent).not.toMatch(/teacherName|emailAddress|schoolName/);
    });
});
