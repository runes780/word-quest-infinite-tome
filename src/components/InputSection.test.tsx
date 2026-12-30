import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { InputSection } from './InputSection';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID, GOLDEN_UNIT_PACK_JSON } from '@/lib/data/goldenUnitPack';
import {
    CLOUDBRIDGE_WEATHER_PACK,
    FORGOTTEN_LETTERS_PACK,
    LANTERN_MARKET_PACK,
    MOONLIT_OBSERVATORY_PACK,
    MOONLIT_OBSERVATORY_PACK_ID,
    STARTER_UNIT_PACKS,
    WHISPERING_HARBOR_PACK,
    WHISPERING_HARBOR_PACK_ID
} from '@/lib/data/starterUnitPacks';
import { buildReviewedUnitPack, selectSessionItems, serializeUnitPack, type ReviewedUnitPack } from '@/lib/data/unitPack';
import { getActiveUnitPack, setActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { db, type LearningEvent } from '@/db/db';
import { buildMemoryEchoLaunch, type MemoryEchoLaunch } from '@/lib/data/retentionProbeResolver';
import { buildPackShareLink } from '@/lib/data/packShareBundle';
import { GOLDEN_STORY_CHAPTER } from '@/lib/data/storyChapter';
import { base64UrlEncode, utf8Encode } from '@/lib/offline/byteUtils';

const startGame = jest.fn();
const startLearningRun = jest.fn();
const setSettingsOpen = jest.fn();
const setLearnerFocusMode = jest.fn();
const mockRecognizeImageText = jest.fn();
let mockApiKey = 'test-key';
let mockLanguage: 'en' | 'zh' = 'en';
let mockLearnerFocusMode = false;
// The settings store is mocked, so a focus-toggle test re-renders by hand after the mocked
// setter flips the module-level flag (exactly what the persisted store would do).
let rerenderForFocusMode: (() => void) | null = null;
setLearnerFocusMode.mockImplementation((enabled: boolean) => {
    mockLearnerFocusMode = enabled;
    rerenderForFocusMode?.();
});

jest.mock('next/image', () => ({
    __esModule: true,
    default: ({ alt, src, ...props }: {
        alt: string;
        src: string;
        fill?: boolean;
        unoptimized?: boolean;
        sizes?: string;
        className?: string;
    }) => {
        const domProps = { ...props };
        delete domProps.fill;
        delete domProps.unoptimized;
        delete domProps.sizes;
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt={alt} src={src} {...domProps} />
        );
    }
}));

jest.mock('@/store/gameStore', () => ({
    useGameStore: () => ({
        startGame,
        startLearningRun
    }),
    __esModule: true
}));

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({
        apiKey: mockApiKey,
        apiProvider: 'openrouter',
        model: 'openai/gpt-4o-mini',
        setSettingsOpen,
        language: mockLanguage,
        learnerFocusMode: mockLearnerFocusMode,
        setLearnerFocusMode
    })
}));

jest.mock('@/lib/ai/openrouter', () => ({
    OpenRouterClient: jest.fn()
}));

jest.mock('@/lib/ocr/tesseractOcr', () => ({
    recognizeImageText: (...args: unknown[]) => mockRecognizeImageText(...args)
}));

const generateQuestionPackMock = jest.fn();

jest.mock('@/lib/ai/questionPipeline', () => ({
    generateQuestionPack: (...args: unknown[]) => generateQuestionPackMock(...args)
}));

jest.mock('./BlessingSelection', () => ({
    BlessingSelection: () => null
}));

jest.mock('@/db/db', () => ({
    getPlayerProfile: jest.fn(async () => ({
        dailyStreak: 1,
        dailyXpGoal: 50,
        dailyXpEarned: 10,
        lastActiveDate: new Date().toISOString().slice(0, 10),
        globalLevel: 2
    })),
    // Story Codex reads local evidence lazily; tests seed synthetic rows only.
    db: {
        learningEvents: { toArray: jest.fn(async () => [] as unknown[]) },
        objectiveMastery: { toArray: jest.fn(async () => [] as unknown[]) }
    },
    // The anonymous seat pill (V4 / R04) renders for real; its own suite drives these three.
    SEAT_CHANGED_EVENT: 'wordquest:seat-changed',
    switchActiveSeat: jest.fn(),
    resetActiveSeatData: jest.fn()
}));

jest.mock('@/lib/data/dailyPracticePlan', () => ({
    getDailyPracticePlan: jest.fn(async () => ({
        estimatedMinutes: 8,
        steps: []
    }))
}));

jest.mock('@/lib/data/dailyFlame', () => ({
    buildDailyFlameStatus: jest.fn(() => null)
}));

jest.mock('@/lib/data/practicePlanRunner', () => ({
    createPracticePlanRun: jest.fn(),
    currentPracticePlanStep: jest.fn(),
    loadPracticePlanStepLaunch: jest.fn()
}));

// Renders nothing, as before, but records each render so a test can prove the card is (not) on the desk.
jest.mock('./DailyFlameCard', () => ({
    DailyFlameCard: jest.fn(() => null)
}));

const dailyFlameCardMock = (jest.requireMock('./DailyFlameCard') as { DailyFlameCard: jest.Mock }).DailyFlameCard;

jest.mock('./DailyChallenge', () => ({
    DailyChallenge: () => null
}));

// The hub itself has its own suite; here it is a prop recorder so the desk's wiring can be asserted.
jest.mock('./SRSDashboard', () => ({
    SRSDashboard: jest.fn(() => null)
}));

const srsDashboardMock = (jest.requireMock('./SRSDashboard') as { SRSDashboard: jest.Mock }).SRSDashboard;

jest.mock('./BlessingSelection', () => ({
    BlessingSelection: () => null
}));

