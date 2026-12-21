import { fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsModal } from './SettingsModal';

const setReadingComfortMode = jest.fn();
let mockStore: Record<string, unknown> = {};

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => mockStore
}));

function installStore(overrides: Record<string, unknown> = {}) {
    mockStore = {
        apiKey: 'test-key',
        setApiKey: jest.fn(),
        apiProvider: 'deepseek',
        setApiProvider: jest.fn(),
        model: 'deepseek-v4-flash',
        setModel: jest.fn(),
        isSettingsOpen: true,
        setSettingsOpen: jest.fn(),
        language: 'en',
        setLanguage: jest.fn(),
        theme: 'light',
        setTheme: jest.fn(),
        soundEnabled: true,
        setSoundEnabled: jest.fn(),
        ttsEnabled: false,
        setTtsEnabled: jest.fn(),
        readingComfortMode: false,
        setReadingComfortMode,
        ...overrides
    };
}

describe('SettingsModal responsive sizing', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        installStore();
    });

    test('keeps long settings content inside a scrollable dialog surface', () => {
        render(<SettingsModal />);

        const dialog = screen.getByRole('dialog', { name: 'Settings' });

        expect(dialog.className).toContain('max-h-[calc(100dvh-2rem)]');
        expect(dialog.className).toContain('overflow-hidden');
        expect(dialog.className).toContain('flex-col');
        expect(screen.getByTestId('settings-modal-body').className).toContain('overflow-y-auto');
        expect(screen.getByTestId('settings-modal-body').className).toContain('min-h-0');
        expect(screen.getByTestId('settings-modal-footer').className).toContain('shrink-0');
        expect(screen.getByRole('button', { name: 'OpenAI' })).toBeInTheDocument();
    });
});

describe('SettingsModal Reading Comfort switch (R08)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        installStore();
    });

    test('is a real, labelled switch with a >= 44px hit area, off by default, next to the theme controls', () => {
        render(<SettingsModal />);

        const toggle = screen.getByTestId('toggle-reading-comfort');
        expect(toggle.tagName).toBe('BUTTON');
        expect(toggle).toHaveAttribute('type', 'button');
        expect(toggle).toHaveAttribute('role', 'switch');
        expect(toggle).toHaveAttribute('aria-checked', 'false');
        expect(toggle).toHaveAccessibleName('Reading Comfort');
        expect(toggle).toHaveAccessibleDescription('Wider letter & line spacing for calmer reading. Appearance only: it never changes evidence, rewards, or mastery.');
        expect(toggle.className).toContain('h-11');
        // The visible track is drawn inside the hit area, so the control reads as a switch, not a checkbox.
        expect(toggle.querySelector('[aria-hidden="true"]')).not.toBeNull();
        // Sits with the appearance settings: after Theme, before Sound.
        const body = screen.getByTestId('settings-modal-body').textContent ?? '';
        expect(body.indexOf('Reading Comfort')).toBeGreaterThan(body.indexOf('Theme'));
        expect(body.indexOf('Reading Comfort')).toBeLessThan(body.indexOf('Sound Effects'));
    });

    test('tapping it asks the store to switch Reading Comfort on, and on -> off', () => {
        installStore({ readingComfortMode: false });
        const view = render(<SettingsModal />);

        fireEvent.click(screen.getByTestId('toggle-reading-comfort'));
        expect(setReadingComfortMode).toHaveBeenCalledTimes(1);
        expect(setReadingComfortMode).toHaveBeenCalledWith(true);
        view.unmount();

        installStore({ readingComfortMode: true });
        render(<SettingsModal />);
        expect(screen.getByTestId('toggle-reading-comfort')).toHaveAttribute('aria-checked', 'true');
        fireEvent.click(screen.getByTestId('toggle-reading-comfort'));
        expect(setReadingComfortMode).toHaveBeenLastCalledWith(false);
    });

    test('is a native button, so the platform Space / Enter activation reaches the same toggle as a tap', () => {
        render(<SettingsModal />);
        const toggle = screen.getByTestId('toggle-reading-comfort');
        toggle.focus();
        expect(toggle).toHaveFocus();
        expect(toggle).toHaveAttribute('type', 'button');

        // Native buttons turn Space and Enter into a click; that click is the whole toggle.
        fireEvent.click(toggle);
        expect(setReadingComfortMode).toHaveBeenCalledTimes(1);
        expect(setReadingComfortMode).toHaveBeenCalledWith(true);
    });

    test('renders the Chinese copy for zh learners', () => {
        installStore({ language: 'zh' });
        render(<SettingsModal />);

        const toggle = screen.getByTestId('toggle-reading-comfort');
        expect(toggle).toHaveAccessibleName('舒适阅读模式');
        expect(toggle).toHaveAccessibleDescription('更宽字距与行距，阅读更轻松。仅改变显示，不影响证据、奖励或掌握度。');
    });

    test('tolerates an older host that has not wired the setting yet (renders off, never throws)', () => {
        installStore({ readingComfortMode: undefined, setReadingComfortMode: undefined });
        render(<SettingsModal />);
        expect(screen.getByTestId('toggle-reading-comfort')).toHaveAttribute('aria-checked', 'false');
    });
});

