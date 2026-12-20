import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PassageDraftPanel } from './PassageDraftPanel';
import { translations } from '@/lib/translations';
import { SAMPLE_DRAFT_PASSAGES, draftItemsFromPassage, MAX_DRAFT_PASSAGE_CHARS, type PassageDraftResult } from '@/lib/data/passagePackDrafter';

/**
 * Passage-to-Pack Draft Assistant panel · Classroom Ecosystem V4 / R06.
 *
 * The panel is the studio's zero-AI drafting surface: a labelled textarea with a privacy reminder, two
 * 1-click synthetic samples, one prominent Generate button, a live privacy `alert` for emails and phone
 * numbers, a polite bilingual summary after a successful draft, and a bilingual `alert` when the engine
 * returns `ok === false`. Everything is local: these tests pin the exact hand-off to `onDraftReady`, the
 * EN / ZH parity of the copy, the ≥ 44px controls, and that nothing touches the network.
 */

const zh = translations.zh as unknown as (typeof translations)['en'];
type PanelProps = Parameters<typeof PassageDraftPanel>[0];

/** Mirrors the studio: the owner keeps the passage text and the last engine result and hands both back to the stateless panel. */
function Harness({ onDraftReady, ...props }: Omit<PanelProps, 'passage' | 'onPassageChange' | 'result'>) {
    const [passage, setPassage] = useState('');
    const [result, setResult] = useState<PassageDraftResult | null>(null);
    return (
        <PassageDraftPanel
            {...props}
            passage={passage}
            onPassageChange={setPassage}
            result={result}
            onDraftReady={(...args) => { setResult(args[0]); onDraftReady(...args); }}
        />
    );
}

function renderPanel(props: Partial<PanelProps> = {}) {
    const onDraftReady = jest.fn();
    const utils = render(<Harness t={translations.en} onDraftReady={onDraftReady} {...props} />);
    return { ...utils, onDraftReady };
}

const input = () => screen.getByTestId('passage-draft-input') as HTMLTextAreaElement;
const sample = (index: number) => screen.getByTestId(`passage-sample-${index}`);
const generate = () => screen.getByTestId('generate-passage-draft');
const warning = () => screen.queryByTestId('passage-privacy-warning');
const status = () => screen.queryByTestId('passage-draft-status');
const error = () => screen.queryByTestId('passage-draft-error');

/** jsdom has no layout, so the ≥ 44px promise is read from the Tailwind `min-h-[Npx]` utility the control carries. */
function minTargetPx(element: HTMLElement): number {
    const match = element.className.match(/min-h-\[(\d+)px\]/);
    return match ? Number(match[1]) : 0;
}

describe('PassageDraftPanel copy parity', () => {
    test('the EN and ZH passage copy share exactly the same key tree', () => {
        const keyTree = (value: unknown, prefix = ''): string[] => {
            if (value === null || typeof value !== 'object') return [prefix];
            return Object.keys(value as Record<string, unknown>).sort().flatMap((key) => keyTree((value as Record<string, unknown>)[key], `${prefix}.${key}`));
        };
        expect(keyTree(translations.zh.educatorStudio.passage)).toEqual(keyTree(translations.en.educatorStudio.passage));
        expect(translations.zh.educatorStudio.sourcePassage).toBeTruthy();
        expect(translations.zh.educatorStudio.emptyPassage).toBeTruthy();
        expect(translations.en.educatorStudio.sourcePassage).toBe('Draft from Passage');
        expect(translations.zh.educatorStudio.sourcePassage).toBe('段落草稿生成');
        // Every ZH template keeps every placeholder its EN twin has, so a filled string can never leak a raw `{key}`.
        Object.entries(translations.en.educatorStudio.passage).forEach(([key, en]) => {
            const zhValue = (translations.zh.educatorStudio.passage as unknown as Record<string, unknown>)[key];
            if (typeof en === 'string' && typeof zhValue === 'string') {
                const placeholders = en.match(/\{[a-z]+\}/g) ?? [];
                placeholders.forEach((placeholder) => expect(zhValue).toContain(placeholder));
            }
        });
    });
});

