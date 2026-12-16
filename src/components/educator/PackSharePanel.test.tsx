import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PackSharePanel } from './PackSharePanel';
import { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID } from '@/lib/data/goldenUnitPack';
import { WHISPERING_HARBOR_PACK } from '@/lib/data/starterUnitPacks';
import { buildReviewedUnitPack, type ReviewedUnitPack } from '@/lib/data/unitPack';
import { MAX_QR_SHARE_URL_CHARS, buildPackShareLink, decodePackShareHash } from '@/lib/data/packShareBundle';

const ORIGIN = window.location.origin;
const zh = translations.zh as unknown as (typeof translations)['en'];

/** A small teacher-authored pack (three short practice items) that fits a classroom camera. */
function tinyPack(): ReviewedUnitPack {
    const item = (index: number, stem: string, answer: string, context: string) => ({
        id: `booster-${index}`,
        type: 'grammar',
        question: stem,
        options: [answer, 'go', 'goes', 'going'],
        correctIndex: 0,
        correctAnswer: answer,
        explanation: `Yesterday points to the past, so ${answer} is correct.`,
        hint: 'Find the past-time word first.',
        skillTag: `past_tense:booster_${index}`,
        difficulty: 'medium',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        reviewerStatus: 'educator-edited',
        sourceContextSpan: context,
        itemFamilyId: `family_booster_${index}`,
        contextId: `booster_context_${index}`
    });
    return buildReviewedUnitPack({
        packId: 'grade-five-booster',
        title: 'Grade 5 Booster',
        titleZh: '五年级强化',
        gradeBand: 'grade-5',
        reviewerStatus: 'educator-edited',
        createdAt: '2026-12-16T00:00:00.000Z',
        items: [
            item(1, 'Yesterday, Ava ___ (go) to the park. Choose the correct past-tense verb.', 'went', 'Yesterday, Ava went to the park.'),
            item(2, 'Last night, Ben ___ (see) a comet. Choose the correct past-tense verb.', 'saw', 'Last night, Ben saw a comet.'),
            item(3, 'On Monday, Cleo ___ (take) the bus. Choose the correct past-tense verb.', 'took', 'On Monday, Cleo took the bus.')
        ]
    });
}

/** An edited chapter: a valid custom pack whose compressed link is far too long for a classroom camera. */
function editedChapter(): ReviewedUnitPack {
    return buildReviewedUnitPack({
        packId: 'edited-harbor',
        title: 'Harbor of Whispering Maps (my edits)',
        reviewerStatus: 'educator-edited',
        createdAt: '2026-12-16T00:00:00.000Z',
        items: WHISPERING_HARBOR_PACK.items.map((item, index) => (index === 0 ? { ...item, explanation: `${item.explanation} Edited.` } : item))
    });
}

/** A valid pack whose JSON exceeds the 128 KB a share link may carry. */
function oversizedPack(): ReviewedUnitPack {
    const base = tinyPack().items[0];
    return buildReviewedUnitPack({
        packId: 'heavy-pack',
        title: 'Heavy Pack',
        reviewerStatus: 'educator-edited',
        createdAt: '2026-12-16T00:00:00.000Z',
        items: Array.from({ length: 60 }, (_, index) => ({
            ...base,
            id: `heavy-${index}`,
            question: `Yesterday, P${index} ___ (go) to the park. ${'Choose the correct past-tense verb. '.repeat(8)}`,
            explanation: `Explanation ${index}: ${'The sentence talks about a finished past action, so the verb takes its past form. '.repeat(4)}`,
            hint: `Hint ${index}: ${'Find the past-time word first. '.repeat(6)}`,
            sourceContextSpan: `Context ${index}: ${'The sentence talks about a finished past action. '.repeat(12)}`,
            skillTag: `past_tense:heavy_${index}`,
            itemFamilyId: `family_heavy_${index}`,
            contextId: `heavy_context_${index}`,
            distractorFeedback: {
                go: { causeTag: 'tense_confusion', tip: `go: ${'This is not the finished past form, so it cannot follow a past-time clue. '.repeat(3)}` },
                goes: { causeTag: 'tense_confusion', tip: `goes: ${'This is not the finished past form, so it cannot follow a past-time clue. '.repeat(3)}` },
                going: { causeTag: 'spelling_or_form', tip: `going: ${'This is not the finished past form, so it cannot follow a past-time clue. '.repeat(3)}` }
            }
        }))
    });
}

