import { render, screen } from '@testing-library/react';
import { PlayableApp } from './PlayableApp';

const mockSetSettingsOpen = jest.fn();
const mockHydrateLearningRun = jest.fn();

jest.mock('@/store/gameStore', () => ({
    useGameStore: () => ({
        questions: [],
        activeLearningRun: null,
        learningRunHydrated: true,
        hydrateLearningRun: mockHydrateLearningRun
    })
}));

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({
        apiKey: '',
        language: 'en',
        setSettingsOpen: mockSetSettingsOpen
    })
}));

jest.mock('@/components/InputSection', () => ({
    InputSection: () => <div>Offline-first learning entry</div>
}));

jest.mock('@/components/BattleInterface', () => ({ BattleInterface: () => null }));
jest.mock('@/components/MistakeNotebook', () => ({ MistakeNotebook: () => null }));
jest.mock('@/components/ParentDashboard', () => ({ ParentDashboard: () => null }));
jest.mock('@/components/SettingsModal', () => ({ SettingsModal: () => null }));

describe('PlayableApp onboarding', () => {
    beforeEach(() => {
        mockSetSettingsOpen.mockClear();
        window.scrollTo = jest.fn();
    });

    test('does not block first use with API settings when no key exists', () => {
        render(<PlayableApp />);

        expect(screen.getByText('Offline-first learning entry')).toBeInTheDocument();
        expect(mockSetSettingsOpen).not.toHaveBeenCalled();
        expect(mockHydrateLearningRun).toHaveBeenCalled();
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'auto' });
    });
});
