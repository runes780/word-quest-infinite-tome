import { fireEvent, render, screen } from '@testing-library/react';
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