const originalClipboard = (navigator as { clipboard?: unknown }).clipboard;
const originalExecCommand = document.execCommand;

function installClipboard(writeText: jest.Mock) {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
}

describe('PackSharePanel (Zero-Server Share Link & QR · V4 / R02)', () => {
    beforeEach(() => {
        (navigator as { clipboard?: unknown }).clipboard = originalClipboard;
        if (originalExecCommand) document.execCommand = originalExecCommand;
        else delete (document as { execCommand?: unknown }).execCommand;
    });

    afterEach(() => {
        (navigator as { clipboard?: unknown }).clipboard = originalClipboard;
        if (originalExecCommand) document.execCommand = originalExecCommand;
        else delete (document as { execCommand?: unknown }).execCommand;
    });

    test('renders the built-in reference link and a crisp black-on-white offline QR for an untouched chapter', () => {
        render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} />);

        const panel = screen.getByTestId('pack-share-panel');
        expect(panel).toHaveAttribute('data-export-private', 'true');
        expect(panel).toHaveAttribute('data-encoding', 'builtin');
        expect(panel).toHaveAttribute('data-qr-eligible', 'true');
        expect(screen.getByRole('heading', { level: 3, name: 'Zero-Server Share Link & QR' })).toBeInTheDocument();

        const input = screen.getByTestId('share-link-input');
        expect(input).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`);
        expect(input).toHaveAttribute('readonly');
        expect(input).toHaveAccessibleName('Share link for this pack');
        expect(input).toHaveClass('min-h-[44px]', 'min-w-0', 'w-full');

        const copyButton = screen.getByTestId('copy-share-link');
        expect(copyButton).toHaveTextContent('Copy Share Link');
        expect(copyButton).toHaveClass('min-h-[44px]');

        // The symbol is an accessible image, drawn on the device as black modules on a white quiet zone.
        const qr = screen.getByTestId('pack-share-qr');
        expect(qr).toHaveAttribute('role', 'img');
        expect(qr).toHaveAccessibleName('QR code that opens the shared pack "Lost Clockwork Library: Past Tense & Story Clues"');
        expect(qr.tagName.toLowerCase()).toBe('svg');
        expect(qr.querySelector('path')).toHaveAttribute('fill', '#000000');
        expect(qr.querySelector('rect')).toHaveAttribute('fill', '#ffffff');
        expect(qr).toHaveAttribute('viewBox', expect.stringMatching(/^-4 -4 \d+ \d+$/));
        expect(qr).toHaveAttribute('data-version', '4');
        expect(screen.getByTestId('pack-share-qr-frame')).toHaveClass('w-44');

        expect(screen.getByTestId('pack-share-kind')).toHaveTextContent(/Built-in chapter reference/);
        expect(screen.getByTestId('pack-share-kind')).toHaveTextContent('23 items');
        expect(screen.getByText(/Point a tablet or phone camera at the code/)).toBeInTheDocument();
        expect(screen.getByTestId('pack-share-privacy')).toHaveTextContent(/URL fragment/i);
        expect(screen.getByTestId('pack-share-privacy')).toHaveTextContent(/never send it to a server/i);
        expect(screen.getByTestId('pack-share-privacy')).toHaveTextContent(/never student data/i);
        expect(screen.queryByTestId('pack-share-qr-omitted')).not.toBeInTheDocument();
        expect(screen.getByTestId('share-copy-status')).toHaveAttribute('role', 'status');
        expect(screen.getByTestId('share-copy-status')).toHaveTextContent('');
    });

    test('Copy Share Link uses the clipboard API and confirms in a polite status line', async () => {
        const writeText: jest.Mock<Promise<void>, [string]> = jest.fn(async () => undefined);
        installClipboard(writeText);
        render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} />);
        const url = (screen.getByTestId('share-link-input') as HTMLInputElement).value;

        fireEvent.click(screen.getByTestId('copy-share-link'));

        await waitFor(() => expect(screen.getByTestId('share-copy-status')).toHaveTextContent('Link copied.'));
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(writeText.mock.calls[0][0]).toBe(url);
        expect(screen.getByTestId('share-copy-status')).toHaveAttribute('data-state', 'copied');
        expect(decodePackShareHash(url)).toEqual(expect.objectContaining({ valid: true, source: 'builtin' }));
    });

    test('without a clipboard API (a plain-http classroom network) it selects the link and names the exact keystroke', () => {
        (navigator as { clipboard?: unknown }).clipboard = undefined;
        delete (document as { execCommand?: unknown }).execCommand;
        render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} />);
        const input = screen.getByTestId('share-link-input') as HTMLInputElement;

        fireEvent.click(screen.getByTestId('copy-share-link'));

        const status = screen.getByTestId('share-copy-status');
        expect(status).toHaveAttribute('data-state', 'manual');
        expect(status).toHaveTextContent('Clipboard is unavailable here. The link is selected — press Ctrl+C (⌘C on Mac) to copy it.');
        expect(input).toHaveFocus();
        expect(input.selectionStart).toBe(0);
        expect(input.selectionEnd).toBe(input.value.length);
    });

    test('the legacy copy command still works where a browser only offers execCommand', () => {
        (navigator as { clipboard?: unknown }).clipboard = undefined;
        const execCommand = jest.fn(() => true);
        document.execCommand = execCommand;
        render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} />);

        fireEvent.click(screen.getByTestId('copy-share-link'));

        expect(execCommand).toHaveBeenCalledWith('copy');
        expect(screen.getByTestId('share-copy-status')).toHaveTextContent('Link copied.');
    });

    test('a clipboard that refuses (permission denied) falls through to the manual path instead of failing silently', async () => {
        installClipboard(jest.fn(async () => { throw new DOMException('denied', 'NotAllowedError'); }));
        delete (document as { execCommand?: unknown }).execCommand;
        render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} />);

        fireEvent.click(screen.getByTestId('copy-share-link'));

        await waitFor(() => expect(screen.getByTestId('share-copy-status')).toHaveAttribute('data-state', 'manual'));
        expect(screen.getByTestId('share-link-input')).toHaveFocus();
    });

    test('the copy result is keyed to its link: a new selection never shows a stale "copied"', async () => {
        const writeText = jest.fn(async () => undefined);
        installClipboard(writeText);
        const view = render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} />);
        fireEvent.click(screen.getByTestId('copy-share-link'));
        await waitFor(() => expect(screen.getByTestId('share-copy-status')).toHaveTextContent('Link copied.'));

        view.rerender(<PackSharePanel t={translations.en} pack={{ ...GOLDEN_UNIT_PACK, items: GOLDEN_UNIT_PACK.items.slice(0, 6) }} />);

        expect(screen.getByTestId('share-copy-status')).toHaveTextContent('');
        expect(screen.getByTestId('share-link-input')).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}:${GOLDEN_UNIT_PACK.items.slice(0, 6).map((item) => item.id).join(',')}`);
    });

    test('honestly omits the QR code for an edited chapter whose link is too dense for a classroom camera, and says why', () => {
        const pack = editedChapter();
        const link = buildPackShareLink(pack);
        expect(link.url.length).toBeGreaterThan(MAX_QR_SHARE_URL_CHARS);
        render(<PackSharePanel t={translations.en} pack={pack} />);

        expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'custom');
        expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-qr-eligible', 'false');
        expect(screen.queryByTestId('pack-share-qr')).not.toBeInTheDocument();
        const omitted = screen.getByTestId('pack-share-qr-omitted');
        expect(omitted).toHaveTextContent(`No QR code for this pack: the link is ${link.url.length} characters, more than the 1200 a classroom camera scans reliably.`);
        expect(omitted).toHaveTextContent('Use Copy Share Link or the .wqpack.json download instead.');
        // The link itself is still offered: copying it is the honest alternative.
        expect(screen.getByTestId('copy-share-link')).toBeInTheDocument();
        expect(screen.getByTestId('share-link-input')).toHaveValue(link.url);
        expect(screen.getByTestId('pack-share-kind')).toHaveTextContent(/Custom pack: a compressed bundle/);
    });

    test('a small custom pack keeps its QR code', () => {
        const pack = tinyPack();
        const link = buildPackShareLink(pack);
        expect(link.qrEligible).toBe(true);
        render(<PackSharePanel t={translations.en} pack={pack} />);
        expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'custom');
        expect(screen.getByTestId('pack-share-qr')).toHaveAccessibleName('QR code that opens the shared pack "Grade 5 Booster"');
        expect(screen.getByTestId('share-link-input')).toHaveValue(link.url);
    });

    test('withholds the link for a pack too large for a share link and points to the file instead', () => {
        const pack = oversizedPack();
        expect(buildPackShareLink(pack).oversized).toBe(true);
        render(<PackSharePanel t={translations.en} pack={pack} />);

        expect(screen.getByTestId('pack-share-too-large')).toHaveTextContent(/too large for a share link/);
        expect(screen.getByTestId('pack-share-too-large')).toHaveTextContent(/over the 128 KB limit/);
        expect(screen.getByTestId('pack-share-too-large')).toHaveTextContent('.wqpack.json');
        expect(screen.queryByTestId('copy-share-link')).not.toBeInTheDocument();
        expect(screen.queryByTestId('share-link-input')).not.toBeInTheDocument();
        expect(screen.queryByTestId('pack-share-qr')).not.toBeInTheDocument();
    });

    test('explains an unavailable selection instead of showing a broken link', () => {
        render(<PackSharePanel t={translations.en} pack={null} unavailableMessage="Select at least 3 items to share this pack." />);
        const notice = screen.getByTestId('pack-share-unavailable');
        expect(notice).toHaveAttribute('role', 'status');
        expect(notice).toHaveTextContent('Select at least 3 items to share this pack.');
        expect(screen.queryByTestId('copy-share-link')).not.toBeInTheDocument();
        expect(screen.queryByTestId('pack-share-qr')).not.toBeInTheDocument();
        expect(screen.getByTestId('pack-share-privacy')).toBeInTheDocument();
    });

    test('without a host message it says only that the selection is not a valid pack yet', () => {
        render(<PackSharePanel t={translations.en} pack={null} />);
        expect(screen.getByTestId('pack-share-unavailable')).toHaveTextContent('A share link appears as soon as the selection is a valid pack.');
        expect(screen.queryByTestId('copy-share-link')).not.toBeInTheDocument();
    });

    test('collapses and expands with a 44px toggle while the heading stays put', () => {
        render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} defaultCollapsed />);
        const toggle = screen.getByTestId('pack-share-toggle');
        expect(toggle).toHaveClass('min-h-[44px]');
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(toggle).not.toHaveAttribute('aria-controls');
        expect(toggle).toHaveTextContent('Show sharing');
        expect(screen.queryByTestId('share-link-input')).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 3, name: 'Zero-Server Share Link & QR' })).toBeInTheDocument();

        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(toggle).toHaveTextContent('Hide sharing');
        expect(screen.getByTestId('share-link-input')).toBeInTheDocument();
        expect(document.getElementById(toggle.getAttribute('aria-controls') as string)).toBe(screen.getByTestId('share-link-input').closest('div[id]'));
        fireEvent.click(toggle);
        expect(screen.queryByTestId('share-link-input')).not.toBeInTheDocument();
    });

    test('a dense but still scannable subset keeps its QR code and draws it larger', () => {
        const subset = { ...GOLDEN_UNIT_PACK, items: GOLDEN_UNIT_PACK.items.slice(0, 13) };
        const link = buildPackShareLink(subset);
        expect(link.qrEligible).toBe(true);
        expect(link.url.length).toBeGreaterThan(300);
        render(<PackSharePanel t={translations.en} pack={subset} />);
        const qr = screen.getByTestId('pack-share-qr');
        expect(Number(qr.getAttribute('data-version'))).toBeGreaterThan(10);
        expect(screen.getByTestId('pack-share-qr-frame')).toHaveClass('w-60', 'max-w-full');
    });

    test('honours an explicit base URL', () => {
        render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} baseUrl="https://classroom.example/demo" />);
        expect(screen.getByTestId('share-link-input')).toHaveValue(`https://classroom.example/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`);
    });

    test('makes no network request: the link and the QR are computed on the device', () => {
        const fetchSpy = jest.fn();
        const originalFetch = (globalThis as { fetch?: unknown }).fetch;
        (globalThis as { fetch?: unknown }).fetch = fetchSpy;
        try {
            render(<PackSharePanel t={translations.en} pack={GOLDEN_UNIT_PACK} />);
            fireEvent.click(screen.getByTestId('copy-share-link'));
            expect(fetchSpy).not.toHaveBeenCalled();
        } finally {
            (globalThis as { fetch?: unknown }).fetch = originalFetch;
        }
    });

    test('renders every line in Chinese for a zh studio', () => {
        render(<PackSharePanel t={zh} language="zh" pack={GOLDEN_UNIT_PACK} />);
        expect(screen.getByRole('heading', { level: 3, name: '零服务器分享链接与二维码' })).toBeInTheDocument();
        expect(screen.getByTestId('copy-share-link')).toHaveTextContent('复制分享链接');
        expect(screen.getByTestId('share-link-input')).toHaveAccessibleName('这个课时包的分享链接');
        expect(screen.getByTestId('pack-share-qr')).toHaveAccessibleName('打开分享课时包「失落的发条图书馆：过去时与故事线索」的二维码');
        expect(screen.getByTestId('pack-share-kind')).toHaveTextContent('内置章节引用');
        expect(screen.getByTestId('pack-share-kind')).toHaveTextContent('23 题');
        expect(screen.getByText(/用平板或手机相机对准二维码/)).toBeInTheDocument();
        expect(screen.getByTestId('pack-share-privacy')).toHaveTextContent('绝不会发送给任何服务器');
        expect(within(screen.getByTestId('pack-share-panel')).queryByText(/Built-in chapter/)).not.toBeInTheDocument();
        expect(screen.getByTestId('pack-share-toggle')).toHaveTextContent('收起分享');

        fireEvent.click(screen.getByTestId('copy-share-link'));
        expect(screen.getByTestId('share-copy-status')).toHaveTextContent('此处无法访问剪贴板。链接已选中——请按 Ctrl+C（Mac 为 ⌘C）复制。');
    });

    test('names the honest limits in Chinese for a dense custom pack', () => {
        render(<PackSharePanel t={zh} language="zh" pack={editedChapter()} />);
        const omitted = screen.getByTestId('pack-share-qr-omitted');
        expect(omitted).toHaveTextContent('这个课时包不生成二维码');
        expect(omitted).toHaveTextContent('超过课堂相机可靠扫描的 1200 字符上限');
        expect(omitted).toHaveTextContent('请改用“复制分享链接”或下载 .wqpack.json');
        expect(screen.queryByTestId('pack-share-qr')).not.toBeInTheDocument();
    });
});
