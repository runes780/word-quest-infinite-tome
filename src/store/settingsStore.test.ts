import { useSettingsStore } from './settingsStore';

describe('settings store defaults', () => {
    const originalLanguages = navigator.languages;
    const originalLanguage = navigator.language;

    afterEach(() => {
        Object.defineProperty(navigator, 'languages', {
            configurable: true,
            value: originalLanguages
        });
        Object.defineProperty(navigator, 'language', {
            configurable: true,
            value: originalLanguage
        });
    });

    test('uses official DeepSeek V4 Flash by default', () => {
        const state = useSettingsStore.getState();

        expect(state.apiProvider).toBe('deepseek');
        expect(state.model).toBe('deepseek-v4-flash');
    });

    test('starts on the full studio desk (Kid Focus Mode off) and persists the toggle with language and theme', () => {
        expect(useSettingsStore.getState().learnerFocusMode).toBe(false);

        useSettingsStore.getState().setLearnerFocusMode(true);

        expect(useSettingsStore.getState().learnerFocusMode).toBe(true);

        const partialize = useSettingsStore.persist.getOptions().partialize;
        expect(typeof partialize).toBe('function');
        const persisted = partialize?.(useSettingsStore.getState()) as Record<string, unknown>;
        expect(persisted.learnerFocusMode).toBe(true);
        expect(persisted.language).toBeDefined();
        expect(persisted.theme).toBeDefined();

        useSettingsStore.getState().setLearnerFocusMode(false);
        expect(useSettingsStore.getState().learnerFocusMode).toBe(false);
    });

    test('migrates settings saved before Kid Focus Mode existed back to the full studio desk', () => {
        const migrate = useSettingsStore.persist.getOptions().migrate;

        const migrated = migrate?.({
            apiKey: '',
            apiProvider: 'deepseek',
            model: 'deepseek-v4-flash',
            language: 'en',
            theme: 'light',
            soundEnabled: true,
            ttsEnabled: false
        }, 0) as { learnerFocusMode: boolean };

        expect(migrated.learnerFocusMode).toBe(false);
    });

    test('the focus toggle never touches the UI language or the theme', () => {
        useSettingsStore.setState({ language: 'zh', theme: 'dark', learnerFocusMode: false });

        useSettingsStore.getState().setLearnerFocusMode(true);

        expect(useSettingsStore.getState()).toEqual(expect.objectContaining({
            language: 'zh',
            theme: 'dark',
            learnerFocusMode: true
        }));

        useSettingsStore.setState({ language: 'en', theme: 'light', learnerFocusMode: false });
    });

    test('clears the previous provider credential when switching to OpenAI', () => {
        useSettingsStore.setState({
            apiKey: 'synthetic-deepseek-key',
            apiProvider: 'deepseek',
            model: 'deepseek-v4-flash'
        });

        useSettingsStore.getState().setApiProvider('openai');

        expect(useSettingsStore.getState()).toEqual(expect.objectContaining({
            apiKey: '',
            apiProvider: 'openai',
            model: 'gpt-5.6-luna'
        }));
    });

    test('migrates older settings without a provider to official DeepSeek', () => {
        const migrate = useSettingsStore.persist.getOptions().migrate;
        expect(typeof migrate).toBe('function');

        const migrated = migrate?.({
            apiKey: 'old-key',
            model: 'meta-llama/llama-3-8b-instruct:free',
            language: 'zh',
            theme: 'light',
            soundEnabled: true,
            ttsEnabled: false
        }, 0) as {
            apiProvider: string;
            model: string;
        };

        expect(migrated.apiProvider).toBe('deepseek');
        expect(migrated.model).toBe('deepseek-v4-flash');
    });

    test('defaults missing language settings from the browser locale', () => {
        Object.defineProperty(navigator, 'languages', {
            configurable: true,
            value: ['zh-CN', 'en-US']
        });
        Object.defineProperty(navigator, 'language', {
            configurable: true,
            value: 'zh-CN'
        });

        const migrate = useSettingsStore.persist.getOptions().migrate;
        const migrated = migrate?.({
            apiKey: '',
            apiProvider: 'deepseek',
            model: 'deepseek-v4-flash',
            theme: 'light',
            soundEnabled: true,
            ttsEnabled: false
        }, 0) as {
            language: string;
        };

        expect(migrated.language).toBe('zh');
    });
describe('settings store: Reading Comfort mode (R08)', () => {
    const root = () => document.documentElement;

    afterEach(() => {
        root().classList.remove('reading-comfort');
        useSettingsStore.setState({ readingComfortMode: false });
    });

    test('is off by default and purely presentational: switching it touches nothing else in the store', () => {
        expect(useSettingsStore.getState().readingComfortMode).toBe(false);

        useSettingsStore.setState({ language: 'zh', theme: 'dark', soundEnabled: false, ttsEnabled: true, learnerFocusMode: true });
        const before = useSettingsStore.getState();

        useSettingsStore.getState().setReadingComfortMode(true);

        expect(useSettingsStore.getState()).toEqual(expect.objectContaining({
            readingComfortMode: true,
            language: before.language,
            theme: before.theme,
            soundEnabled: before.soundEnabled,
            ttsEnabled: before.ttsEnabled,
            learnerFocusMode: before.learnerFocusMode,
            apiKey: before.apiKey,
            model: before.model
        }));

        useSettingsStore.setState({ language: 'en', theme: 'light', soundEnabled: true, ttsEnabled: false, learnerFocusMode: false });
    });

    test('applies the reading-comfort class to <html> on toggle, in both directions, and leaves the theme class alone', () => {
        expect(root().classList.contains('reading-comfort')).toBe(false);

        useSettingsStore.getState().setReadingComfortMode(true);
        expect(root().classList.contains('reading-comfort')).toBe(true);

        useSettingsStore.getState().setReadingComfortMode(false);
        expect(root().classList.contains('reading-comfort')).toBe(false);
    });

    test('coexists with the dark theme class on the same root element', () => {
        useSettingsStore.getState().setTheme('dark');
        useSettingsStore.getState().setReadingComfortMode(true);

        expect(root().classList.contains('dark')).toBe(true);
        expect(root().classList.contains('reading-comfort')).toBe(true);

        useSettingsStore.getState().setTheme('light');
        expect(root().classList.contains('dark')).toBe(false);
        expect(root().classList.contains('reading-comfort')).toBe(true);
    });

    test('only a strict `true` switches it on', () => {
        useSettingsStore.getState().setReadingComfortMode(true as unknown as boolean);
        expect(useSettingsStore.getState().readingComfortMode).toBe(true);

        (useSettingsStore.getState().setReadingComfortMode as (value: unknown) => void)('yes');
        expect(useSettingsStore.getState().readingComfortMode).toBe(false);
        expect(root().classList.contains('reading-comfort')).toBe(false);
    });

    test('persists alongside learnerFocusMode, language, and theme', () => {
        const partialize = useSettingsStore.persist.getOptions().partialize;
        expect(typeof partialize).toBe('function');

        useSettingsStore.getState().setReadingComfortMode(true);
        const persisted = partialize?.(useSettingsStore.getState()) as Record<string, unknown>;
        expect(persisted.readingComfortMode).toBe(true);
        expect(persisted.learnerFocusMode).toBeDefined();
        expect(persisted.language).toBeDefined();
        expect(persisted.theme).toBeDefined();
        // The open/closed flag of the modal is never persisted.
        expect(persisted.isSettingsOpen).toBeUndefined();
    });

    test('migrates settings saved before Reading Comfort existed back to the default typography', () => {
        const migrate = useSettingsStore.persist.getOptions().migrate;

        const migrated = migrate?.({
            apiKey: '',
            apiProvider: 'deepseek',
            model: 'deepseek-v4-flash',
            language: 'en',
            theme: 'light',
            soundEnabled: true,
            ttsEnabled: false,
            learnerFocusMode: true
        }, 0) as { readingComfortMode: boolean; learnerFocusMode: boolean };

        expect(migrated.readingComfortMode).toBe(false);
        expect(migrated.learnerFocusMode).toBe(true);

        const restored = migrate?.({
            apiKey: '', apiProvider: 'deepseek', model: 'deepseek-v4-flash', language: 'en', theme: 'dark',
            soundEnabled: true, ttsEnabled: false, learnerFocusMode: false, readingComfortMode: true
        }, 0) as { readingComfortMode: boolean };
        expect(restored.readingComfortMode).toBe(true);
    });

    test('applies the saved reading comfort on hydration, exactly like the saved theme', () => {
        const onRehydrateStorage = useSettingsStore.persist.getOptions().onRehydrateStorage;
        expect(typeof onRehydrateStorage).toBe('function');

        const afterHydration = onRehydrateStorage!();
        root().classList.remove('dark', 'reading-comfort');
        afterHydration({ theme: 'dark', readingComfortMode: true } as never, undefined);

        expect(root().classList.contains('dark')).toBe(true);
        expect(root().classList.contains('reading-comfort')).toBe(true);

        // A profile that never heard of Reading Comfort hydrates without the class.
        root().classList.remove('reading-comfort');
        afterHydration({ theme: 'light', readingComfortMode: undefined } as never, undefined);
        expect(root().classList.contains('dark')).toBe(false);
        expect(root().classList.contains('reading-comfort')).toBe(false);

        // No stored state at all (first visit) must not throw and must not switch it on.
        expect(() => afterHydration(undefined, undefined)).not.toThrow();
        expect(root().classList.contains('reading-comfort')).toBe(false);
    });
});
});