describe('InputSection material intake', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.clearAllMocks();
        setLearnerFocusMode.mockImplementation((enabled: boolean) => {
            mockLearnerFocusMode = enabled;
            rerenderForFocusMode?.();
        });
        mockApiKey = 'test-key';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
        rerenderForFocusMode = null;
        mockRecognizeImageText.mockResolvedValue('Mock OCR text from the textbook image.');
        global.URL.createObjectURL = jest.fn(() => 'blob:preview');
        global.URL.revokeObjectURL = jest.fn();
    });

    afterEach(() => {
        jest.useRealTimers();
        rerenderForFocusMode = null;
    });

    test('shows one material composer for text, paste, drag, and attachments', async () => {
        render(<InputSection />);

        expect(await screen.findByText('Today\'s Learning Path')).toBeInTheDocument();
        expect(screen.getByLabelText('Learning material composer')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Paste text, screenshots, or notes here...')).toBeInTheDocument();
        expect(screen.getByText('Paste, drag, or upload screenshots and notes. Image OCR runs locally; extracted text stays editable.')).toBeInTheDocument();
        expect(screen.queryByText('Or snap a photo of your textbook')).not.toBeInTheDocument();
    });

    test('discloses the AI material boundary beside the generation action', async () => {
        render(<InputSection />);

        const initialize = await screen.findByRole('button', { name: 'Initialize Mission' });
        const privacyNote = screen.getByText(/sends a locally compacted copy of the editable study text to your selected AI provider/i);

        expect(initialize).toHaveAttribute('aria-describedby', privacyNote.id);
        expect(privacyNote).toHaveTextContent(/do not include identifiable learner or classroom data/i);
    });

    test('lets a learner start a local evidence expedition without an API key', async () => {
        mockApiKey = '';
        render(<InputSection />);

        expect(await screen.findByText('Local practice is ready')).toBeInTheDocument();
        expect(screen.getByText(/nothing is sent to an AI provider/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Start local quest' }));

        await waitFor(() => expect(startLearningRun).toHaveBeenCalledWith(expect.objectContaining({
            estimatedMinutes: 8,
            steps: []
        })));
        expect(startGame).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
    });

    test('keeps AI connection optional and explicitly opens settings on request', async () => {
        mockApiKey = '';
        render(<InputSection />);

        fireEvent.click(await screen.findByRole('button', { name: 'Connect AI' }));

        expect(setSettingsOpen).toHaveBeenCalledWith(true);
        expect(startGame).not.toHaveBeenCalled();
    });

    test('does not send the game level to the mission pipeline as a learner level', async () => {
        // The player's game level is progression, not English proficiency: raising
        // globalLevel must not raise any learner-level input to the AI pipeline.
        const { getPlayerProfile } = jest.requireMock('@/db/db') as { getPlayerProfile: jest.Mock };
        generateQuestionPackMock.mockResolvedValue({
            monsters: Array.from({ length: 5 }, (_, index) => ({
                id: index + 1,
                type: 'vocab',
                skillTag: 'vocab_context_meaning',
                question: `Synthetic question ${index + 1}`,
                options: ['alpha', 'beta', 'gamma', 'delta'],
                correct_index: 0,
                hint: 'Look at the sentence.',
                explanation: 'The sentence states the answer.'
            })),
            plan: { levelTitle: 'Synthetic Mission' },
            degradedPath: 'none'
        });

        for (const globalLevel of [1, 42]) {
            getPlayerProfile.mockResolvedValue({
                dailyStreak: 1,
                dailyXpGoal: 50,
                dailyXpEarned: 10,
                lastActiveDate: new Date().toISOString().slice(0, 10),
                globalLevel
            });
            generateQuestionPackMock.mockClear();

            const renderResult = render(<InputSection />);
            const composer = await screen.findByPlaceholderText('Paste text, screenshots, or notes here...');
            fireEvent.change(composer, { target: { value: 'The fox runs under the pine tree because it is shy.' } });
            fireEvent.click(screen.getByRole('button', { name: 'Initialize Mission' }));

            await waitFor(() => {
                expect(generateQuestionPackMock).toHaveBeenCalledTimes(1);
            });

            const options = generateQuestionPackMock.mock.calls[0][1] as Record<string, unknown>;
            expect(options.learnerLevel).toBeUndefined();
            expect(options.criticEnabled).toBe(true);
            expect(options.material).toContain('The fox runs under the pine tree');
            renderResult.unmount();
        }
    });

    test('accepts pasted image files and appends OCR text to the editable material', async () => {
        render(<InputSection />);
        const composer = await screen.findByLabelText('Learning material composer');
        const image = new File(['image-bytes'], 'unit-photo.png', { type: 'image/png' });

        fireEvent.paste(composer, {
            clipboardData: {
                files: [image],
                getData: () => ''
            }
        });

        expect(await screen.findByText('unit-photo.png')).toBeInTheDocument();
        expect(mockRecognizeImageText).toHaveBeenCalledWith(image);
        await waitFor(() => {
            expect(screen.getByDisplayValue(/Mock OCR text from the textbook image\./)).toBeInTheDocument();
        });
    });

    test('marks image attachments as failed when OCR cannot extract text', async () => {
        mockRecognizeImageText.mockRejectedValue(new Error('OCR failed'));
        render(<InputSection />);
        const composer = await screen.findByLabelText('Learning material composer');
        const image = new File(['image-bytes'], 'blurry-photo.png', { type: 'image/png' });

        await act(async () => {
            fireEvent.drop(composer, {
                dataTransfer: {
                    files: [image]
                }
            });
        });

        const row = await screen.findByText('blurry-photo.png');
        const attachment = row.closest('li');
        expect(attachment).not.toBeNull();
        await waitFor(() => {
            expect(within(attachment as HTMLElement).getByText('Could not extract text')).toBeInTheDocument();
        });
        expect(screen.getByPlaceholderText('Paste text, screenshots, or notes here...')).toHaveValue('');
    });

    test('accepts dropped text files and appends their contents to the editable material', async () => {
        render(<InputSection />);
        const composer = await screen.findByLabelText('Learning material composer');
        const textFile = new File(['The moon is bright.'], 'lesson.txt', { type: 'text/plain' });

        fireEvent.drop(composer, {
            dataTransfer: {
                files: [textFile]
            }
        });

        expect(await screen.findByText('lesson.txt')).toBeInTheDocument();
        await waitFor(() => {
            expect(screen.getByDisplayValue(/The moon is bright\./)).toBeInTheDocument();
        });
    });

    test('marks unsupported attachments without changing the material text', async () => {
        render(<InputSection />);
        const composer = await screen.findByLabelText('Learning material composer');
        const archive = new File(['zip'], 'worksheets.zip', { type: 'application/zip' });

        fireEvent.drop(composer, {
            dataTransfer: {
                files: [archive]
            }
        });

        const row = await screen.findByText('worksheets.zip');
        const attachment = row.closest('li');
        expect(attachment).not.toBeNull();
        expect(within(attachment as HTMLElement).getByText('Unsupported file type')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Paste text, screenshots, or notes here...')).toHaveValue('');
    });

    test('removes an attachment and its extracted text from the material', async () => {
        render(<InputSection />);
        const composer = await screen.findByLabelText('Learning material composer');
        const textFile = new File(['Clouds bring rain.'], 'weather.txt', { type: 'text/plain' });

        fireEvent.drop(composer, {
            dataTransfer: {
                files: [textFile]
            }
        });

        await waitFor(() => {
            expect(screen.getByDisplayValue(/Clouds bring rain\./)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByLabelText('Remove weather.txt'));

        expect(screen.queryByText('weather.txt')).not.toBeInTheDocument();
        expect(screen.getByPlaceholderText('Paste text, screenshots, or notes here...')).toHaveValue('');
    });

    test('rejects PDF and Word documents instead of inserting demo placeholder text', async () => {
        render(<InputSection />);
        const composer = await screen.findByPlaceholderText('Paste text, screenshots, or notes here...');
        const pdf = new File(['%PDF-1.4 fake'], 'lesson.pdf', { type: 'application/pdf' });

        await act(async () => {
            fireEvent.drop(composer, { dataTransfer: { files: [pdf] } });
        });

        const row = await screen.findByText('lesson.pdf');
        const attachment = row.closest('li');
        expect(attachment).not.toBeNull();
        await waitFor(() => {
            expect(within(attachment as HTMLElement).getByText(/PDF and Word files are not supported yet/i)).toBeInTheDocument();
        });
        expect(screen.getByPlaceholderText('Paste text, screenshots, or notes here...')).toHaveValue('');
    });
});

const LOCAL_QUEST_MATERIAL =
    'Yesterday was Sunday. Mia went to the park with her friends. ' +
    'They played football under a big tree. The weather was sunny and warm. ' +
    'She shared her sandwiches because everyone was hungry. ' +
    'Later they walked beside the river and watched the birds.';

describe('InputSection local material quest', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockApiKey = 'test-key';
        mockLearnerFocusMode = false;
    });

    const openBrief = async () => {
        render(<InputSection />);
        const composer = await screen.findByPlaceholderText('Paste text, screenshots, or notes here...');
        fireEvent.change(composer, { target: { value: LOCAL_QUEST_MATERIAL } });

        const cta = await screen.findByRole('button', { name: 'Start local quest from this material' });
        expect(screen.getByText(/Runs entirely on this device/i)).toBeInTheDocument();
        fireEvent.click(cta);

        return screen.findByRole('group', { name: 'Learning brief' });
    };

    test('offers a key-free local quest from pasted material and starts a grounded battle', async () => {
        mockApiKey = '';
        const brief = await openBrief();

        // The AI connection stays available as a separate, optional action.
        expect(screen.getByRole('button', { name: 'Connect AI' })).toBeInTheDocument();

        fireEvent.click(within(brief).getByRole('button', { name: 'Start quest' }));

        await waitFor(() => {
            expect(startGame).toHaveBeenCalledTimes(1);
        });
        const [monsters, context] = startGame.mock.calls[0];
        expect(context).toContain('Local Material Quest');
        expect(monsters.length).toBeGreaterThanOrEqual(6);
        expect(monsters.length).toBeLessThanOrEqual(8);
        for (const monster of monsters) {
            expect(LOCAL_QUEST_MATERIAL).toContain(monster.sourceContextSpan);
            expect(monster.learningObjectiveId).toBeTruthy();
        }
    });

    test('a removed suggested practice item never appears in the started quest', async () => {
        const brief = await openBrief();

        // Remove one removable item; its word must not be tested.
        const removeButtons = within(brief).getAllByRole('button', { name: 'Remove item' });
        expect(removeButtons.length).toBeGreaterThanOrEqual(3);
        const removedRow = removeButtons[0].closest('li') as HTMLElement;
        const removedWord = within(removedRow).getAllByText(/^[A-Za-z]+$/)[0].textContent as string;

        fireEvent.click(removeButtons[0]);
        fireEvent.click(within(brief).getByRole('button', { name: 'Start quest' }));

        await waitFor(() => {
            expect(startGame).toHaveBeenCalledTimes(1);
        });
        const monsters = startGame.mock.calls[0][0];
        for (const monster of monsters) {
            expect(monster.correctAnswer.toLowerCase()).not.toBe(removedWord.toLowerCase());
        }
    });

    test('insufficient material explains how to improve instead of offering the quest', async () => {
        render(<InputSection />);
        const composer = await screen.findByPlaceholderText('Paste text, screenshots, or notes here...');
        fireEvent.change(composer, { target: { value: 'The cat sat.' } });

        expect(await screen.findByText(/Paste a few more full English sentences/i)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Start local quest from this material' })).not.toBeInTheDocument();
    });
});

describe('InputSection unit pack import and Story Codex shortcuts', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        setActiveUnitPack(null);
        mockApiKey = '';
        mockLearnerFocusMode = false;
    });

    afterEach(() => {
        setActiveUnitPack(null);
    });

    const importFile = async (content: string, name = 'lesson.wqpack.json') => {
        render(<InputSection />);
        const input = await screen.findByTestId('pack-file-input');
        const file = new File([content], name, { type: 'application/json' });
        await act(async () => {
            fireEvent.change(input, { target: { files: [file] } });
        });
    };

    test('offers the three zero-key shortcuts alongside the local expedition', async () => {
        render(<InputSection />);

        expect(await screen.findByRole('button', { name: 'Start local quest' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Play the Golden Storybook Pack' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open Story Codex' })).toBeInTheDocument();
        expect(screen.getByText(/Unit packs are static files with no names, accounts, or keys/i)).toBeInTheDocument();
    });

    test('imports a valid pack, registers it, and starts a local session with zero AI requests', async () => {
        await importFile(GOLDEN_UNIT_PACK_JSON);

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        const [monsters, context, source] = startGame.mock.calls[0];
        expect(context).toContain(`Unit Pack: ${GOLDEN_UNIT_PACK.title}`);
        expect(source).toBe('battle');
        expect(monsters.length).toBeLessThanOrEqual(10);
        expect(monsters.length).toBeGreaterThan(0);
        monsters.forEach((monster: { assessmentRole?: string; interactionPayload?: unknown; sourceContextSpan?: string }) => {
            expect(monster.assessmentRole).toBe('practice');
            expect(monster.sourceContextSpan).toBeTruthy();
        });
        // Interactive mechanics come first for variety, every content family appears once.
        expect(monsters[0].interactionPayload).toBeTruthy();
        expect(new Set(monsters.map((monster: { itemFamilyId?: string }) => monster.itemFamilyId)).size).toBe(monsters.length);
        expect(new Set(monsters.slice(0, 4).map((monster: { interactionPayload?: { kind: string } }) => monster.interactionPayload?.kind)).size).toBe(4);
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
        expect(getActiveUnitPack()?.packId).toBe(GOLDEN_UNIT_PACK.packId);
        expect(screen.getByTestId('pack-notice')).toHaveTextContent(`Loaded "${GOLDEN_UNIT_PACK.title}" with 10 practice items. No AI request was made.`);
        expect(screen.getByTestId('pack-notice')).toHaveAttribute('role', 'status');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    test('plays the Golden Storybook Pack directly with zero AI requests', async () => {
        render(<InputSection />);
        fireEvent.click(await screen.findByRole('button', { name: 'Play the Golden Storybook Pack' }));

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        const goldenMonsters = startGame.mock.calls[0][0] as Array<{ itemFamilyId?: string }>;
        expect(goldenMonsters.length).toBe(10);
        expect(new Set(goldenMonsters.map((monster) => monster.itemFamilyId)).size).toBe(10);
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(getActiveUnitPack()?.packId).toBe(GOLDEN_UNIT_PACK.packId);
    });

    test('rejects an unreadable or malformed pack with a friendly message and never starts a session', async () => {
        await importFile('{ this is not json');

        expect(await screen.findByRole('alert')).toHaveTextContent('That file is not a valid unit pack (invalid-json). Nothing was loaded.');
        expect(startGame).not.toHaveBeenCalled();
        expect(getActiveUnitPack()).toBeNull();
    });

    test('refuses a pack that carries PII or secret keys', async () => {
        const leaky = JSON.parse(GOLDEN_UNIT_PACK_JSON) as Record<string, unknown>;
        leaky.schoolId = 'SENTINEL_SCHOOL';
        await importFile(JSON.stringify(leaky));

        expect(await screen.findByRole('alert')).toHaveTextContent('That file is not a valid unit pack (forbidden-key:schoolId@$). Nothing was loaded.');
        expect(startGame).not.toHaveBeenCalled();
    });

    test('refuses a pack with too few practice items instead of launching an empty session', async () => {
        const tiny = buildReviewedUnitPack({
            packId: 'tiny-pack',
            title: 'Tiny',
            items: [1, 2, 3].map((index) => ({
                id: `probe-only-${index}`,
                type: 'grammar',
                question: `Two days ago, Ava ___ (visit) the garden ${index}. Choose the correct past-tense verb.`,
                options: ['visited', 'visits', 'visit', 'visiting'],
                correctIndex: 0,
                correctAnswer: 'visited',
                explanation: 'Two days ago signals the past, so visited is correct.',
                hint: 'Find the past-time word first.',
                skillTag: 'past_tense:regular_ed',
                difficulty: 'medium',
                questionMode: 'choice',
                learningObjectiveId: 'past_tense_basic',
                assessmentRole: 'delayed-probe',
                reviewerStatus: 'system-reviewed',
                probeStage: 'day-1',
                sourceContextSpan: `Two days ago, Ava visited garden ${index}.`,
                contextId: `tiny-context-${index}`
            }))
        });
        await importFile(serializeUnitPack(tiny));

        expect(await screen.findByRole('alert')).toHaveTextContent('not a valid unit pack (practice)');
        expect(startGame).not.toHaveBeenCalled();
    });

    test('opens the Story Codex from local evidence and closes it with Escape', async () => {
        const localDb = db as unknown as { learningEvents: { toArray: jest.Mock }; objectiveMastery: { toArray: jest.Mock } };
        render(<InputSection />);
        const openCodex = await screen.findByRole('button', { name: 'Open Story Codex' });
        // The desk reads learning events on mount (Memory Echo readiness, Q03); queue the codex evidence
        // only after that first read so it is the Codex, not the desk, that sees the Gold-Seal answer.
        await waitFor(() => expect(localDb.learningEvents.toArray).toHaveBeenCalled());
        localDb.learningEvents.toArray.mockResolvedValueOnce([{
            eventType: 'answer',
            result: 'correct',
            evidenceStrength: 'delayed-independent',
            assessmentRole: 'delayed-probe',
            learningObjectiveId: 'past_tense_basic',
            source: 'srs',
            timestamp: Date.now()
        }]);

        fireEvent.click(openCodex);

        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveAccessibleName('Story Codex');
        expect(screen.getByTestId('codex-seal-past_tense_basic')).toHaveTextContent('Gold · Story Keeper');
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();

        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
});

describe('InputSection Kid Focus Mode (calm learner desk)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        setLearnerFocusMode.mockImplementation((enabled: boolean) => {
            mockLearnerFocusMode = enabled;
            rerenderForFocusMode?.();
        });
        mockApiKey = 'test-key';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
        rerenderForFocusMode = null;
    });

    afterEach(() => {
        rerenderForFocusMode = null;
    });

    test('is OFF by default: the toggle is offered and every studio control stays exactly where cold-start flows expect it', async () => {
        render(<InputSection />);

        const toggle = await screen.findByTestId('learner-focus-toggle');
        expect(toggle).toHaveAttribute('aria-pressed', 'false');
        expect(toggle).toHaveTextContent('Kid Focus Mode');
        expect(screen.getByTestId('learner-focus-bar')).toHaveAttribute('data-focus-mode', 'false');
        expect(setLearnerFocusMode).not.toHaveBeenCalled();

        // Full studio desk, untouched.
        expect(screen.getByLabelText('Learning material composer')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Paste text, screenshots, or notes here...')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Initialize Mission' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open review dashboard' })).toBeInTheDocument();
        expect(screen.queryByTestId('learner-focus-desk')).not.toBeInTheDocument();
    });

    test('one tap folds the material composer, OCR/attachments, and AI controls away and leaves only the calm desk; a second tap restores them', async () => {
        const view = render(<InputSection />);
        rerenderForFocusMode = () => view.rerender(<InputSection />);
        const composer = await screen.findByPlaceholderText('Paste text, screenshots, or notes here...');
        fireEvent.change(composer, { target: { value: 'Yesterday, Mia visited the clockwork library.' } });

        const toggle = screen.getByTestId('learner-focus-toggle');
        expect(toggle).toBeVisible();
        // jsdom has no layout engine: the 44px target is a class contract here and a measured
        // bounding box in the Playwright gate (`expectTouchTargetsAtLeast44`).
        expect(toggle).toHaveClass('min-h-[44px]');

        fireEvent.click(toggle);
        expect(setLearnerFocusMode).toHaveBeenCalledTimes(1);
        expect(setLearnerFocusMode).toHaveBeenCalledWith(true);

        // Studio clutter is gone from the document (not merely faded).
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
        expect(screen.queryByPlaceholderText('Paste text, screenshots, or notes here...')).not.toBeInTheDocument();
        expect(screen.queryByText('Paste or upload material')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Initialize Mission' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Open review dashboard' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Open daily challenge' })).not.toBeInTheDocument();
        expect(screen.queryByText('Mission Briefing')).not.toBeInTheDocument();
        expect(screen.queryByTestId('studio-tools')).not.toBeInTheDocument();

        // The calm storybook desk stays: Lumi, the expedition, the packs, and the codex.
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(screen.getByTestId('learner-focus-desk')).toHaveTextContent('Welcome to your reading desk.');
        expect(screen.getAllByTestId('tome-companion').length).toBeGreaterThan(0);
        expect(screen.getByTestId('learner-focus-caption')).toHaveTextContent(/hidden, not deleted/i);
        expect(screen.getByText("Today's Learning Path")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Start Evidence Expedition' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Play the Golden Storybook Pack' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open Story Codex' })).toBeInTheDocument();
        expect(screen.getByTestId('pack-file-input')).toBeInTheDocument();
        expect(screen.getByTestId('pack-shortcuts')).toBeInTheDocument();

        // The toggle now offers the way back and reports its pressed state.
        expect(toggle).toHaveAttribute('aria-pressed', 'true');
        expect(toggle).toHaveTextContent('Show All Studio Tools');
        expect(toggle).not.toHaveTextContent('Kid Focus Mode');
        expect(screen.getByTestId('learner-focus-bar')).toHaveAttribute('data-focus-mode', 'true');

        // Toggling back restores every studio control, including the typed material.
        fireEvent.click(toggle);
        expect(setLearnerFocusMode).toHaveBeenLastCalledWith(false);
        expect(await screen.findByLabelText('Learning material composer')).toBeInTheDocument();
        expect(screen.getByDisplayValue('Yesterday, Mia visited the clockwork library.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Initialize Mission' })).toBeInTheDocument();
        expect(screen.queryByTestId('learner-focus-desk')).not.toBeInTheDocument();
        expect(screen.getByTestId('learner-focus-toggle')).toHaveAttribute('aria-pressed', 'false');
    });

    test('a zero-key learner in Focus Mode still reaches the expedition without the local-quest or Connect AI card', async () => {
        mockApiKey = '';
        mockLearnerFocusMode = true;
        render(<InputSection />);

        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        const expedition = screen.getByRole('button', { name: 'Start Evidence Expedition' });
        expect(expedition).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Start local quest' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Connect AI' })).not.toBeInTheDocument();
        expect(screen.queryByText('Local practice is ready')).not.toBeInTheDocument();

        await waitFor(() => expect(expedition).not.toBeDisabled());
        fireEvent.click(expedition);

        await waitFor(() => expect(startLearningRun).toHaveBeenCalled());
        expect(startGame).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
    });

    test('uses the bilingual labels the spec names', async () => {
        mockLanguage = 'zh';
        const view = render(<InputSection />);
        rerenderForFocusMode = () => view.rerender(<InputSection />);

        const toggle = await screen.findByTestId('learner-focus-toggle');
        expect(toggle).toHaveTextContent('儿童专注模式');

        fireEvent.click(toggle);

        expect(screen.getByTestId('learner-focus-toggle')).toHaveTextContent('展开全部工具');
        expect(screen.getByTestId('learner-focus-toggle')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('learner-focus-desk')).toHaveTextContent('欢迎回到阅读桌。');
    });

    test('the toggle itself never touches the game, the AI pipeline, or settings', async () => {
        const view = render(<InputSection />);
        rerenderForFocusMode = () => view.rerender(<InputSection />);
        fireEvent.click(await screen.findByTestId('learner-focus-toggle'));
        fireEvent.click(screen.getByTestId('learner-focus-toggle'));

        expect(startGame).not.toHaveBeenCalled();
        expect(startLearningRun).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
    });

    test('shows the calm classroom resilience pill in both modes as a quiet footer line that touches nothing', async () => {
        const view = render(<InputSection />);
        rerenderForFocusMode = () => view.rerender(<InputSection />);

        // jsdom is online with no service worker, so the honest state is the plain local-first pill.
        const badge = await screen.findByTestId('offline-status-badge');
        expect(badge).toHaveAttribute('data-status', 'local-only');
        expect(badge).toHaveTextContent('Local-First · Zero cloud accounts');
        expect(badge).toHaveTextContent('纯本地优先 · 无需云端账号');
        expect(badge.closest('[data-testid="offline-status-row"]')).not.toBeNull();
        // While online the pill never adds a live region that could compete with the desk's notices.
        expect(badge.querySelector('[role="status"]')).toBeNull();
        expect(badge).not.toHaveAttribute('role');
        // It sits after every studio control, never between them.
        const composer = screen.getByLabelText('Learning material composer');
        expect(composer.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Initialize Mission' })).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('learner-focus-toggle'));

        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(screen.getByTestId('offline-status-badge')).toHaveAttribute('data-status', 'local-only');
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
        expect(setLearnerFocusMode).toHaveBeenCalledTimes(1);
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('shows the anonymous seat pill in both modes as a quiet footer line beside the resilience pill (V4 / R04)', async () => {
        const view = render(<InputSection />);
        rerenderForFocusMode = () => view.rerender(<InputSection />);

        const pill = await screen.findByTestId('seat-switcher-trigger');
        expect(pill).toHaveAttribute('data-seat', 'seat-default');
        expect(pill).toHaveTextContent('📖 Default Desk');
        expect(pill).toHaveAttribute('aria-haspopup', 'dialog');
        expect(pill).toHaveAttribute('aria-expanded', 'false');
        expect(pill.closest('[data-testid="offline-status-row"]')).not.toBeNull();
        expect(screen.getByTestId('offline-status-badge')).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).toBeNull();
        // Like the resilience pill it sits after every studio control, never between them.
        const composer = screen.getByLabelText('Learning material composer');
        expect(composer.compareDocumentPosition(pill) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        fireEvent.click(screen.getByTestId('learner-focus-toggle'));

        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(screen.getByTestId('seat-switcher-trigger')).toHaveTextContent('📖 Default Desk');
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('opening and closing the seat picker from the desk touches no game, AI pipeline, or settings', async () => {
        const { switchActiveSeat, resetActiveSeatData } = jest.requireMock('@/db/db') as {
            switchActiveSeat: jest.Mock;
            resetActiveSeatData: jest.Mock;
        };
        render(<InputSection />);

        fireEvent.click(await screen.findByTestId('seat-switcher-trigger'));

        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(within(dialog).getByText('Who is at this desk?')).toBeInTheDocument();
        expect(within(dialog).getByText(/No real student names are ever stored/)).toBeInTheDocument();
        expect(within(dialog).getAllByTestId(/^select-seat-/)).toHaveLength(6);

        fireEvent.click(within(dialog).getByTestId('seat-switcher-close'));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByTestId('seat-switcher-trigger')).toHaveAttribute('aria-expanded', 'false');
        expect(switchActiveSeat).not.toHaveBeenCalled();
        expect(resetActiveSeatData).not.toHaveBeenCalled();
        expect(startGame).not.toHaveBeenCalled();
        expect(startLearningRun).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
    });
});

describe('InputSection Storybook Shelf (P11 / Q02 / R05: Chapters 2–6 on two tracks launch with zero AI requests)', () => {
    const shelfCards = [MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK, LANTERN_MARKET_PACK, CLOUDBRIDGE_WEATHER_PACK, FORGOTTEN_LETTERS_PACK] as const;
    const foundationCards = [MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK, LANTERN_MARKET_PACK] as const;
    const bridgeCards = [CLOUDBRIDGE_WEATHER_PACK, FORGOTTEN_LETTERS_PACK] as const;
    const shelfCard = (pack: ReviewedUnitPack) => screen.getByTestId(`play-starter-pack-${pack.packId}`);
    const visibleCards = () => within(screen.getByTestId('shelf-chapters')).getAllByTestId(/^play-starter-pack-/);
    const expectedSessionIds = (pack: ReviewedUnitPack) =>
        selectSessionItems(pack.items.filter((item) => item.assessmentRole === 'practice'), 10).map((item) => item.id);

    // jsdom ships no `fetch`: install a spy so any network call fails the test loudly.
    const fetchSpy = jest.fn();
    const originalFetch = (globalThis as { fetch?: unknown }).fetch;

    beforeEach(() => {
        jest.clearAllMocks();
        setActiveUnitPack(null);
        mockApiKey = '';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
        (globalThis as { fetch?: unknown }).fetch = fetchSpy;
    });

    afterEach(() => {
        setActiveUnitPack(null);
        (globalThis as { fetch?: unknown }).fetch = originalFetch;
    });

    test('lists all five later chapters by default, inside the pack section, as 44px cards with bilingual titles, focus, track pills, and item counts', async () => {
        render(<InputSection />);
        const shelf = await screen.findByTestId('storybook-shelf');
        expect(shelf.closest('[data-testid="pack-shortcuts"]')).not.toBeNull();
        expect(within(shelf).getByRole('heading', { level: 3, name: 'Storybook Shelf' })).toBeInTheDocument();
        expect(shelf).toHaveTextContent(/Six built-in story chapters/);
        expect(shelf).toHaveTextContent(/no AI key/i);

        const cards = within(shelf).getAllByTestId(/^play-starter-pack-/);
        expect(cards).toHaveLength(5);
        // Chapter 1 keeps its own "Play the Golden Storybook Pack" button right above the shelf.
        expect(shelf.querySelector(`[data-testid="play-starter-pack-${GOLDEN_UNIT_PACK_ID}"]`)).toBeNull();
        shelfCards.forEach((pack) => {
            const card = shelf.querySelector(`[data-testid="play-starter-pack-${pack.packId}"]`) as HTMLButtonElement;
            expect(card).toBe(cards[shelfCards.indexOf(pack)]);
            expect(card.tagName).toBe('BUTTON');
            expect(card.type).toBe('button');
            expect(card).toHaveAttribute('type', 'button');
            // jsdom has no layout engine: the 44px target is a class contract here and a measured box in Playwright.
            expect(card).toHaveClass('min-h-[44px]');
            const meta = STARTER_UNIT_PACKS.find((entry) => entry.pack === pack)!;
            expect(card).toHaveTextContent(meta.badge);
            expect(card).toHaveTextContent(meta.shortTitle);
            expect(card).toHaveTextContent(meta.shortTitleZh);
            expect(card).toHaveTextContent(meta.focusSummary);
            expect(card).toHaveTextContent(`${pack.items.length} items`);
            expect(card).toHaveTextContent('Play this chapter');
            // Every card carries its track as a pill beside the badge and the count, so the track is legible with the filter off.
            const trackPill = within(card).getByTestId(`shelf-track-${pack.packId}`);
            expect(trackPill).toHaveTextContent(meta.track === 'bridge' ? 'Bridge' : 'Foundations');
            expect(card).toHaveAttribute('data-track', meta.track);
            // The visible text is the accessible name, so a voice-control user can say what they see.
            expect(card.getAttribute('aria-label')).toBeNull();
            expect(card.querySelector(`[lang="zh-CN"]`)).toHaveTextContent(meta.shortTitleZh);
        });
        // The shelf is additive: the three original shortcuts are untouched.
        expect(screen.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Play the Golden Storybook Pack' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open Story Codex' })).toBeInTheDocument();
        expect(screen.getByTestId('pack-file-input')).toBeInTheDocument();
        expect(startGame).not.toHaveBeenCalled();
    });

    test.each(shelfCards)('launching $title starts a ten-item practice session of that pack, registers it, and makes no AI or network request', async (pack) => {
        render(<InputSection />);
        fireEvent.click(await screen.findByTestId(`play-starter-pack-${pack.packId}`));

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        const [monsters, context, source] = startGame.mock.calls[0];
        expect(context).toBe(`Unit Pack: ${pack.title}`);
        expect(source).toBe('battle');
        // Exactly the pack's reviewed default session: ten practice items, one per family, no measurement item.
        expect(monsters.map((monster: { packItemId: string }) => monster.packItemId)).toEqual(expectedSessionIds(pack));
        expect(monsters).toHaveLength(10);
        monsters.forEach((monster: { assessmentRole: string; contentPackId: string; supportLevel?: number; interactionPayload?: { kind: string } }) => {
            expect(monster.assessmentRole).toBe('practice');
            expect(monster.contentPackId).toBe(pack.packId);
            expect(monster.supportLevel).toBe(1);
            expect(monster.interactionPayload?.kind).toBeTruthy();
        });
        expect(new Set(monsters.map((monster: { itemFamilyId: string }) => monster.itemFamilyId)).size).toBe(10);
        expect(new Set(monsters.map((monster: { learningObjectiveId: string }) => monster.learningObjectiveId)).size).toBe(7);

        // Zero AI: no provider request, no network, no settings prompt, no learning-run launch.
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
        expect(startLearningRun).not.toHaveBeenCalled();

        // Registered as the active pack so expedition nodes and repair siblings draw from this chapter.
        expect(getActiveUnitPack()?.packId).toBe(pack.packId);
        expect(screen.getByTestId('pack-notice')).toHaveTextContent(`Loaded "${pack.title}" with 10 practice items. No AI request was made.`);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    test('switching chapters launches the other pack instead of stacking sessions', async () => {
        render(<InputSection />);
        fireEvent.click(await screen.findByTestId(`play-starter-pack-${MOONLIT_OBSERVATORY_PACK_ID}`));
        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        expect(getActiveUnitPack()?.packId).toBe(MOONLIT_OBSERVATORY_PACK_ID);

        fireEvent.click(screen.getByTestId(`play-starter-pack-${WHISPERING_HARBOR_PACK_ID}`));
        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(2));
        const [harborMonsters] = startGame.mock.calls[1];
        expect(harborMonsters[0].contentPackId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(harborMonsters.map((monster: { packItemId: string }) => monster.packItemId)).toEqual(expectedSessionIds(WHISPERING_HARBOR_PACK));
        expect(getActiveUnitPack()?.packId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('stays on the calm desk in Kid Focus Mode, where a chapter still launches with zero AI requests', async () => {
        mockLearnerFocusMode = true;
        render(<InputSection />);
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();

        const shelf = await screen.findByTestId('storybook-shelf');
        expect(shelf).toBeVisible();
        expect(within(shelf).getAllByTestId(/^play-starter-pack-/)).toHaveLength(5);
        expect(screen.getByText(/hidden, not deleted/i)).toBeInTheDocument();

        fireEvent.click(screen.getByTestId(`play-starter-pack-${WHISPERING_HARBOR_PACK_ID}`));
        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        expect(startGame.mock.calls[0][0][0].contentPackId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(setLearnerFocusMode).not.toHaveBeenCalled();
        // The calm desk is still the desk the learner returns to.
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
    });

    test('uses the bilingual labels the spec names in Chinese', async () => {
        mockLanguage = 'zh';
        render(<InputSection />);
        const shelf = await screen.findByTestId('storybook-shelf');
        expect(within(shelf).getByRole('heading', { level: 3, name: '故事书架' })).toBeInTheDocument();
        const card = shelf.querySelector(`[data-testid="play-starter-pack-${MOONLIT_OBSERVATORY_PACK_ID}"]`) as HTMLElement;
        expect(card).toHaveTextContent('第 2 章');
        expect(card).toHaveTextContent('月光植物天文台');
        expect(card).toHaveTextContent('日常习惯、介词与阅读线索');
        expect(card).toHaveTextContent('18 题');
        expect(card).toHaveTextContent('玩这一章');
        expect(card).toHaveTextContent('基础进阶');
        expect(card.querySelector('[lang="en"]')).toHaveTextContent('Moonlit Botanical Observatory');
        expect(startGame).not.toHaveBeenCalled();
    });

    describe('track filter pills (R05: All / Foundations / Bridge)', () => {
        test('opens on All with every later chapter visible, in a labelled group of three 44px aria-pressed toggles', async () => {
            render(<InputSection />);
            const shelf = await screen.findByTestId('storybook-shelf');
            const group = within(shelf).getByRole('group', { name: 'Filter chapters by track' });
            expect(group).toHaveAttribute('data-testid', 'shelf-track-filter');
            const toggles = within(group).getAllByRole('button');
            expect(toggles.map((toggle) => toggle.getAttribute('data-testid'))).toEqual(['shelf-filter-all', 'shelf-filter-foundations', 'shelf-filter-bridge']);
            toggles.forEach((toggle) => {
                expect(toggle.tagName).toBe('BUTTON');
                expect(toggle).toHaveAttribute('type', 'button');
                expect(toggle).toHaveClass('min-h-[44px]', 'focus-visible:ring-2', 'focus-visible:ring-primary');
                expect(toggle.getAttribute('aria-label')).toBeNull();
            });
            expect(screen.getByTestId('shelf-filter-all')).toHaveTextContent('All (5)');
            expect(screen.getByTestId('shelf-filter-foundations')).toHaveTextContent('Foundations (Ch 2–4)');
            expect(screen.getByTestId('shelf-filter-bridge')).toHaveTextContent('Bridge (Ch 5–6)');
            // All is pressed by default, and the two tracks are not.
            expect(screen.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('shelf-filter-foundations')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'false');
            expect(shelf).toHaveAttribute('data-track-filter', 'all');
            expect(visibleCards().map((card) => card.getAttribute('data-testid'))).toEqual(shelfCards.map((pack) => `play-starter-pack-${pack.packId}`));
            expect(startGame).not.toHaveBeenCalled();
        });

        test('Foundations shows Chapters 2–4 only, Bridge shows Chapters 5–6 only, and All brings every chapter back', async () => {
            render(<InputSection />);
            await screen.findByTestId('storybook-shelf');

            fireEvent.click(screen.getByTestId('shelf-filter-foundations'));
            expect(screen.getByTestId('shelf-filter-foundations')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('storybook-shelf')).toHaveAttribute('data-track-filter', 'foundations');
            expect(visibleCards().map((card) => card.getAttribute('data-testid'))).toEqual(foundationCards.map((pack) => `play-starter-pack-${pack.packId}`));
            expect(screen.queryByTestId(`play-starter-pack-${CLOUDBRIDGE_WEATHER_PACK.packId}`)).not.toBeInTheDocument();
            expect(screen.queryByTestId(`play-starter-pack-${FORGOTTEN_LETTERS_PACK.packId}`)).not.toBeInTheDocument();
            visibleCards().forEach((card) => expect(within(card).getByTestId(/^shelf-track-/)).toHaveTextContent('Foundations'));

            fireEvent.click(screen.getByTestId('shelf-filter-bridge'));
            expect(screen.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('shelf-filter-foundations')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('storybook-shelf')).toHaveAttribute('data-track-filter', 'bridge');
            expect(visibleCards().map((card) => card.getAttribute('data-testid'))).toEqual(bridgeCards.map((pack) => `play-starter-pack-${pack.packId}`));
            expect(screen.queryByTestId(`play-starter-pack-${MOONLIT_OBSERVATORY_PACK_ID}`)).not.toBeInTheDocument();
            expect(screen.queryByTestId(`play-starter-pack-${WHISPERING_HARBOR_PACK_ID}`)).not.toBeInTheDocument();
            expect(screen.queryByTestId(`play-starter-pack-${LANTERN_MARKET_PACK.packId}`)).not.toBeInTheDocument();
            expect(within(shelfCard(CLOUDBRIDGE_WEATHER_PACK)).getByTestId(`shelf-track-${CLOUDBRIDGE_WEATHER_PACK.packId}`)).toHaveTextContent('Bridge');
            expect(within(shelfCard(FORGOTTEN_LETTERS_PACK)).getByTestId(`shelf-track-${FORGOTTEN_LETTERS_PACK.packId}`)).toHaveTextContent('Bridge');
            expect(shelfCard(CLOUDBRIDGE_WEATHER_PACK)).toHaveTextContent('Chapter 5');
            expect(shelfCard(CLOUDBRIDGE_WEATHER_PACK)).toHaveTextContent('20 items');
            expect(shelfCard(FORGOTTEN_LETTERS_PACK)).toHaveTextContent('Chapter 6');
            expect(shelfCard(FORGOTTEN_LETTERS_PACK)).toHaveTextContent('遗忘信件档案馆');

            fireEvent.click(screen.getByTestId('shelf-filter-all'));
            expect(screen.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'true');
            expect(visibleCards()).toHaveLength(5);
            expect(startGame).not.toHaveBeenCalled();
        });

        test('a chapter launched from the Bridge filter still starts that pack\'s reviewed ten-item session with zero AI or network requests', async () => {
            render(<InputSection />);
            await screen.findByTestId('storybook-shelf');
            fireEvent.click(screen.getByTestId('shelf-filter-bridge'));
            fireEvent.click(shelfCard(CLOUDBRIDGE_WEATHER_PACK));

            await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
            const [monsters, context, source] = startGame.mock.calls[0];
            expect(context).toBe(`Unit Pack: ${CLOUDBRIDGE_WEATHER_PACK.title}`);
            expect(source).toBe('battle');
            expect(monsters.map((monster: { packItemId: string }) => monster.packItemId)).toEqual(expectedSessionIds(CLOUDBRIDGE_WEATHER_PACK));
            expect(monsters).toHaveLength(10);
            expect(new Set(monsters.map((monster: { interactionPayload?: { kind: string } }) => monster.interactionPayload?.kind)).size).toBe(4);
            expect(new Set(monsters.map((monster: { learningObjectiveId: string }) => monster.learningObjectiveId)).size).toBe(7);
            expect(generateQuestionPackMock).not.toHaveBeenCalled();
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(getActiveUnitPack()?.packId).toBe(CLOUDBRIDGE_WEATHER_PACK.packId);
        });

        test('names the filter pills and the track pills in Chinese', async () => {
            mockLanguage = 'zh';
            render(<InputSection />);
            await screen.findByTestId('storybook-shelf');
            const group = within(screen.getByTestId('storybook-shelf')).getByRole('group', { name: '按课程轨道筛选章节' });
            expect(within(group).getByTestId('shelf-filter-all')).toHaveTextContent('全部 (5)');
            expect(within(group).getByTestId('shelf-filter-foundations')).toHaveTextContent('基础进阶 (第 2–4 章)');
            expect(group).toHaveTextContent('初中衔接 (第 5–6 章)');
            fireEvent.click(within(group).getByTestId('shelf-filter-bridge'));
            expect(visibleCards()).toHaveLength(2);
            const card = shelfCard(FORGOTTEN_LETTERS_PACK);
            expect(card).toHaveTextContent('第 6 章');
            expect(card).toHaveTextContent('初中衔接');
            expect(card).toHaveTextContent('20 题');
            expect(card).toHaveTextContent('玩这一章');
            expect(card.querySelector('[lang="en"]')).toHaveTextContent('Archive of Forgotten Letters');
        });
    });
});

describe('InputSection Anti-Gremlin Playbook counter-attack (zero-AI targeted practice)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        setActiveUnitPack(null);
        mockApiKey = '';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
    });

    afterEach(() => {
        setActiveUnitPack(null);
    });

    const openCodex = async () => {
        render(<InputSection />);
        fireEvent.click(await screen.findByRole('button', { name: 'Open Story Codex' }));
        return screen.findByRole('dialog');
    };

    test('"Practice beating this Gremlin" closes the codex and starts a 3-item Golden Pack session with no AI or network call', async () => {
        // jsdom ships no `fetch`: install a spy so any network call would fail the test loudly.
        const originalFetch = (globalThis as { fetch?: unknown }).fetch;
        const fetchSpy = jest.fn();
        (globalThis as { fetch?: unknown }).fetch = fetchSpy;
        await openCodex();

        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-clock-thief'));
        fireEvent.click(screen.getByTestId('codex-gremlin-practice-clock-thief'));

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        const [monsters, context, source, practicePlanRun, options] = startGame.mock.calls[0];
        expect(monsters).toHaveLength(3);
        expect(monsters.length).toBeLessThanOrEqual(3);
        for (const monster of monsters) {
            expect(monster.assessmentRole).toBe('practice');
            expect(monster.learningObjectiveId).toBe('past_tense_basic');
            expect(monster.packItemId).toBeTruthy();
            expect(monster.contentPackId).toBe(GOLDEN_UNIT_PACK.packId);
            expect(monster.interactionPayload?.kind).toBe('spot-fix');
        }
        expect(monsters.map((monster: { packItemId: string }) => monster.packItemId)).toEqual([
            'past-visited-spot-fix',
            'past-played-spot-fix',
            'past-went-spot-fix'
        ]);
        expect(context).toBe('Gremlin Counter-Attack: Clock-Thief Gremlin');
        expect(source).toBe('battle');
        expect(practicePlanRun).toBeNull();
        expect(options).toEqual({ includeRevengeQueue: false });

        // Zero AI: no provider request, no settings prompt, no learning-run launch.
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
        expect(startLearningRun).not.toHaveBeenCalled();

        // The Golden Pack is registered as active and the playbook gives way to a calm notice.
        expect(getActiveUnitPack()?.packId).toBe(GOLDEN_UNIT_PACK.packId);
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByTestId('pack-notice')).toHaveTextContent(
            'Loaded "Gremlin Counter-Attack: Clock-Thief Gremlin" with 3 practice items. No AI request was made.'
        );
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        (globalThis as { fetch?: unknown }).fetch = originalFetch;
    });

    test('a two-objective Gremlin (Fog-Clue) spreads its counter-attack across both objectives and tops up from reviewed content', async () => {
        await openCodex();

        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-fog-clue'));
        fireEvent.click(screen.getByTestId('codex-gremlin-practice-fog-clue'));

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        const [monsters, context] = startGame.mock.calls[0];
        expect(monsters).toHaveLength(3);
        expect(new Set(monsters.map((monster: { learningObjectiveId: string }) => monster.learningObjectiveId)))
            .toEqual(new Set(['reading_detail', 'reading_inference']));
        expect(monsters.every((monster: { assessmentRole: string }) => monster.assessmentRole === 'practice')).toBe(true);
        expect(context).toBe('Gremlin Counter-Attack: Fog-Clue Gremlin');
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(getActiveUnitPack()?.packId).toBe(GOLDEN_UNIT_PACK.packId);
    });

    test('the counter-attack works from the calm Focus Mode desk, where the Story Codex is one of only three tools', async () => {
        mockLearnerFocusMode = true;
        render(<InputSection />);
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        fireEvent.click(await screen.findByRole('button', { name: 'Open Story Codex' }));
        await screen.findByRole('dialog');

        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-echo-skip'));
        fireEvent.click(screen.getByTestId('codex-gremlin-practice-echo-skip'));

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        const [monsters, context, , , options] = startGame.mock.calls[0];
        expect(monsters).toHaveLength(3);
        expect(monsters.every((monster: { learningObjectiveId: string; assessmentRole: string }) =>
            monster.learningObjectiveId === 'present_simple' && monster.assessmentRole === 'practice')).toBe(true);
        expect(context).toBe('Gremlin Counter-Attack: Echo-Skip Gremlin');
        expect(options).toEqual({ includeRevengeQueue: false });
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        // The calm desk is still the desk the learner returns to.
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
    });

    test('closing the codex without practising never starts a session', async () => {
        await openCodex();

        fireEvent.keyDown(window, { key: 'Escape' });

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(startGame).not.toHaveBeenCalled();
        expect(getActiveUnitPack()).toBeNull();
    });
});

describe('InputSection Memory Echo Ready card (Q03: one calm tap to due 24h/7d retention checks)', () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const localDb = db as unknown as { learningEvents: { toArray: jest.Mock } };
    // jsdom ships no `fetch`: install a spy so any network call fails the test loudly.
    const fetchSpy = jest.fn();
    const originalFetch = (globalThis as { fetch?: unknown }).fetch;

    /** A reviewed, independent, correct practice answer: the only kind of event that schedules a Memory Echo. */
    const independentAnswer = (overrides: Partial<LearningEvent> = {}): LearningEvent => ({
        eventType: 'answer',
        source: 'battle',
        result: 'correct',
        learningObjectiveId: 'present_simple',
        itemFamilyId: 'family_present_routine_waters',
        equivalenceGroup: 'equiv_present_routine_waters_s',
        contextId: 'observatory_present_waters_context_1',
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: 'independent',
        supportLevel: 1,
        timestamp: Date.now() - 8 * DAY_MS,
        ...overrides
    });

    const awaitDeskRead = async () => {
        await waitFor(() => expect(localDb.learningEvents.toArray).toHaveBeenCalled());
    };

    beforeEach(() => {
        jest.clearAllMocks();
        setActiveUnitPack(null);
        mockApiKey = '';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
        // Reset (not just clear) so no `mockResolvedValueOnce` left by an earlier test can leak in.
        localDb.learningEvents.toArray.mockReset().mockResolvedValue([]);
        fetchSpy.mockReset();
        (globalThis as { fetch?: unknown }).fetch = fetchSpy;
    });

    afterEach(() => {
        (globalThis as { fetch?: unknown }).fetch = originalFetch;
        localDb.learningEvents.toArray.mockReset().mockResolvedValue([]);
        setActiveUnitPack(null);
    });

    test('is hidden while no retention probe is due, even right after independent practice', async () => {
        // Learned an hour ago: the 24-hour echo is scheduled but not due yet.
        localDb.learningEvents.toArray.mockResolvedValueOnce([independentAnswer({ timestamp: Date.now() - 60 * 60 * 1000 })]);
        render(<InputSection />);

        expect(await screen.findByText("Today's Learning Path")).toBeInTheDocument();
        await awaitDeskRead();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Open Story Codex' })).not.toBeDisabled());
        expect(screen.queryByTestId('launch-memory-echo')).not.toBeInTheDocument();
        expect(screen.queryByTestId('memory-echo-card')).not.toBeInTheDocument();
        // The desk did read real evidence; there was simply nothing due.
        expect(localDb.learningEvents.toArray).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('pack-shortcuts')).toBeInTheDocument();
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test.each([
        ['Full Mode', false],
        ['Kid Focus Mode', true]
    ])('appears in %s when a 24h and a 7d probe are due, naming the skill and stages', async (_label, focusMode) => {
        mockLearnerFocusMode = focusMode as boolean;
        localDb.learningEvents.toArray.mockResolvedValueOnce([independentAnswer()]);
        render(<InputSection />);

        const card = await screen.findByTestId('memory-echo-card');
        expect(screen.getByRole('heading', { level: 2, name: 'Memory Echo Ready' })).toBeInTheDocument();
        expect(screen.getByTestId('memory-echo-count')).toHaveTextContent('2 ready');
        expect(screen.getByTestId('memory-echo-stage-day-1')).toHaveTextContent('24h');
        expect(screen.getByTestId('memory-echo-stage-day-7')).toHaveTextContent('7d');
        expect(card).toHaveAttribute('data-stage-day-1', 'true');
        expect(card).toHaveAttribute('data-stage-day-7', 'true');
        expect(screen.getByTestId('memory-echo-skills')).toHaveTextContent('Present Simple');
        expect(screen.getByTestId('memory-echo-skills')).toHaveTextContent('一般现在时');
        expect(card).toHaveTextContent(/Gold Seal/);
        expect(card).toHaveTextContent(/nothing is lost by trying/i);
        expect(card).not.toHaveTextContent(/streak|fail|punish/i);
        const launch = screen.getByTestId('launch-memory-echo');
        expect(launch).toHaveClass('min-h-[44px]');
        expect(launch).toHaveTextContent('Start Memory Echo (2)');

        // It sits on the desk right above the pack shortcuts, in both modes, and never touches the toggle.
        const shortcuts = screen.getByTestId('pack-shortcuts');
        expect(card.compareDocumentPosition(shortcuts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(setLearnerFocusMode).not.toHaveBeenCalled();
        if (focusMode) {
            expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
            expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
        } else {
            expect(screen.getByLabelText('Learning material composer')).toBeInTheDocument();
        }
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('one tap starts the sitting with reviewed, zero-support delayed-probe monsters on the srs source, with zero AI or network calls', async () => {
        localDb.learningEvents.toArray.mockResolvedValueOnce([independentAnswer()]);
        render(<InputSection />);

        fireEvent.click(await screen.findByTestId('launch-memory-echo'));

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        expect(startGame.mock.calls[0]).toHaveLength(3);
        const [monsters, context, source] = startGame.mock.calls[0] as [
            Array<Record<string, unknown>>,
            string,
            string
        ];
        expect(source).toBe('srs');
        expect(context).toContain('Memory Echo: 2 retention checks ready');
        expect(context).toContain('No-hint, zero-support checks of skills you already learned');
        expect(context).toContain('Skills: Present Simple');
        expect(context).toContain('Stages: 24-hour ×1, 7-day ×1');
        expect(context).not.toMatch(/studentName|guardianEmail|schoolName/);
        expect(monsters).toHaveLength(2);
        expect(new Set(monsters.map((monster) => monster.probeStage))).toEqual(new Set(['day-1', 'day-7']));
        monsters.forEach((monster) => {
            expect(monster).toEqual(expect.objectContaining({
                assessmentRole: 'delayed-probe',
                supportLevel: 0,
                attemptKind: 'review',
                reviewerStatus: 'system-reviewed',
                learningObjectiveId: 'present_simple'
            }));
            // The sentence the skill was learned in is never the probe.
            expect(monster.contextId).not.toBe('observatory_present_waters_context_1');
            expect(monster.packItemId).toBeTruthy();
        });

        // Zero AI: no provider request, no network, no settings prompt, no learning-run launch.
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
        expect(startLearningRun).not.toHaveBeenCalled();
        // The cross-pack launch never re-points the active pack.
        expect(getActiveUnitPack()).toBeNull();
    });

    test('hands the same zero-AI launcher to the Review Dashboard hub', async () => {
        render(<InputSection />);
        await awaitDeskRead();

        const lastCall = srsDashboardMock.mock.calls[srsDashboardMock.mock.calls.length - 1] as [
            { onStartMemoryEcho?: (launch: MemoryEchoLaunch) => void; onStartReview: unknown }
        ];
        expect(lastCall[0].onStartMemoryEcho).toEqual(expect.any(Function));
        expect(lastCall[0].onStartReview).toEqual(expect.any(Function));

        const launch = buildMemoryEchoLaunch([independentAnswer()], { activePack: null });
        expect(launch.monsters).toHaveLength(2);
        act(() => {
            lastCall[0].onStartMemoryEcho?.(launch);
        });

        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        expect(startGame.mock.calls[0][0]).toBe(launch.monsters);
        expect(startGame.mock.calls[0][1]).toBe(launch.context);
        expect(startGame.mock.calls[0][2]).toBe('srs');
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('refreshes when learning evidence is updated, without a reload', async () => {
        render(<InputSection />);
        await awaitDeskRead();
        expect(screen.queryByTestId('memory-echo-card')).not.toBeInTheDocument();

        localDb.learningEvents.toArray.mockResolvedValueOnce([independentAnswer()]);
        act(() => {
            window.dispatchEvent(new Event('wordquest:learning-evidence-updated'));
        });

        expect(await screen.findByTestId('memory-echo-card')).toBeInTheDocument();
        expect(localDb.learningEvents.toArray).toHaveBeenCalledTimes(2);
        expect(startGame).not.toHaveBeenCalled();
    });

    test('a failing local read never takes the desk down: the card simply stays hidden', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        localDb.learningEvents.toArray.mockRejectedValueOnce(new Error('IndexedDB closed'));
        render(<InputSection />);

        expect(await screen.findByText("Today's Learning Path")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open Story Codex' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Play the Golden Storybook Pack' })).toBeInTheDocument();
        expect(screen.queryByTestId('memory-echo-card')).not.toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(consoleError).toHaveBeenCalledTimes(1);
        expect(startGame).not.toHaveBeenCalled();
        consoleError.mockRestore();
    });

    test('uses the bilingual labels the spec names in Chinese', async () => {
        mockLanguage = 'zh';
        localDb.learningEvents.toArray.mockResolvedValueOnce([independentAnswer()]);
        render(<InputSection />);

        const card = await screen.findByTestId('memory-echo-card');
        expect(screen.getByRole('heading', { level: 2, name: '记忆回声已就绪' })).toBeInTheDocument();
        expect(screen.getByTestId('memory-echo-count')).toHaveTextContent('2 项就绪');
        expect(screen.getByTestId('memory-echo-stage-day-1')).toHaveTextContent('24小时');
        expect(screen.getByTestId('memory-echo-stage-day-7')).toHaveTextContent('7天');
        expect(screen.getByTestId('memory-echo-skills')).toHaveTextContent('一般现在时');
        expect(screen.getByTestId('memory-echo-skills')).toHaveTextContent('Present Simple');
        expect(card).toHaveTextContent('黄金印章');
        expect(card).toHaveTextContent('不会失去任何东西');
        expect(screen.getByTestId('launch-memory-echo')).toHaveTextContent('开始记忆回声（2 题）');
        expect(card).not.toHaveTextContent('Memory Echo Ready');
        expect(startGame).not.toHaveBeenCalled();
    });
});

describe('InputSection zero-server share-link import (V4 / R02: #wqpack= hash receiver)', () => {
    const fetchSpy = jest.fn();
    const originalFetch = (globalThis as { fetch?: unknown }).fetch;
    const notice = () => screen.getByTestId('pack-notice');
    const error = () => screen.getByTestId('pack-error');

    /** A small custom pack carried as a compressed `z:` bundle. */
    const tinyCustomLink = () => buildPackShareLink(buildReviewedUnitPack({
        packId: 'grade-five-booster',
        title: 'Grade 5 Booster',
        reviewerStatus: 'educator-edited',
        createdAt: '2026-12-16T00:00:00.000Z',
        items: [1, 2, 3].map((index) => ({
            id: `booster-${index}`,
            type: 'grammar',
            question: `Yesterday, Ava ${index} ___ (go) to the park. Choose the correct past-tense verb.`,
            options: ['went', 'go', 'goes', 'going'],
            correctIndex: 0,
            correctAnswer: 'went',
            explanation: 'Yesterday points to the past, so went is correct.',
            hint: 'Find the past-time word first.',
            skillTag: `past_tense:booster_${index}`,
            difficulty: 'medium',
            questionMode: 'choice',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            reviewerStatus: 'educator-edited',
            sourceContextSpan: `Yesterday, Ava ${index} went to the park.`,
            itemFamilyId: `family_booster_${index}`,
            contextId: `booster_context_${index}`
        }))
    }));

    beforeEach(() => {
        jest.clearAllMocks();
        setActiveUnitPack(null);
        mockApiKey = '';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
        window.history.replaceState(null, '', '/');
        fetchSpy.mockReset();
        (globalThis as { fetch?: unknown }).fetch = fetchSpy;
    });

    afterEach(() => {
        setActiveUnitPack(null);
        window.history.replaceState(null, '', '/');
        (globalThis as { fetch?: unknown }).fetch = originalFetch;
    });

    test('imports a built-in share link on mount, registers the pack, shows a calm notice, and clears the hash', async () => {
        window.history.replaceState(null, '', `/demo?seat=owl#wqpack=b:${WHISPERING_HARBOR_PACK_ID}`);
        render(<InputSection />);

        expect(await screen.findByTestId('pack-notice')).toHaveTextContent(
            `Loaded shared pack: "${WHISPERING_HARBOR_PACK.title}" (18 items). It arrived through the link alone — nothing was sent to any server and no AI request was made.`
        );
        expect(notice()).toHaveAttribute('role', 'status');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(getActiveUnitPack()?.packId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(getActiveUnitPack()?.items).toHaveLength(WHISPERING_HARBOR_PACK.items.length);
        // The consumed fragment is cleared with replaceState; the path and query are untouched.
        expect(window.location.hash).toBe('');
        expect(window.location.pathname + window.location.search).toBe('/demo?seat=owl');
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();

        // The pack is not on the Storybook Shelf, so it gets its own one-tap play button.
        fireEvent.click(screen.getByTestId('play-shared-pack'));
        await waitFor(() => expect(startGame).toHaveBeenCalledTimes(1));
        const [monsters, context, source] = startGame.mock.calls[0];
        expect(context).toBe(`Unit Pack: ${WHISPERING_HARBOR_PACK.title}`);
        expect(source).toBe('battle');
        expect(monsters).toHaveLength(10);
        expect(monsters[0].contentPackId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('imports a custom compressed bundle and a built-in subset reference', async () => {
        const custom = tinyCustomLink();
        window.history.replaceState(null, '', `/demo${custom.fragment}`);
        render(<InputSection />);
        expect(await screen.findByTestId('pack-notice')).toHaveTextContent('Loaded shared pack: "Grade 5 Booster" (3 items).');
        expect(getActiveUnitPack()?.packId).toBe('grade-five-booster');
        expect(window.location.hash).toBe('');

        cleanup();

        const ids = MOONLIT_OBSERVATORY_PACK.items.slice(0, 5).map((item) => item.id);
        window.history.replaceState(null, '', `/demo#wqpack=b:${MOONLIT_OBSERVATORY_PACK_ID}:${ids.join(',')}`);
        render(<InputSection />);
        expect(await screen.findByTestId('pack-notice')).toHaveTextContent(`Loaded shared pack: "${MOONLIT_OBSERVATORY_PACK.title}" (5 items).`);
        expect(getActiveUnitPack()?.items.map((item) => item.id)).toEqual(ids);
        expect(window.location.hash).toBe('');
        expect(startGame).not.toHaveBeenCalled();
    });

    test('rejects a tampered hash with a clear error, leaves the active pack untouched, and clears the hash', async () => {
        window.history.replaceState(null, '', `/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}:past-visited-spot-fix,not-a-real-item`);
        render(<InputSection />);

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'That share link is not a valid unit pack (unknown-builtin-item:not-a-real-item). Nothing was loaded.'
        );
        expect(error()).toHaveAttribute('role', 'alert');
        expect(screen.queryByTestId('pack-notice')).not.toBeInTheDocument();
        expect(screen.queryByTestId('play-shared-pack')).not.toBeInTheDocument();
        expect(getActiveUnitPack()).toBeNull();
        expect(window.location.hash).toBe('');
        expect(window.location.pathname).toBe('/demo');
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('an unreviewed measurement item inside a share link is refused like a bad file, and a huge hash never crashes the desk', async () => {
        const unreviewed = JSON.parse(serializeUnitPack(buildReviewedUnitPack({
            packId: 'probe-pack',
            title: 'Probe Pack',
            reviewerStatus: 'educator-edited',
            createdAt: '2026-12-16T00:00:00.000Z',
            items: [1, 2, 3].map((index) => ({
                id: `probe-${index}`,
                type: 'grammar',
                question: `Two days ago, Ava ${index} ___ (visit) the garden. Choose the correct past-tense verb.`,
                options: ['visited', 'visits', 'visit', 'visiting'],
                correctIndex: 0,
                correctAnswer: 'visited',
                explanation: 'Two days ago signals the past, so visited is correct.',
                hint: 'Find the past-time word first.',
                skillTag: `past_tense:probe_${index}`,
                difficulty: 'medium',
                questionMode: 'choice',
                learningObjectiveId: 'past_tense_basic',
                assessmentRole: 'delayed-probe',
                reviewerStatus: 'system-reviewed',
                probeStage: 'day-1',
                sourceContextSpan: `Two days ago, Ava ${index} visited the garden.`,
                itemFamilyId: `family_probe_${index}`,
                contextId: `probe_context_${index}`
            }))
        }))) as { items: Array<Record<string, unknown>> };
        // Tamper with the wire form: the codec refuses to mint such a link, so build it by hand.
        unreviewed.items[0].reviewerStatus = 'unreviewed';
        const tampered = `#wqpack=u:${base64UrlEncode(utf8Encode(JSON.stringify(unreviewed)))}`;
        window.history.replaceState(null, '', `/demo${tampered}`);
        render(<InputSection />);
        expect(await screen.findByRole('alert')).toHaveTextContent(/not a valid unit pack \(invalid-pack:unreviewed-measurement-item:0:probe-1\)/);
        expect(getActiveUnitPack()).toBeNull();
        expect(window.location.hash).toBe('');

        cleanup();
        setActiveUnitPack(null);

        // 180,000 base64url characters decode to 135,000 bytes: over the 128 KB payload cap, under the raw cap.
        window.history.replaceState(null, '', `/demo#wqpack=u:${'a'.repeat(180_000)}`);
        render(<InputSection />);
        expect(await screen.findByRole('alert')).toHaveTextContent('That share link is not a valid unit pack (payload-too-large). Nothing was loaded.');
        expect(getActiveUnitPack()).toBeNull();
        expect(window.location.hash).toBe('');

        cleanup();

        window.history.replaceState(null, '', `/demo#wqpack=u:${'a'.repeat(200_001)}`);
        render(<InputSection />);
        expect(await screen.findByRole('alert')).toHaveTextContent('That share link is not a valid unit pack (fragment-too-large). Nothing was loaded.');
        expect(getActiveUnitPack()).toBeNull();
        expect(window.location.hash).toBe('');
        expect(startGame).not.toHaveBeenCalled();
    });

    test('consumes a share link that arrives later through hashchange, and ignores hashes for other features', async () => {
        render(<InputSection />);
        await screen.findByRole('button', { name: 'Open Story Codex' });
        expect(screen.queryByTestId('pack-notice')).not.toBeInTheDocument();

        window.location.hash = '#settings=open';
        await act(async () => { window.dispatchEvent(new HashChangeEvent('hashchange')); });
        expect(screen.queryByTestId('pack-notice')).not.toBeInTheDocument();
        expect(screen.queryByTestId('pack-error')).not.toBeInTheDocument();

        window.location.hash = `#wqpack=b:${MOONLIT_OBSERVATORY_PACK_ID}`;
        await act(async () => { window.dispatchEvent(new HashChangeEvent('hashchange')); });
        await waitFor(() => expect(screen.getByTestId('pack-notice')).toHaveTextContent(`Loaded shared pack: "${MOONLIT_OBSERVATORY_PACK.title}" (18 items).`));
        expect(getActiveUnitPack()?.packId).toBe(MOONLIT_OBSERVATORY_PACK_ID);
        await waitFor(() => expect(window.location.hash).toBe(''));
        expect(screen.getByTestId('play-shared-pack')).toHaveTextContent(`Play the shared pack: ${MOONLIT_OBSERVATORY_PACK.title}`);
    });

    test('uses the bilingual labels the spec names in Chinese', async () => {
        mockLanguage = 'zh';
        window.history.replaceState(null, '', `/demo#wqpack=b:${WHISPERING_HARBOR_PACK_ID}`);
        render(<InputSection />);
        expect(await screen.findByTestId('pack-notice')).toHaveTextContent(
            `已载入分享的课时包：「${WHISPERING_HARBOR_PACK.title}」（18 题）。它只通过链接传入——没有向任何服务器发送内容，也没有请求 AI。`
        );
        expect(screen.getByTestId('play-shared-pack')).toHaveTextContent(`玩分享的课时包：${WHISPERING_HARBOR_PACK.title}`);

        cleanup();
        setActiveUnitPack(null);

        window.history.replaceState(null, '', '/demo#wqpack=b:no-such-chapter');
        render(<InputSection />);
        expect(await screen.findByRole('alert')).toHaveTextContent('这个分享链接不是有效的单元包（unknown-builtin-pack:no-such-chapter），没有载入任何内容。');
        expect(getActiveUnitPack()).toBeNull();
    });
});

describe('InputSection Read My Tome (Living Tome V6 closure: read a lit chapter without starting a session)', () => {
    const localDb = db as unknown as { learningEvents: { toArray: jest.Mock } };
    const GOLDEN_PRACTICE = GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice');
    const MOONLIT_PRACTICE = MOONLIT_OBSERVATORY_PACK.items.filter((item) => item.assessmentRole === 'practice');

    /** `count` independent correct answers on the first `count` distinct practice families of a pack, an hour ago. */
    const solvedEvents = (practice: typeof GOLDEN_PRACTICE, count: number): LearningEvent[] => {
        const seen = new Set<string>();
        return practice.filter((item) => (seen.has(item.itemFamilyId) ? false : Boolean(seen.add(item.itemFamilyId)))).slice(0, count).map((item) => ({
            eventType: 'answer' as const,
            source: 'battle' as const,
            result: 'correct' as const,
            learningObjectiveId: item.learningObjectiveId,
            skillTag: item.skillTag,
            itemFamilyId: item.itemFamilyId,
            contextId: item.contextId,
            assessmentRole: 'practice' as const,
            evidenceStrength: 'independent' as const,
            hintUsed: false,
            supportLevel: 1 as const,
            timestamp: Date.now() - 60 * 60 * 1000
        }));
    };

    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        setActiveUnitPack(null);
        mockApiKey = '';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
        localDb.learningEvents.toArray.mockReset().mockResolvedValue([]);
    });

    afterEach(() => {
        localStorage.clear();
        localDb.learningEvents.toArray.mockReset().mockResolvedValue([]);
    });

    test('the Continue card offers a separate Read My Tome button for a lit chapter; it opens the reader on exactly the lit pages and never starts a session', async () => {
        localDb.learningEvents.toArray.mockResolvedValue(solvedEvents(GOLDEN_PRACTICE, 2));
        render(<InputSection />);

        const read = await screen.findByTestId('read-tome-cta');
        // The primary continuation CTA is intact beside it, and both are real >= 44px buttons that are not nested.
        const cta = screen.getByTestId('continue-tome-cta');
        expect(cta).toBeEnabled();
        expect(read).toHaveClass('min-h-[44px]');
        expect(read.tagName).toBe('BUTTON');
        expect(cta.querySelector('button')).toBeNull();
        expect(read.closest('button')).toBe(read);
        expect(read).toHaveAccessibleName('Read My Tome · Lost Clockwork Library');
        expect(screen.getByTestId('continue-tome-book-progress')).toHaveTextContent('2/30 pages lit');
        // Chapter 2 has nothing lit yet, so its shelf card offers no reading.
        expect(screen.queryByTestId('read-tome-starter-moonlit-observatory')).toBeNull();

        fireEvent.click(read);
        const dialog = screen.getByRole('dialog', { name: 'Read My Tome' });
        expect(dialog).toHaveAttribute('data-pack-id', GOLDEN_UNIT_PACK_ID);
        expect(dialog).toHaveAttribute('data-lit-pages', '2');
        expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-restored-pages', '2');
        expect(document.activeElement).toBe(dialog);
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();

        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByTestId('tome-reader-modal')).toBeNull());
        expect(document.activeElement).toBe(read);
        // Closing the reader changed nothing about the session state.
        expect(getActiveUnitPack()).toBeNull();
        expect(startGame).not.toHaveBeenCalled();
    });

    test('a shelf card adds its Read My Tome button only once the chapter has a lit page, beside (never inside) the play card', async () => {
        localDb.learningEvents.toArray.mockResolvedValue(solvedEvents(MOONLIT_PRACTICE, 3));
        render(<InputSection />);

        const read = await screen.findByTestId('read-tome-starter-moonlit-observatory');
        expect(screen.getByTestId('shelf-progress-starter-moonlit-observatory')).toHaveTextContent('2/5 lit');
        const play = screen.getByTestId('play-starter-pack-starter-moonlit-observatory');
        expect(play).toHaveAttribute('type', 'button');
        expect(play).not.toHaveAttribute('aria-label', /./);
        expect(play.querySelector('button')).toBeNull();
        expect(read.closest('button')).toBe(read);
        expect(read.parentElement).toBe(play.parentElement);
        expect(read.tagName).toBe('BUTTON');
        expect(read).toHaveClass('min-h-[44px]');
        expect(read).toHaveTextContent('Read My Tome');
        expect(read).toHaveAccessibleName('Read My Tome · Moonlit Botanical Observatory');
        // Chapters with nothing lit keep their plain play card.
        expect(screen.queryByTestId('read-tome-starter-whispering-harbor')).toBeNull();

        fireEvent.click(read);
        expect(screen.getByRole('dialog', { name: 'Read My Tome' })).toHaveAttribute('data-pack-id', MOONLIT_OBSERVATORY_PACK_ID);
        expect(startGame).not.toHaveBeenCalled();

        // Reading is separate from playing: the play card still launches the reviewed zero-AI session.
        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByTestId('tome-reader-modal')).toBeNull());
        fireEvent.click(play);
        expect(startGame).toHaveBeenCalledTimes(1);
        expect(getActiveUnitPack()?.packId).toBe(MOONLIT_OBSERVATORY_PACK_ID);
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('inscribing Page 6 inside the reader refreshes the desk badges at once (no reload, no scoring)', async () => {
        localDb.learningEvents.toArray.mockResolvedValue(solvedEvents(GOLDEN_PRACTICE, 2));
        render(<InputSection />);
        fireEvent.click(await screen.findByTestId('read-tome-cta'));

        expect(screen.queryByTestId('continue-tome-my-pages')).toBeNull();
        fireEvent.click(screen.getByTestId('my-page-toggle'));
        fireEvent.change(screen.getByTestId('my-page-textarea'), {
            target: { value: 'Every morning Mia walks beside the clock gate.' }
        });
        fireEvent.click(screen.getByTestId('my-page-save'));
        expect(screen.getByTestId('my-page-inscribed')).toBeInTheDocument();

        // The Continue card's personal-page badge appeared while the reader is still open.
        await waitFor(() => expect(screen.getByTestId('continue-tome-my-pages')).toHaveTextContent('1 personal page'));
        expect(screen.queryByTestId('read-tome-cta')).toBeInTheDocument();
        expect(startGame).not.toHaveBeenCalled();

        // Clearing it takes the badge away again.
        fireEvent.click(screen.getByTestId('my-page-clear'));
        await waitFor(() => expect(screen.queryByTestId('continue-tome-my-pages')).toBeNull());
    });
});

describe('InputSection true quiet Kid Focus desk & My Living Tome Anthology (Living Tome V6)', () => {
    const localDb = db as unknown as { learningEvents: { toArray: jest.Mock } };
    const GOLDEN_PRACTICE = GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice');
    const DAY_MS = 24 * 60 * 60 * 1000;
    const MY_PAGES_KEY = 'word-quest-tome-my-pages';

    /** `count` independent correct answers on the first `count` distinct practice families of a pack, an hour ago. */
    const solvedEvents = (practice: typeof GOLDEN_PRACTICE, count: number): LearningEvent[] => {
        const seen = new Set<string>();
        return practice.filter((item) => (seen.has(item.itemFamilyId) ? false : Boolean(seen.add(item.itemFamilyId)))).slice(0, count).map((item) => ({
            eventType: 'answer' as const,
            source: 'battle' as const,
            result: 'correct' as const,
            learningObjectiveId: item.learningObjectiveId,
            skillTag: item.skillTag,
            itemFamilyId: item.itemFamilyId,
            contextId: item.contextId,
            assessmentRole: 'practice' as const,
            evidenceStrength: 'independent' as const,
            hintUsed: false,
            supportLevel: 1 as const,
            timestamp: Date.now() - 60 * 60 * 1000
        }));
    };

    /** A reviewed, independent, correct practice answer eight days ago: it makes a 24h and a 7d Memory Echo due. */
    const echoDueEvents = (): LearningEvent[] => [{
        eventType: 'answer',
        source: 'battle',
        result: 'correct',
        learningObjectiveId: 'present_simple',
        itemFamilyId: 'family_present_routine_waters',
        equivalenceGroup: 'equiv_present_routine_waters_s',
        contextId: 'observatory_present_waters_context_1',
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: 'independent',
        supportLevel: 1,
        timestamp: Date.now() - 8 * DAY_MS
    }];

    const precedes = (earlier: Element, later: Element) => Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

    /** The `data-testid` of every direct child of the desk container, top to bottom (children without one are skipped). */
    const deskChildIds = () => Array.from((screen.getByTestId('offline-status-row').parentElement as HTMLElement).children)
        .map((child) => child.getAttribute('data-testid'))
        .filter((id): id is string => id !== null);

    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        setActiveUnitPack(null);
        mockApiKey = '';
        mockLanguage = 'en';
        mockLearnerFocusMode = false;
        rerenderForFocusMode = null;
        localDb.learningEvents.toArray.mockReset().mockResolvedValue([]);
    });

    afterEach(() => {
        localStorage.clear();
        localDb.learningEvents.toArray.mockReset().mockResolvedValue([]);
        // Restore the module defaults the tests below override per test.
        (jest.requireMock('@/lib/data/dailyFlame') as { buildDailyFlameStatus: jest.Mock }).buildDailyFlameStatus.mockReturnValue(null);
        (jest.requireMock('@/lib/data/dailyPracticePlan') as { getDailyPracticePlan: jest.Mock }).getDailyPracticePlan
            .mockImplementation(async () => ({ estimatedMinutes: 8, steps: [] }));
    });

    test('the quiet Kid Focus desk keeps the Daily Flame (streak and XP counter) off the child\'s desk, while Full Mode still shows it', async () => {
        const { buildDailyFlameStatus } = jest.requireMock('@/lib/data/dailyFlame') as { buildDailyFlameStatus: jest.Mock };
        buildDailyFlameStatus.mockReturnValue({
            state: 'needs-practice',
            streakDays: 3,
            dailyXpGoal: 50,
            dailyXpEarned: 10,
            remainingXp: 40,
            progressPercent: 20,
            canUseFreeze: false,
            lastActiveDate: new Date().toISOString().slice(0, 10)
        });
        const view = render(<InputSection />);
        rerenderForFocusMode = () => view.rerender(<InputSection />);
        expect(await screen.findByText("Today's Learning Path")).toBeInTheDocument();
        expect(dailyFlameCardMock).toHaveBeenCalled();

        // One tap: the counter is gone from the document (not merely faded) for the whole time Focus Mode is on.
        dailyFlameCardMock.mockClear();
        fireEvent.click(screen.getByTestId('learner-focus-toggle'));
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(dailyFlameCardMock).not.toHaveBeenCalled();
        expect(screen.getByTestId('learner-focus-bar')).toHaveAttribute('data-focus-mode', 'true');

        // The way back restores it; the toggle itself changed no record.
        dailyFlameCardMock.mockClear();
        fireEvent.click(screen.getByTestId('learner-focus-toggle'));
        expect(await screen.findByLabelText('Learning material composer')).toBeInTheDocument();
        expect(dailyFlameCardMock).toHaveBeenCalled();
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('Kid Focus Mode folds the practice plan down to its quiet invitation, and the expedition still launches from it', async () => {
        const planMock = (jest.requireMock('@/lib/data/dailyPracticePlan') as { getDailyPracticePlan: jest.Mock }).getDailyPracticePlan;
        const { buildDailyPracticePlan } = jest.requireActual('@/lib/data/dailyPracticePlan') as typeof import('@/lib/data/dailyPracticePlan');
        const plan = buildDailyPracticePlan({ masteryRecords: [], dueCards: [], recentMistakes: [], learningTasks: [], now: Date.UTC(2026, 11, 23, 12) });
        expect(plan.steps.length).toBeGreaterThanOrEqual(3);
        planMock.mockResolvedValue(plan);

        // Full Mode keeps the researcher's view of the plan exactly as before.
        const view = render(<InputSection />);
        rerenderForFocusMode = () => view.rerender(<InputSection />);
        expect(await screen.findByText("Today's Learning Path")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Refresh practice plan' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'SRS Review' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Daily Challenge' })).toBeInTheDocument();
        expect(screen.getByText(/Route choices change support and encounter type/)).toBeInTheDocument();
        expect(screen.getAllByText(/^(independent|scaffolded|guided|independent, no hints)$/).length).toBeGreaterThan(0);
        expect(screen.getByText(new RegExp(`${plan.estimatedMinutes} min`))).toBeInTheDocument();
        expect(screen.queryByTestId('practice-plan-quiet')).toBeNull();

        fireEvent.click(screen.getByTestId('learner-focus-toggle'));

        // The calm desk keeps the name and the one >= 44px button, and nothing else of the plan.
        const quiet = screen.getByTestId('practice-plan-quiet');
        expect(quiet).toHaveTextContent("Today's Learning Path");
        const expedition = screen.getByRole('button', { name: 'Start Evidence Expedition' });
        expect(expedition.tagName).toBe('BUTTON');
        expect(expedition).toHaveAttribute('type', 'button');
        expect(expedition).toHaveClass('min-h-[44px]');
        expect(quiet.contains(expedition)).toBe(true);
        expect(quiet.querySelectorAll('button')).toHaveLength(1);
        expect(screen.queryByRole('button', { name: 'Refresh practice plan' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'SRS Review' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Daily Challenge' })).not.toBeInTheDocument();
        expect(screen.queryByText(/Route choices change support/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Starter path/)).not.toBeInTheDocument();
        expect(screen.queryByText(/^(independent|scaffolded|guided|independent, no hints)$/)).not.toBeInTheDocument();
        expect(screen.queryByText(/^(Consolidate|Review|Transfer|Recall) /)).not.toBeInTheDocument();
        expect(screen.queryByText(/min$/)).not.toBeInTheDocument();

        // It is the same zero-AI learning run, with the same plan, as in Full Mode.
        await waitFor(() => expect(expedition).not.toBeDisabled());
        fireEvent.click(expedition);
        await waitFor(() => expect(startLearningRun).toHaveBeenCalledTimes(1));
        expect(startLearningRun.mock.calls[0][0]).toBe(plan);
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
        expect(setSettingsOpen).not.toHaveBeenCalled();
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
    });

    test('the quiet desk is ordered like a bookstore desk, with nothing else on it', async () => {
        // A fresh desk in Focus Mode: no Memory Echo is due, so there is no echo card at all.
        mockLearnerFocusMode = true;
        render(<InputSection />);
        await screen.findByText("Today's Learning Path");
        await waitFor(() => expect(screen.getByRole('button', { name: 'Open Story Codex' })).not.toBeDisabled());
        expect(deskChildIds()).toEqual([
            'learner-focus-bar',
            'continue-tome-card',
            'practice-plan-quiet',
            'pack-shortcuts',
            'learner-focus-desk',
            'offline-status-row'
        ]);
        cleanup();

        // A returning learner: the due Memory Echo sits between the Continue card and the shelf, the lit chapter adds
        // the anthology button, and the flame card and the studio are still absent.
        localDb.learningEvents.toArray.mockResolvedValue(echoDueEvents());
        render(<InputSection />);
        expect(await screen.findByTestId('memory-echo-card')).toBeInTheDocument();
        expect(deskChildIds()).toEqual([
            'learner-focus-bar',
            'continue-tome-card',
            'open-tome-anthology',
            'practice-plan-quiet',
            'memory-echo-card',
            'pack-shortcuts',
            'learner-focus-desk',
            'offline-status-row'
        ]);
        const echo = screen.getByTestId('memory-echo-card');
        expect(precedes(screen.getByTestId('continue-tome-card'), echo)).toBe(true);
        expect(precedes(echo, screen.getByTestId('pack-shortcuts'))).toBe(true);
        expect(dailyFlameCardMock).not.toHaveBeenCalled();
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
        expect(screen.queryByTestId('studio-zone-divider')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Start Evidence Expedition' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'SRS Review' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Daily Challenge' })).not.toBeInTheDocument();
        expect(setLearnerFocusMode).not.toHaveBeenCalled();
        expect(startGame).not.toHaveBeenCalled();
    });

    test('My Living Tome Anthology: no button on a fresh desk; once a page is lit one calm button opens the whole-book reader and closes back to it', async () => {
        render(<InputSection />);
        expect(await screen.findByText("Today's Learning Path")).toBeInTheDocument();
        expect(screen.queryByTestId('open-tome-anthology')).toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
        cleanup();

        localDb.learningEvents.toArray.mockResolvedValue(solvedEvents(GOLDEN_PRACTICE, 2));
        render(<InputSection />);
        const open = await screen.findByTestId('open-tome-anthology');
        expect(open.tagName).toBe('BUTTON');
        expect(open).toHaveAttribute('type', 'button');
        expect(open).toHaveAttribute('aria-haspopup', 'dialog');
        expect(open).toHaveClass('min-h-[44px]');
        expect(open).toHaveTextContent('My Living Tome Anthology');
        expect(open).toHaveTextContent('2 of 30 pages lit');
        // jsdom has no layout engine: the 44px target is a class contract here and a measured box in Playwright.
        expect(open.querySelector('button')).toBeNull();
        // It sits right under the Continue card and above the shelf, in Full Mode too.
        expect(precedes(screen.getByTestId('continue-tome-card'), open)).toBe(true);
        expect(precedes(open, screen.getByTestId('pack-shortcuts'))).toBe(true);

        fireEvent.click(open);
        const dialog = screen.getByRole('dialog', { name: 'My Living Tome Anthology' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('data-export-private', 'true');
        expect(dialog).toHaveAttribute('data-lit-pages', '2');
        expect(screen.getByTestId(`tome-anthology-chapter-${GOLDEN_UNIT_PACK_ID}`)).toBeInTheDocument();
        expect(screen.getByTestId(`tome-anthology-paragraph-${GOLDEN_UNIT_PACK_ID}-2`)).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[1].paragraph);
        // A page still under mist is not in the reader: nothing is spoiled.
        expect(screen.queryByText(GOLDEN_STORY_CHAPTER.pages[2].paragraph)).toBeNull();
        expect(screen.getByTestId('print-tome-anthology')).toHaveTextContent('Print My Storybook Keepsake');
        expect(screen.getByTestId('tome-anthology-privacy')).toHaveTextContent('Personal local storybook keepsake — no student name, no scores, never uploaded');
        expect(document.activeElement).toBe(dialog);
        expect(startGame).not.toHaveBeenCalled();
        expect(startLearningRun).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();

        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByTestId('tome-anthology-modal')).toBeNull());
        expect(document.activeElement).toBe(open);
        // Opening the anthology started nothing and changed nothing about the session state.
        expect(getActiveUnitPack()).toBeNull();
        expect(startGame).not.toHaveBeenCalled();
    });

    test('the anthology stays on the quiet Kid Focus desk and appears for a Page 6 alone', async () => {
        localStorage.setItem(MY_PAGES_KEY, JSON.stringify({
            [GOLDEN_UNIT_PACK_ID]: { packId: GOLDEN_UNIT_PACK_ID, text: 'Every morning Mia walks beside the clock gate.', updatedAt: Date.now() }
        }));
        mockLearnerFocusMode = true;
        render(<InputSection />);

        const open = await screen.findByTestId('open-tome-anthology');
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(screen.queryByLabelText('Learning material composer')).not.toBeInTheDocument();
        expect(open).toHaveTextContent('0 of 30 pages lit · 1 page of your own');

        fireEvent.click(open);
        expect(await screen.findByRole('dialog', { name: 'My Living Tome Anthology' })).toBeInTheDocument();
        expect(screen.getByTestId(`tome-anthology-mypage-${GOLDEN_UNIT_PACK_ID}`)).toHaveTextContent('Every morning Mia walks beside the clock gate.');
        expect(screen.queryByTestId(`tome-anthology-page-${GOLDEN_UNIT_PACK_ID}-1`)).toBeNull();
        expect(screen.getByTestId('tome-anthology-privacy')).toHaveTextContent('never uploaded');

        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        // The calm desk is still the desk the learner returns to.
        expect(screen.getByTestId('learner-focus-desk')).toBeInTheDocument();
        expect(document.activeElement).toBe(open);
        expect(startGame).not.toHaveBeenCalled();
        expect(generateQuestionPackMock).not.toHaveBeenCalled();
    });

    test('names the anthology bilingually in Chinese', async () => {
        mockLanguage = 'zh';
        localDb.learningEvents.toArray.mockResolvedValue(solvedEvents(GOLDEN_PRACTICE, 1));
        render(<InputSection />);

        const open = await screen.findByTestId('open-tome-anthology');
        expect(open).toHaveTextContent('我的典籍选集');
        expect(open).toHaveTextContent('已点亮 1/30 页');
        fireEvent.click(open);
        expect(await screen.findByRole('dialog', { name: '我的典籍选集' })).toBeInTheDocument();
        expect(screen.getByTestId('print-tome-anthology')).toHaveTextContent('打印我的绘本纪念册');
        expect(screen.getByTestId('tome-anthology-privacy')).toHaveTextContent('个人本地绘本纪念册——没有学生姓名、没有分数、绝不上传');
    });
});
