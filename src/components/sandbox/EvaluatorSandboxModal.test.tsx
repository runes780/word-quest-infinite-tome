import 'fake-indexeddb/auto';
if (typeof globalThis.structuredClone !== 'function') {
    globalThis.structuredClone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
}
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
    EvaluatorSandboxBanner,
    EvaluatorSandboxModal,
    EvaluatorSandboxTrigger
} from './EvaluatorSandboxModal';
import {
    SANDBOX_SEAT_ID,
    SYNTHETIC_DEMO_STAMP_EN,
    SYNTHETIC_DEMO_STAMP_ZH,
    applySandboxPersona,
    clearActiveSandboxState,
    getActiveSandboxState
} from '@/lib/data/evaluatorSandbox';
import { DEFAULT_SEAT_ID, getActiveSeatId } from '@/lib/offline/seatProfiles';
import { resetActiveSeatData, switchActiveSeat } from '@/db/db';

describe('EvaluatorSandboxModal & Banner (Open Pedagogy V5 / S03)', () => {
    beforeEach(async () => {
        window.localStorage.clear();
        clearActiveSandboxState();
        await switchActiveSeat(DEFAULT_SEAT_ID);
        await resetActiveSeatData();
    });

    afterEach(async () => {
        cleanup();
        clearActiveSandboxState();
        await switchActiveSeat(SANDBOX_SEAT_ID);
        await resetActiveSeatData();
        await switchActiveSeat(DEFAULT_SEAT_ID);
    });

    test('renders all 3 personas in English and Chinese with >=44px controls and synthetic stamp', () => {
        const { rerender } = render(
            <EvaluatorSandboxModal open language="en" onClose={jest.fn()} />
        );

        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveTextContent(SYNTHETIC_DEMO_STAMP_EN);
        expect(screen.getByTestId('sandbox-persona-day-1-fresh')).toBeInTheDocument();
        expect(screen.getByTestId('sandbox-persona-day-8-gold-echo')).toBeInTheDocument();
        expect(screen.getByTestId('sandbox-persona-classroom-12-cohort')).toBeInTheDocument();

        for (const testId of [
            'sandbox-load-day-1-fresh',
            'sandbox-load-day-8-gold-echo',
            'sandbox-load-classroom-12-cohort',
            'sandbox-exit-btn'
        ]) {
            expect(screen.getByTestId(testId)).toHaveClass('min-h-[44px]');
        }

        rerender(<EvaluatorSandboxModal open language="zh" onClose={jest.fn()} />);
        expect(screen.getByRole('dialog')).toHaveTextContent(SYNTHETIC_DEMO_STAMP_ZH);
        expect(screen.getByRole('dialog')).toHaveTextContent('60 秒合成评测沙箱');
    });

    test('loads a persona onto seat-turtle, reports live status, and exits cleanly back to Default Desk', async () => {
        render(<EvaluatorSandboxModal open language="en" onClose={jest.fn()} />);

        fireEvent.click(screen.getByTestId('sandbox-load-day-8-gold-echo'));

        await waitFor(() => {
            expect(screen.getByTestId('sandbox-status')).toHaveTextContent('Turtle Seat');
        });
        expect(getActiveSeatId()).toBe(SANDBOX_SEAT_ID);
        expect(getActiveSandboxState()?.personaId).toBe('day-8-gold-echo');
        expect(screen.getByTestId('sandbox-jump-digest')).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('sandbox-exit-btn'));

        await waitFor(() => {
            expect(screen.getByTestId('sandbox-status')).toHaveTextContent('Default Desk');
        });
        expect(getActiveSeatId()).toBe(DEFAULT_SEAT_ID);
        expect(getActiveSandboxState()).toBeNull();
    });

    test('closes on Escape key and renders active banner only while sandbox is active', async () => {
        const onClose = jest.fn();
        render(
            <>
                <EvaluatorSandboxTrigger language="en" onOpen={jest.fn()} />
                <EvaluatorSandboxBanner language="en" onOpenSandbox={jest.fn()} />
                <EvaluatorSandboxModal open language="en" onClose={onClose} />
            </>
        );

        expect(screen.queryByTestId('sandbox-active-banner')).not.toBeInTheDocument();
        expect(screen.getByTestId('open-evaluator-sandbox')).toHaveClass('min-h-[44px]');

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        await act(async () => {
            await applySandboxPersona('classroom-12-cohort');
        });
        await waitFor(() => {
            expect(screen.getByTestId('sandbox-active-banner')).toHaveTextContent(SYNTHETIC_DEMO_STAMP_EN);
        });
    });
});
