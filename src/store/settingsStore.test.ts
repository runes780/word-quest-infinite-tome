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
});