describe('PassageDraftPanel', () => {
    test('renders a labelled textarea with the privacy reminder, two 44px sample toggles, and a prominent 44px+ Generate button', () => {
        renderPanel();
        const textarea = input();
        // The textarea is labelled in words, described by the privacy reminder, and marked export-private like the rest of the educator controls.
        expect(screen.getByText('English passage')).toHaveAttribute('for', textarea.id);
        expect(textarea).toHaveAccessibleDescription('Paste an original or public-domain English passage — never paste student names, emails, or phone numbers.');
        expect(screen.getByTestId('passage-privacy-reminder')).toHaveTextContent(/never paste student names, emails, or phone numbers/);
        expect(screen.getByTestId('passage-draft-panel')).toHaveAttribute('data-export-private', 'true');
        expect(textarea).toHaveAttribute('maxlength', String(MAX_DRAFT_PASSAGE_CHARS));
        expect(textarea.value).toBe('');
        expect(screen.getByRole('heading', { level: 3, name: 'Passage-to-Pack Draft Assistant' })).toBeInTheDocument();

        // Two synthetic samples, both ≥ 44px, grouped under one label, neither pressed while the textarea is empty.
        const group = screen.getByRole('group', { name: 'Try a synthetic sample passage' });
        expect(within(group).getAllByRole('button')).toHaveLength(2);
        expect(within(group).getAllByRole('button')).toEqual([sample(0), sample(1)]);
        [0, 1].forEach((index) => {
            expect(minTargetPx(sample(index))).toBeGreaterThanOrEqual(44);
            expect(sample(index)).toHaveAttribute('aria-pressed', 'false');
            expect(sample(index)).toHaveTextContent(`Sample ${index + 1}: ${SAMPLE_DRAFT_PASSAGES[index].title}`);
        });

        // The primary action is the most prominent control in the panel and names the zero-AI promise.
        expect(minTargetPx(generate())).toBeGreaterThanOrEqual(44);
        expect(generate()).toHaveTextContent('Generate Local Draft (Zero AI)');
        expect(screen.getByText('Zero AI · On this device')).toBeInTheDocument();

        // Nothing has happened yet: no warning, no status, no error, and no live count unless the studio passes one.
        expect(warning()).not.toBeInTheDocument();
        expect(status()).not.toBeInTheDocument();
        expect(error()).not.toBeInTheDocument();
        expect(screen.queryByTestId('passage-draft-current-count')).not.toBeInTheDocument();
    });

    test('the 1-click sample buttons load both synthetic passages and draft their items through onDraftReady with the bilingual title', () => {
        const { onDraftReady } = renderPanel({ currentCount: 0 });
        expect(screen.getByTestId('passage-draft-current-count')).toHaveTextContent('0 drafts in the list below');

        // Sample 1: The Kite Festival.
        fireEvent.click(sample(0));
        expect(input().value).toBe(SAMPLE_DRAFT_PASSAGES[0].text);
        expect(sample(0)).toHaveAttribute('aria-pressed', 'true');
        expect(sample(1)).toHaveAttribute('aria-pressed', 'false');
        expect(onDraftReady).not.toHaveBeenCalled();

        fireEvent.click(generate());
        expect(onDraftReady).toHaveBeenCalledTimes(1);
        const [first, firstTitle, firstTitleZh] = onDraftReady.mock.calls[0];
        expect(first).toEqual(draftItemsFromPassage({ passage: SAMPLE_DRAFT_PASSAGES[0].text }));
        expect(first).toEqual(expect.objectContaining({ ok: true }));
        expect(first.items).toHaveLength(8);
        expect(first.summary.total).toBe(8);
        expect(first.summary.byMechanic['spot-fix']).toBe(3);
        expect(first.items.every((item) => item.assessmentRole === 'practice' && item.reviewerStatus === 'educator-edited')).toBe(true);
        expect(firstTitle).toBe('The Kite Festival');
        expect(firstTitleZh).toBe('风筝节');

        // A clean bilingual summary names both counts, and the per-mechanic chips account for every drafted item.
        expect(status()).toHaveAttribute('role', 'status');
        expect(status()).toHaveAttribute('data-state', 'ready');
        expect(status()).toHaveTextContent('Generated 8 practice drafts across 4 mechanics — review, edit, or sign off below.');
        expect(screen.getAllByTestId(/^passage-draft-mechanic-/).map((element) => element.textContent)).toEqual([
            'Spot & Fix · 3',
            'Evidence Highlight · 2',
            'Sentence Builder · 2',
            'Listen First · 1'
        ]);
        expect(error()).not.toBeInTheDocument();

        // Sample 2: Grandpa Lin's Garden, loaded with one click and drafted the same way.
        fireEvent.click(sample(1));
        expect(input().value).toBe(SAMPLE_DRAFT_PASSAGES[1].text);
        expect(sample(0)).toHaveAttribute('aria-pressed', 'false');
        expect(sample(1)).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(generate());
        expect(onDraftReady).toHaveBeenCalledTimes(2);
        const [second, secondTitle, secondTitleZh] = onDraftReady.mock.calls[1];
        expect(second).toEqual(draftItemsFromPassage({ passage: SAMPLE_DRAFT_PASSAGES[1].text }));
        expect(second.items.map((item) => item.id)).toContain('passage-s4-past-found-spot-fix');
        expect(second.items.map((item) => item.id)).not.toEqual(first.items.map((item) => item.id));
        expect(secondTitle).toBe('Grandpa Lin’s Garden');
        expect(secondTitleZh).toBe('林爷爷的菜园');
        expect(status()).toHaveTextContent('Generated 8 practice drafts across 4 mechanics');
    });

    test('a teacher-typed passage drafts without a suggested title, and a sample the teacher edits stops suggesting its title', () => {
        const { onDraftReady } = renderPanel();
        fireEvent.change(input(), { target: { value: 'Yesterday, Mia went to the park and bought a red kite. Every morning, Tom walks to school.' } });
        fireEvent.click(generate());
        expect(onDraftReady).toHaveBeenCalledTimes(1);
        const [result, title, titleZh] = onDraftReady.mock.calls[0];
        expect(result.ok).toBe(true);
        expect(result.items.length).toBeGreaterThan(0);
        expect(title).toBeUndefined();
        expect(titleZh).toBeUndefined();

        // Loading a sample and then changing one character: still a draft, but the sample title is no longer vouched for.
        fireEvent.click(sample(0));
        fireEvent.change(input(), { target: { value: `${SAMPLE_DRAFT_PASSAGES[0].text} Then they went home.` } });
        expect(sample(0)).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(generate());
        expect(onDraftReady).toHaveBeenCalledTimes(2);
        expect(onDraftReady.mock.calls[1][0].ok).toBe(true);
        expect(onDraftReady.mock.calls[1][1]).toBeUndefined();
    });

    test('the privacy warning alert appears the moment an email or phone number is typed, names exactly what to remove, and clears when it is gone', () => {
        renderPanel();
        expect(warning()).not.toBeInTheDocument();

        // An email address: a live alert naming the reason, wired into the textarea's description.
        fireEvent.change(input(), { target: { value: 'Contact mia@example.com for details.' } });
        expect(warning()).toHaveAttribute('role', 'alert');
        expect(warning()).toHaveAttribute('data-reasons', 'email');
        expect(warning()).toHaveTextContent('Remove contact details before drafting');
        expect(warning()).toHaveTextContent('This passage contains an email address.');
        expect(warning()).toHaveTextContent(/delete the email address or phone number, then generate/);
        expect(screen.getByTestId('passage-privacy-reason-email')).toHaveTextContent('an email address');
        expect(screen.queryByTestId('passage-privacy-reason-phone')).not.toBeInTheDocument();
        expect(input().getAttribute('aria-describedby')).toContain(warning()!.id);
        expect(input()).toHaveAccessibleDescription(/never paste student names/);
        expect(input()).toHaveAccessibleDescription(/This passage contains an email address/);

        // Both at once: each reason once, in the detector's fixed order.
        fireEvent.change(input(), { target: { value: 'Contact mia@example.com or call 555-123-4567 tomorrow.' } });
        expect(warning()).toHaveAttribute('data-reasons', 'email phone');
        expect(warning()).toHaveTextContent('This passage contains an email address and a phone number.');
        expect(screen.getByTestId('passage-privacy-reason-email')).toBeInTheDocument();
        expect(screen.getByTestId('passage-privacy-reason-phone')).toHaveTextContent('a phone number');

        // Removing the email leaves the phone warning, and only the phone reason.
        fireEvent.change(input(), { target: { value: 'Call 555-123-4567 tomorrow.' } });
        expect(warning()).toHaveAttribute('data-reasons', 'phone');
        expect(warning()).toHaveTextContent('This passage contains a phone number.');
        expect(screen.queryByTestId('passage-privacy-reason-email')).not.toBeInTheDocument();

        // Removing the last contact detail clears the alert and restores the plain reminder description.
        fireEvent.change(input(), { target: { value: 'Call tomorrow.' } });
        expect(warning()).not.toBeInTheDocument();
        expect(input().getAttribute('aria-describedby')).toBe(screen.getByTestId('passage-privacy-reminder').id);

        // Ordinary story prose (a year, a clock time, a count) never trips the detector.
        fireEvent.change(input(), { target: { value: SAMPLE_DRAFT_PASSAGES[0].text } });
        expect(warning()).not.toBeInTheDocument();
    });

    test('a draft from a passage with contact details still generates, but the summary repeats the privacy note', () => {
        const { onDraftReady } = renderPanel();
        fireEvent.change(input(), { target: { value: 'Yesterday, Mia went to the park. Write to mia@example.com for more. Every morning, Tom walks to school.' } });
        expect(warning()).toBeInTheDocument();
        fireEvent.click(generate());
        expect(onDraftReady).toHaveBeenCalledWith(expect.objectContaining({ ok: true, privacyWarning: { hasWarning: true, reasons: ['email'] } }));
        expect(status()).toBeInTheDocument();
        expect(screen.getByTestId('passage-draft-status-privacy')).toHaveTextContent('Contact details were detected in the passage: check every draft before sharing it.');
        // The warning is live from the passage, so it outlives the generate click.
        expect(warning()).toBeInTheDocument();
    });

    test('a blank, short, or target-free passage shows the bilingual engine error in an alert, hands over an empty result, and never crashes', () => {
        const { onDraftReady } = renderPanel();
        expect(() => fireEvent.click(generate())).not.toThrow();
        expect(error()).toHaveAttribute('role', 'alert');
        expect(error()).toHaveAttribute('data-state', 'error');
        expect(error()).toHaveTextContent('No drafts generated');
        expect(screen.getByTestId('passage-draft-error-message')).toHaveTextContent('Paste an English passage first — at least two complete sentences.');
        expect(onDraftReady).toHaveBeenCalledTimes(1);
        expect(onDraftReady).toHaveBeenCalledWith(expect.objectContaining({ ok: false, items: [], error: expect.stringMatching(/Paste an English passage/i), errorZh: expect.stringMatching(/请先粘贴/) }));
        expect(status()).not.toBeInTheDocument();

        // One sentence is still too short, and the panel shows the engine's reason rather than its own.
        fireEvent.change(input(), { target: { value: 'Yesterday, Mia went to the park.' } });
        fireEvent.click(generate());
        expect(error()).toHaveTextContent('at least two complete English sentences');
        expect(onDraftReady.mock.calls[1][0]).toEqual(expect.objectContaining({ ok: false, items: [] }));

        // Prose without a drafting target fails honestly too.
        fireEvent.change(input(), { target: { value: 'The sky is blue. The grass is green. Birds sing sweetly.' } });
        fireEvent.click(generate());
        expect(error()).toHaveTextContent('No practice targets found');
        expect(status()).not.toBeInTheDocument();

        // Recovering is one click away: the first good draft replaces the error with the summary.
        fireEvent.click(sample(1));
        fireEvent.click(generate());
        expect(error()).not.toBeInTheDocument();
        expect(status()).toHaveTextContent('Generated 8 practice drafts across 4 mechanics');
    });

    test('generates with zero network calls', () => {
        // jsdom ships no `fetch`; install a spy so any network attempt would both be recorded and fail loudly.
        const fetchSpy = jest.fn(() => Promise.reject(new Error('network must never be used')));
        const previous = (global as { fetch?: unknown }).fetch;
        (global as { fetch?: unknown }).fetch = fetchSpy;
        try {
            renderPanel();
            fireEvent.click(sample(0));
            fireEvent.click(generate());
            fireEvent.change(input(), { target: { value: 'mia@example.com' } });
            fireEvent.click(generate());
            fireEvent.click(generate());
            expect(fetchSpy).not.toHaveBeenCalled();
        } finally {
            (global as { fetch?: unknown }).fetch = previous;
        }
    });

    test('renders fully in Chinese, with the ZH error and summary, every text node tagged zh-CN, and the same ≥ 44px controls', () => {
        renderPanel({ language: 'zh', t: zh });
        expect(screen.getByRole('heading', { level: 3, name: '段落转课时包草稿助手' })).toBeInTheDocument();
        expect(screen.getByText('英文短文')).toHaveAttribute('for', input().id);
        expect(screen.getByTestId('passage-privacy-reminder')).toHaveTextContent('绝不要粘贴学生姓名、电子邮箱或电话号码。');
        expect(screen.getByRole('group', { name: '试试合成的示例短文' })).toBeInTheDocument();
        expect(sample(0)).toHaveTextContent('示例 1：风筝节');
        expect(sample(1)).toHaveTextContent('示例 2：林爷爷的菜园');
        expect(generate()).toHaveTextContent('本地生成草稿（零 AI）');
        [sample(0), sample(1)].forEach((button) => expect(minTargetPx(button)).toBeGreaterThanOrEqual(44));
        expect(minTargetPx(generate())).toBeGreaterThanOrEqual(44);
        expect(minTargetPx(input())).toBeGreaterThanOrEqual(44);

        // Blank passage: the engine's Simplified Chinese reason, not the English one.
        fireEvent.click(generate());
        expect(error()).toHaveAttribute('role', 'alert');
        expect(error()).toHaveTextContent('未生成草稿');
        expect(screen.getByTestId('passage-draft-error-message')).toHaveTextContent('请先粘贴一段英文短文——至少两个完整的句子。');
        expect(screen.getByTestId('passage-draft-error-message')).not.toHaveTextContent('Paste an English passage');

        // Privacy warning in Chinese with the Chinese reason chips.
        fireEvent.change(input(), { target: { value: '请联系 mia@example.com 或拨打 555-123-4567。' } });
        expect(warning()).toHaveAttribute('data-reasons', 'email phone');
        expect(warning()).toHaveTextContent('生成前请先删除联系方式');
        expect(warning()).toHaveTextContent('这段短文包含电子邮件地址和电话号码。');
        expect(screen.getByTestId('passage-privacy-reason-phone')).toHaveTextContent('电话号码');

        // A successful draft summarises in Chinese with Chinese mechanic names.
        fireEvent.click(sample(1));
        fireEvent.click(generate());
        expect(status()).toHaveTextContent('已生成 8 道练习草稿，覆盖 4 种题型——请在下方审核、编辑或签字确认。');
        expect(screen.getAllByTestId(/^passage-draft-mechanic-/).map((element) => element.textContent)).toEqual(['排雷修复 · 3', '寻证高亮 · 2', '语块组句 · 2', '听音先行 · 1']);

        // Every piece of panel copy carries its language for assistive tech.
        const panel = screen.getByTestId('passage-draft-panel');
        const textSpans = Array.from(panel.querySelectorAll('span[lang]'));
        expect(textSpans.length).toBeGreaterThan(10);
        textSpans.forEach((span) => expect(span).toHaveAttribute('lang', 'zh-CN'));
        expect(panel.querySelector('span[lang="en"]')).toBeNull();
    });
});
