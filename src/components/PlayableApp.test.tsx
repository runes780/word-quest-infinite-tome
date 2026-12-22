import { render, screen } from '@testing-library/react';
import { PlayableApp } from './PlayableApp';

const mockSetSettingsOpen = jest.fn();
const mockHydrateLearningRun = jest.fn();
let mockQuestions: Array<{ id: number }> = [];

jest.mock('@/store/gameStore', () => ({
    useGameStore: () => ({
        questions: mockQuestions,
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
        mockQuestions = [];
        window.scrollTo = jest.fn();
    });

    test('does not block first use with API settings when no key exists', () => {
        render(<PlayableApp />);

        expect(screen.getByText('Offline-first learning entry')).toBeInTheDocument();
        expect(mockSetSettingsOpen).not.toHaveBeenCalled();
        expect(mockHydrateLearningRun).toHaveBeenCalled();
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'auto' });
    });

    test('scrolls to the top when the screen changes, but never when a session queue merely grows (P08)', () => {
        mockQuestions = [];
        const view = render(<PlayableApp />);
        expect(window.scrollTo).toHaveBeenCalledTimes(1);

        // A session starts: begin from the top.
        window.scrollTo.mockClear();
        mockQuestions = [{ id: 101 }];
        view.rerender(<PlayableApp />);
        expect(window.scrollTo).toHaveBeenCalledTimes(1);

        // An immediate repair, then a Twin Verification Check, are inserted right after an answer:
        // the feedback drawer the learner is reading must stay where it is.
        window.scrollTo.mockClear();
        mockQuestions = [{ id: 101 }, { id: 1_000_101 }];
        view.rerender(<PlayableApp />);
        expect(window.scrollTo).not.toHaveBeenCalled();
        mockQuestions = [{ id: 101 }, { id: 1_000_101 }, { id: 2_000_101 }];
        view.rerender(<PlayableApp />);
        expect(window.scrollTo).not.toHaveBeenCalled();

        // A different session, and the return to the home desk, both start from the top again.
        window.scrollTo.mockClear();
        mockQuestions = [{ id: 202 }];
        view.rerender(<PlayableApp />);
        expect(window.scrollTo).toHaveBeenCalledTimes(1);
        window.scrollTo.mockClear();
        mockQuestions = [];
        view.rerender(<PlayableApp />);
        expect(window.scrollTo).toHaveBeenCalledTimes(1);

        // Replaying the very same first item after a visit home is still a fresh screen.
        window.scrollTo.mockClear();
        mockQuestions = [{ id: 101 }];
        view.rerender(<PlayableApp />);
        expect(window.scrollTo).toHaveBeenCalledTimes(1);
    });

    test('renders the calm Infinite Tome shell and compacts the header during active sessions', () => {
        mockQuestions = [];
        const view = render(<PlayableApp />);

        expect(screen.getByTestId('app-header')).toHaveAttribute('data-compact', 'false');
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Word Quest\s*·\s*Infinite Tome/);
        expect(screen.getByText(/Storybook English Studio/i)).toBeInTheDocument();
        expect(screen.getByTestId('app-footer')).toHaveTextContent(/Local-first/i);
        expect(screen.queryByText(/Neural Link/i)).not.toBeInTheDocument();

        mockQuestions = [{ id: 101 }];
        view.rerender(<PlayableApp />);
        expect(screen.getByTestId('app-header')).toHaveAttribute('data-compact', 'true');
        expect(screen.queryByText(/Storybook English Studio/i)).not.toBeInTheDocument();
    });
});
