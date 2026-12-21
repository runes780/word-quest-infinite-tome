
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
    AIProvider,
    getDefaultModelForProvider,
    isModelAvailableForProvider
} from '@/lib/ai/modelOptions';

export type Theme = 'light' | 'dark';
export type Language = 'en' | 'zh';

interface SettingsState {
    apiKey: string;
    apiProvider: AIProvider;
    model: string;
    language: Language;
    theme: Theme;
    soundEnabled: boolean;
    ttsEnabled: boolean;
    /**
     * Kid Focus Mode (儿童专注模式, Pedagogy V2 / P08): a calm learner desk that hides the
     * researcher/educator studio tools on the home screen. Purely presentational: it never
     * changes evidence, rewards, or the AI request boundary. Defaults to `false` so every
     * existing cold-start flow that expects the material composer keeps working.
     */
    learnerFocusMode: boolean;
    /**
     * Reading Comfort (舒适阅读模式, Classroom Ecosystem V4 / R08): roomier line, letter, and word
     * spacing for learners with dyslexia or visual fatigue. Applied as the `reading-comfort` class
     * on `<html>`. Purely presentational, like `learnerFocusMode`: it never changes evidence,
     * rewards, FSRS scheduling, or the AI request boundary. Defaults to `false`.
     */
    readingComfortMode: boolean;
    isSettingsOpen: boolean;
    setApiKey: (key: string) => void;
    setApiProvider: (provider: AIProvider) => void;
    setModel: (model: string) => void;
    setLanguage: (lang: Language) => void;
    setTheme: (theme: Theme) => void;
    setSoundEnabled: (enabled: boolean) => void;
    setTtsEnabled: (enabled: boolean) => void;
    setLearnerFocusMode: (enabled: boolean) => void;
    setReadingComfortMode: (enabled: boolean) => void;
    setSettingsOpen: (isOpen: boolean) => void;
}

type PersistedSettingsState = Pick<
    SettingsState,
    'apiKey' | 'apiProvider' | 'model' | 'language' | 'theme' | 'soundEnabled' | 'ttsEnabled' | 'learnerFocusMode' | 'readingComfortMode'
>;

// Apply theme to document
function applyTheme(theme: Theme) {
    if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', theme === 'dark');
    }
}

// Apply Reading Comfort to the document root (same class contract as the theme, so the CSS in
// globals.css can rely on `.reading-comfort` exactly like it relies on `.dark`).
export function applyReadingComfort(enabled: boolean) {
    if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('reading-comfort', enabled === true);
    }
}

export function detectPreferredLanguage(): Language {
    // Node 21+ exposes a global navigator during prerender whose language follows the build
    // machine locale; only a real browser preference may pick the UI language, so static
    // prerenders stay deterministic (English) instead of depending on where the build ran.
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'en';

    const browserLanguages = [
        ...(Array.isArray(navigator.languages) ? navigator.languages : []),
        navigator.language
    ].filter(Boolean);

    return browserLanguages.some((locale) => locale.toLowerCase().startsWith('zh'))
        ? 'zh'
        : 'en';
}

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            apiKey: '',
            apiProvider: 'deepseek',
            model: 'deepseek-v4-flash',
            language: detectPreferredLanguage(),
            theme: 'light',
            soundEnabled: true,
            ttsEnabled: false,
            learnerFocusMode: false,
            readingComfortMode: false,
            isSettingsOpen: false,
            setApiKey: (apiKey) => set({ apiKey }),
            setApiProvider: (apiProvider) => set((state) => ({
                apiProvider,
                apiKey: apiProvider === state.apiProvider ? state.apiKey : '',
                model: isModelAvailableForProvider(apiProvider, state.model)
                    ? state.model
                    : getDefaultModelForProvider(apiProvider)
            })),
            setModel: (model) => set({ model }),
            setLanguage: (language) => set({ language }),
            setTheme: (theme) => {
                applyTheme(theme);
                set({ theme });
            },
            setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
            setTtsEnabled: (ttsEnabled) => set({ ttsEnabled }),
            setLearnerFocusMode: (learnerFocusMode) => set({ learnerFocusMode: Boolean(learnerFocusMode) }),
            setReadingComfortMode: (readingComfortMode) => {
                const enabled = readingComfortMode === true;
                applyReadingComfort(enabled);
                set({ readingComfortMode: enabled });
            },
            setSettingsOpen: (isSettingsOpen) => set({ isSettingsOpen }),
        }),
        {
            name: 'word-quest-settings',
            version: 1,
            migrate: (persistedState): PersistedSettingsState => {
                const state = persistedState as Partial<PersistedSettingsState>;
                const apiProvider = state.apiProvider || 'deepseek';

                return {
                    apiKey: state.apiKey || '',
                    apiProvider,
                    model: state.model && isModelAvailableForProvider(apiProvider, state.model)
                        ? state.model
                        : getDefaultModelForProvider(apiProvider),
                    language: state.language || detectPreferredLanguage(),
                    theme: state.theme || 'light',
                    soundEnabled: state.soundEnabled ?? true,
                    ttsEnabled: state.ttsEnabled ?? false,
                    // Older saved settings predate the focus toggle; they resume on the full studio desk.
                    learnerFocusMode: state.learnerFocusMode === true,
                    // Same for Reading Comfort: an older saved profile keeps the default typography.
                    readingComfortMode: state.readingComfortMode === true
                };
            },
            partialize: (state) => ({
                apiKey: state.apiKey,
                apiProvider: state.apiProvider,
                model: state.model,
                language: state.language,
                theme: state.theme,
                soundEnabled: state.soundEnabled,
                ttsEnabled: state.ttsEnabled,
                learnerFocusMode: state.learnerFocusMode,
                readingComfortMode: state.readingComfortMode
            }),
            onRehydrateStorage: () => (state) => {
                // Apply saved theme on hydration
                if (state?.theme) {
                    applyTheme(state.theme);
                }
                // ... and the saved reading comfort, so the first paint already has the right typography.
                applyReadingComfort(state?.readingComfortMode === true);
            },
        }
    )
);