describe('SettingsModal accessible names (Classroom Ecosystem V4 / R10)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        installStore();
    });

    // Regression, found by the browser spec's full-page axe scan of this dialog (no earlier flow had
    // ever opened Settings under axe): the model <select> had no accessible name at all — a critical
    // `select-name` violation — and the API-key input was named only by its `sk-...` placeholder.
    test('the two native form controls are named by their visible labels, not by a placeholder', () => {
        render(<SettingsModal />);

        const model = screen.getByRole('combobox');
        expect(model).toHaveAccessibleName('AI Model');
        expect(model).toHaveAccessibleDescription('Official DeepSeek models, sent directly to api.deepseek.com.');
        const label = screen.getByText('AI Model', { selector: 'label' });
        expect(label).toHaveAttribute('for', model.id);

        const key = screen.getByLabelText('DeepSeek Official API Key');
        expect(key).toHaveAttribute('type', 'password');
        expect(key).toHaveAccessibleDescription('Uses the official DeepSeek OpenAI-compatible endpoint.');
    });

    test('the Chinese desk names the same controls in Chinese', () => {
        installStore({ language: 'zh' });
        render(<SettingsModal />);

        expect(screen.getByRole('combobox')).toHaveAccessibleName('AI 模型');
        expect(screen.getByLabelText('DeepSeek 官方 API Key')).toHaveAttribute('type', 'password');
        expect(screen.getByRole('group', { name: '主题' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'API 服务' })).toBeInTheDocument();
    });

    // The Language, Theme, Narration and API Provider headings head groups of buttons, not a form
    // control, so they were <label> elements that labelled nothing. Each is now a named group.
    test('every group of buttons is a labelled group, and no <label> is left without a control', () => {
        render(<SettingsModal />);
        const dialog = screen.getByRole('dialog', { name: 'Settings' });

        expect(within(dialog).getByRole('group', { name: 'Language' })).toContainElement(screen.getByRole('button', { name: 'English' }));
        expect(within(dialog).getByRole('group', { name: 'Theme' })).toContainElement(screen.getByRole('button', { name: 'Dark' }));
        expect(within(dialog).getByRole('group', { name: 'Narration (TTS)' })).toContainElement(screen.getByRole('button', { name: 'Off' }));
        expect(within(dialog).getByRole('group', { name: 'API Provider' })).toContainElement(screen.getByRole('button', { name: 'OpenAI' }));

        // The Reading Comfort heading labels its switch through aria-labelledby; every other <label>
        // in the dialog must point at a real control through `for`, so none is left labelling nothing.
        const referencedByLabelledby = new Set(
            Array.from(dialog.querySelectorAll('[aria-labelledby]')).flatMap((node) => (node.getAttribute('aria-labelledby') ?? '').split(/\s+/))
        );
        expect(referencedByLabelledby.has(screen.getByText('Reading Comfort', { selector: 'label' }).id)).toBe(true);
        for (const label of Array.from(dialog.querySelectorAll('label'))) {
            const forId = label.getAttribute('for');
            const labelsControl = forId ? document.getElementById(forId) !== null : referencedByLabelledby.has(label.id);
            if (!labelsControl) throw new Error(`label "${label.textContent}" does not label any control`);
        }
    });
});
