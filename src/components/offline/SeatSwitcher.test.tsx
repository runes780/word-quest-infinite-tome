import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { SeatSwitcher, SeatSwitcherModal, SEAT_SWITCHER_COPY, SEAT_SWITCHER_TONE } from './SeatSwitcher';
import { getSeatProfile, setActiveSeatId, writeStoredSeatId, type LocalSeatId } from '@/lib/offline/seatProfiles';
import { SEAT_CHANGED_EVENT } from '@/db/db';

/**
 * Seat Switcher · Classroom Ecosystem V4 / R04.
 *
 * The Dexie layer (`switchActiveSeat`, `resetActiveSeatData`) has its own suite against
 * `fake-indexeddb` (`src/db/seatIsolation.test.ts`); here it is mocked so the dialog's own contract can
 * be asserted exactly: which seat functions are called in which order, that the in-memory game is
 * reset first (while the previous seat is still active), the explicit confirmation step before a
 * reset, the calm status after it, and the V3/V4 accessibility contract (dialog semantics, Escape,
 * focus return, Tab trap, 44px controls, reduced motion, bilingual copy).
 */

const switchActiveSeat = jest.fn();
const resetActiveSeatData = jest.fn();
const resetGame = jest.fn();

jest.mock('@/db/db', () => ({
    switchActiveSeat: (...args: unknown[]) => switchActiveSeat(...args),
    resetActiveSeatData: (...args: unknown[]) => resetActiveSeatData(...args),
    SEAT_CHANGED_EVENT: 'wordquest:seat-changed',
    LEARNING_EVIDENCE_UPDATED_EVENT: 'wordquest:learning-evidence-updated'
}));

jest.mock('@/store/gameStore', () => {
    const useGameStore = () => ({});
    (useGameStore as unknown as { getState: () => unknown }).getState = () => ({ resetGame });
    return { useGameStore };
});

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn(() => false)
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

/** Mirrors the real `switchActiveSeat`: moves the registry mirror, persists, announces. */
function installSwitchMock() {
    switchActiveSeat.mockImplementation(async (seatId: LocalSeatId) => {
        setActiveSeatId(seatId);
        writeStoredSeatId(seatId);
        window.dispatchEvent(new CustomEvent(SEAT_CHANGED_EVENT, { detail: { seatId } }));
        return getSeatProfile(seatId);
    });
}

const renderSwitcher = (language: 'en' | 'zh' = 'en', reloadDesk = jest.fn()) => ({
    reloadDesk,
    view: render(<SeatSwitcher language={language} reloadDesk={reloadDesk} />)
});

const openPicker = async (language: 'en' | 'zh' = 'en') => {
    const rendered = renderSwitcher(language);
    const trigger = screen.getByTestId('seat-switcher-trigger');
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog');
    return { ...rendered, trigger, dialog };
};

const isAtLeast44px = (element: HTMLElement): boolean => {
    const classes = element.getAttribute('class')?.split(/\s+/) ?? [];
    return classes.includes('min-h-[44px]') || classes.includes('min-h-11');
};

beforeEach(() => {
    localStorage.clear();
    setActiveSeatId('seat-default');
    jest.clearAllMocks();
    (useReducedMotion as jest.Mock).mockReturnValue(false);
    installSwitchMock();
    resetActiveSeatData.mockResolvedValue(undefined);
});

afterEach(() => {
    jest.restoreAllMocks();
});

// --- WCAG contrast helpers (same model as OfflineStatusBadge.test.tsx) ------------------------------------

type Rgb = [number, number, number];
const hex = (value: string): Rgb => {
    const n = parseInt(value.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const luminance = ([r, g, b]: Rgb): number => {
    const [lr, lg, lb] = [r, g, b].map((channel) => {
        const s = channel / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};
const contrast = (a: Rgb, b: Rgb): number => {
    const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
};
const tint = (color: Rgb, alpha: number, base: Rgb): Rgb =>
    color.map((channel, index) => Math.round(channel * alpha + base[index] * (1 - alpha))) as Rgb;

const PALETTE = {
    'slate-100': '#f1f5f9', 'slate-800': '#1e293b', 'slate-500': '#64748b', 'slate-200': '#e2e8f0',
    'sky-50': '#f0f9ff', 'sky-900': '#082f49', 'sky-500': '#0ea5e9', 'sky-200': '#bae6fd',
    'red-50': '#fef2f2', 'red-900': '#7f1d1d', 'red-500': '#ef4444', 'red-200': '#fecaca',
    'emerald-50': '#ecfdf5', 'emerald-900': '#064e3b', 'emerald-500': '#10b981', 'emerald-200': '#a7f3d0'
} as const;
type PaletteColor = keyof typeof PALETTE;
/** `--card: 222 47% 14%` from `globals.css` (the dialog surface in the dark theme). */
const DARK_CARD: Rgb = hex('#131c30');

const TONE_CONTRACT: Record<keyof typeof SEAT_SWITCHER_TONE, { light: [PaletteColor, PaletteColor]; dark: [PaletteColor, PaletteColor]; classes: string[] }> = {
    pill: { light: ['slate-800', 'slate-100'], dark: ['slate-200', 'slate-500'], classes: ['bg-slate-100', 'text-slate-800', 'dark:bg-slate-500/15', 'dark:text-slate-200'] },
    privacy: { light: ['sky-900', 'sky-50'], dark: ['sky-200', 'sky-500'], classes: ['bg-sky-50', 'text-sky-900', 'dark:bg-sky-500/15', 'dark:text-sky-200'] },
    confirm: { light: ['red-900', 'red-50'], dark: ['red-200', 'red-500'], classes: ['bg-red-50', 'text-red-900', 'dark:bg-red-500/15', 'dark:text-red-200'] },
    done: { light: ['emerald-900', 'emerald-50'], dark: ['emerald-200', 'emerald-500'], classes: ['bg-emerald-50', 'text-emerald-900', 'dark:bg-emerald-500/15', 'dark:text-emerald-200'] }
};

// --- tests -------------------------------------------------------------------------------------------------

describe('SeatSwitcher desk pill', () => {
    test('names the active seat with its glyph and the English label, and announces itself as a dialog trigger', () => {
        renderSwitcher('en');

        const trigger = screen.getByTestId('seat-switcher-trigger');
        expect(trigger).toHaveAttribute('data-seat', 'seat-default');
        expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(trigger).toHaveTextContent('📖 Default Desk');
        const label = trigger.querySelector('[lang="en"]');
        expect(label).toHaveTextContent('Default Desk');
        expect(label).toHaveClass('font-bold');
        // The glyph is decoration only; the hint is screen-reader-only and names the control's purpose.
        expect(trigger.querySelector('[aria-hidden="true"]')).toHaveTextContent('📖');
        expect(trigger).toHaveAccessibleName('Default Desk · Switch learning seat');
        expect(trigger).toHaveAccessibleDescription('Default Desk · 默认书桌');
        expect(trigger).toHaveAttribute('title', 'Default Desk · 默认书桌');
        expect(isAtLeast44px(trigger)).toBe(true);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    test('shows the Chinese label on the Chinese desk and keeps the seat the registry last saw', () => {
        setActiveSeatId('seat-owl');
        renderSwitcher('zh');

        const trigger = screen.getByTestId('seat-switcher-trigger');
        expect(trigger).toHaveAttribute('data-seat', 'seat-owl');
        expect(trigger).toHaveTextContent('🦉 猫头鹰席位');
        expect(trigger.querySelector('[lang="zh-CN"]')).toHaveTextContent('猫头鹰席位');
        expect(trigger).toHaveAttribute('title', '猫头鹰席位 · Owl Seat');
        expect(trigger).toHaveAccessibleName('猫头鹰席位 · 切换学习席位');
    });

    test('follows a seat change announced anywhere in the tab', () => {
        renderSwitcher('en');
        const trigger = screen.getByTestId('seat-switcher-trigger');
        expect(trigger).toHaveTextContent('Default Desk');

        act(() => {
            setActiveSeatId('seat-fox');
            window.dispatchEvent(new CustomEvent(SEAT_CHANGED_EVENT, { detail: { seatId: 'seat-fox' } }));
        });

        expect(trigger).toHaveAttribute('data-seat', 'seat-fox');
        expect(trigger).toHaveTextContent('🦊 Fox Seat');
    });

    test('a malformed seat-changed announcement falls back to the default desk instead of crashing', () => {
        renderSwitcher('en');
        act(() => {
            window.dispatchEvent(new CustomEvent(SEAT_CHANGED_EVENT, { detail: { seatId: 'Bella' } }));
        });
        expect(screen.getByTestId('seat-switcher-trigger')).toHaveAttribute('data-seat', 'seat-default');
    });

    test('never contains a free-text field: a seat is chosen, never typed', () => {
        const { dialog } = openPickerSync();
        expect(dialog.querySelector('input, textarea, select, [contenteditable="true"]')).toBeNull();
    });
});

/** Synchronous variant for tests that only inspect the open dialog's DOM. */
function openPickerSync() {
    renderSwitcher('en');
    fireEvent.click(screen.getByTestId('seat-switcher-trigger'));
    const dialog = screen.getByRole('dialog');
    return { dialog };
}

describe('SeatSwitcherModal: opening and closing', () => {
    test('opens a labelled modal dialog, moves focus into it and marks the trigger expanded', async () => {
        const { trigger, dialog } = await openPicker('en');

        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('data-testid', 'seat-switcher-dialog');
        const title = document.getElementById(dialog.getAttribute('aria-labelledby') ?? '');
        expect(title?.tagName).toBe('H2');
        expect(title).toHaveTextContent(SEAT_SWITCHER_COPY.en.title);
        const subtitle = document.getElementById(dialog.getAttribute('aria-describedby') ?? '');
        expect(subtitle).toHaveTextContent(SEAT_SWITCHER_COPY.en.subtitle);
        expect(dialog).toHaveAttribute('lang', 'en');
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await waitFor(() => expect(dialog).toHaveFocus());
        expect(document.activeElement).toBe(dialog);
    });

    test('closes from the header button, returns focus to the pill, and restarts nothing', async () => {
        const { trigger, reloadDesk } = await openPicker('en');

        fireEvent.click(screen.getByTestId('seat-switcher-close'));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(trigger).toHaveFocus();
        expect(reloadDesk).not.toHaveBeenCalled();
        expect(switchActiveSeat).not.toHaveBeenCalled();
        expect(resetActiveSeatData).not.toHaveBeenCalled();
        expect(resetGame).not.toHaveBeenCalled();
    });

    test('closes from the backdrop but not from a click inside the dialog', async () => {
        const { dialog } = await openPicker('en');

        fireEvent.click(dialog);
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('seat-switcher-backdrop'));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    test('Escape closes the picker from anywhere inside it and hands focus back', async () => {
        const { trigger } = await openPicker('en');

        fireEvent.keyDown(window, { key: 'Escape' });

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(trigger).toHaveFocus();
    });

    test('Tab cycles inside the dialog and never escapes to the page behind it', async () => {
        const { trigger, dialog } = await openPicker('en');
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled])'));
        expect(focusable.length).toBeGreaterThan(6);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        expect(first).toBe(screen.getByTestId('seat-switcher-close'));
        expect(last).toBe(screen.getByTestId('seat-reset-trigger'));

        last.focus();
        fireEvent.keyDown(dialog, { key: 'Tab' });
        expect(first).toHaveFocus();

        first.focus();
        fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
        expect(last).toHaveFocus();

        expect(trigger).not.toHaveFocus();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    test('every control inside the dialog is at least 44 px tall', async () => {
        const { dialog } = await openPicker('en');
        for (const control of Array.from(dialog.querySelectorAll<HTMLElement>('button'))) {
            expect(isAtLeast44px(control)).toBe(true);
        }
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        for (const control of Array.from(dialog.querySelectorAll<HTMLElement>('button'))) {
            expect(isAtLeast44px(control)).toBe(true);
        }
    });

    test('honours prefers-reduced-motion on the dialog', async () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        const { dialog } = await openPicker('en');
        expect(dialog).toHaveAttribute('data-reduced-motion', 'true');
    });

    test('dialog and pill stay inside a 375 px viewport: shrinkable, breakable, capped width', async () => {
        const { trigger, dialog } = await openPicker('zh');
        for (const token of ['inline-flex', 'max-w-full', 'min-w-0']) expect(trigger).toHaveClass(token);
        for (const token of ['w-full', 'min-w-0', 'max-w-md', 'overflow-hidden']) expect(dialog).toHaveClass(token);
        for (const node of Array.from(dialog.querySelectorAll<HTMLElement>('[lang]'))) {
            expect(node.className).toMatch(/break-words|overflow-wrap:anywhere/);
        }
    });
});

describe('SeatSwitcherModal: privacy banner and seat grid', () => {
    test('tells the truth about anonymity and separation in plain English', async () => {
        const { dialog } = await openPicker('en');
        const banner = within(dialog).getByTestId('seat-privacy-banner');
        expect(banner).toHaveTextContent(SEAT_SWITCHER_COPY.en.privacy);
        expect(banner).toHaveAttribute('lang', 'en');
        expect(banner).toHaveTextContent(/No real student names are ever stored/i);
        expect(banner).toHaveTextContent(/Memory Echoes, FSRS cards, Story Codex seals, and Mistake Casebook completely separate/i);
        expect(banner).toHaveTextContent(/shared classroom tablets or siblings/i);
        expect(within(dialog).getByText(SEAT_SWITCHER_COPY.en.footerNote)).toHaveAttribute('lang', 'en');
    });

    test('and in Chinese, with every text node carrying its language', async () => {
        const { dialog } = await openPicker('zh');
        const banner = within(dialog).getByTestId('seat-privacy-banner');
        expect(banner).toHaveTextContent(SEAT_SWITCHER_COPY.zh.privacy);
        expect(banner).toHaveAttribute('lang', 'zh-CN');
        expect(within(dialog).getByRole('heading', { level: 2 })).toHaveTextContent('现在是谁在使用这台设备？');
        expect(within(dialog).getByTestId('select-seat-seat-owl')).toHaveTextContent('猫头鹰席位');
        expect(within(dialog).getByTestId('seat-reset-trigger')).toHaveTextContent('清空此席位');
        for (const node of Array.from(dialog.querySelectorAll<HTMLElement>('[lang]'))) {
            expect(node).toHaveAttribute('lang', 'zh-CN');
        }
    });

    test('shows all six seats with the active one pressed and tagged', async () => {
        const { dialog } = await openPicker('en');
        // The spec's testid template is `select-seat-${seat.id}`, and ids already start with `seat-`
        // (`select-seat-seat-owl`), which keeps ids and testids derived from one value only.
        const expected: ReadonlyArray<readonly [string, string, string, string]> = [
            ['seat-default', 'A', '📖', 'Default Desk'],
            ['seat-owl', 'B', '🦉', 'Owl Seat'],
            ['seat-fox', 'C', '🦊', 'Fox Seat'],
            ['seat-otter', 'D', '🦦', 'Otter Seat'],
            ['seat-robin', 'E', '🐦', 'Robin Seat'],
            ['seat-turtle', 'F', '🐢', 'Turtle Seat']
        ];
        expect(within(dialog).getAllByTestId(/^select-seat-/)).toHaveLength(6);
        for (const [id, badge, glyph, label] of expected) {
            const seat = within(dialog).getByTestId(`select-seat-${id}`);
            expect(seat).toHaveAttribute('data-testid', `select-seat-${id}`);
            expect(seat).toHaveAttribute('aria-pressed', id === 'seat-default' ? 'true' : 'false');
            // The name is the visible text: the active seat's tag is part of what is shown, so it is part of the name.
            expect(seat).toHaveAccessibleName(id === 'seat-default' ? `${label} Current seat` : label);
            expect(seat).toHaveTextContent(glyph);
            expect(seat).toHaveTextContent(label);
            expect(seat).toHaveTextContent(`Seat ${badge}`);
        }
        expect(within(dialog).getByTestId('active-seat-tag-seat-default')).toHaveTextContent('Current seat');
        expect(within(dialog).queryByTestId('active-seat-tag-seat-owl')).toBeNull();
    });

    // Regression (Classroom Ecosystem V4 / R10, found by the browser spec's full-page axe scan): every
    // seat button carried `aria-label="<label>"` while its visible text also showed the glyph and the
    // `Seat B` badge line, so the visible text was not contained in the accessible name — a serious
    // `label-content-name-mismatch` (WCAG 2.5.3). A button named by its own content can never drift.
    test('a seat button is named by its visible text, so a voice-control user can say what they see (WCAG 2.5.3)', async () => {
        const { dialog } = await openPicker('en');
        const seats = within(dialog).getAllByTestId(/^select-seat-/);
        expect(seats).toHaveLength(6);
        for (const seat of seats) {
            expect(seat).not.toHaveAttribute('aria-label');
            const shown = Array.from(seat.querySelectorAll<HTMLElement>(':scope > span:not([aria-hidden="true"])'))
                .map((node) => (node.textContent ?? '').trim())
                .filter(Boolean)
                .join(' ');
            expect(shown.length).toBeGreaterThan(0);
            expect(seat).toHaveAccessibleName(shown);
        }
        expect(within(dialog).getByTestId('select-seat-seat-default')).toHaveAccessibleName('Default Desk Current seat');
        expect(within(dialog).getByTestId('select-seat-seat-owl')).toHaveAccessibleName('Owl Seat');
        expect(within(dialog).getByTestId('select-seat-seat-owl')).not.toHaveAccessibleName(/Seat B|🦉/);
        // Still one toggle per seat, with its pressed state spoken, and still queryable by name.
        expect(within(dialog).getByRole('button', { name: 'Owl Seat' })).toHaveAttribute('aria-pressed', 'false');
        expect(within(dialog).getByRole('button', { name: 'Default Desk Current seat' })).toHaveAttribute('aria-pressed', 'true');
    });

    test('and in Chinese the seat name follows the visible Chinese text', async () => {
        const { dialog } = await openPicker('zh');
        for (const seat of within(dialog).getAllByTestId(/^select-seat-/)) {
            expect(seat).not.toHaveAttribute('aria-label');
        }
        expect(within(dialog).getByTestId('select-seat-seat-default')).toHaveAccessibleName('默认书桌 当前席位');
        expect(within(dialog).getByTestId('select-seat-seat-owl')).toHaveAccessibleName('猫头鹰席位');
    });
});

describe('SeatSwitcherModal: switching seats', () => {
    test('resetting the in-memory game comes first, then the hand-off, then a desk restart', async () => {
        const { trigger, reloadDesk } = await openPicker('en');

        fireEvent.click(screen.getByTestId('select-seat-seat-owl'));

        await waitFor(() => expect(reloadDesk).toHaveBeenCalled());
        expect(resetGame).toHaveBeenCalledTimes(1);
        expect(switchActiveSeat).toHaveBeenCalledTimes(1);
        expect(switchActiveSeat).toHaveBeenCalledWith('seat-owl');
        expect(resetGame.mock.invocationCallOrder[0]).toBeLessThan(switchActiveSeat.mock.invocationCallOrder[0]);
        expect(resetActiveSeatData).not.toHaveBeenCalled();
        // Closes cleanly before the restart is requested.
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(trigger).toHaveAttribute('data-seat', 'seat-owl');
        expect(trigger).toHaveTextContent('🦉 Owl Seat');
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    test('tapping the seat that is already active just closes the picker', async () => {
        const { reloadDesk } = await openPicker('en');

        fireEvent.click(screen.getByTestId('select-seat-seat-default'));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(switchActiveSeat).not.toHaveBeenCalled();
        expect(resetGame).not.toHaveBeenCalled();
        expect(reloadDesk).not.toHaveBeenCalled();
    });

    test('a failed hand-off keeps the picker open with a calm alert and never restarts the desk', async () => {
        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        switchActiveSeat.mockRejectedValueOnce(new Error('Unknown local seat'));
        const { reloadDesk } = await openPicker('en');

        fireEvent.click(screen.getByTestId('select-seat-seat-fox'));

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent(SEAT_SWITCHER_COPY.en.switchFailed);
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByTestId('seat-switcher-trigger')).toHaveAttribute('data-seat', 'seat-default');
        await act(async () => { await Promise.resolve(); });
        expect(reloadDesk).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalled();
    });
});

describe('SeatSwitcherModal: Clear This Seat', () => {
    test('the trigger opens an explicit confirmation, never the reset itself', async () => {
        const { dialog } = await openPicker('en');

        fireEvent.click(screen.getByTestId('seat-reset-trigger'));

        const confirm = within(dialog).getByRole('alertdialog');
        expect(within(confirm).getByRole('heading', { level: 3 })).toHaveTextContent('Clear Default Desk?');
        expect(confirm).toHaveTextContent(SEAT_SWITCHER_COPY.en.confirmBody.replace('{seat}', 'Default Desk'));
        expect(confirm).toHaveTextContent(/cannot be undone/i);
        expect(confirm).toHaveAccessibleDescription(SEAT_SWITCHER_COPY.en.confirmBody.replace('{seat}', 'Default Desk'));
        expect(resetActiveSeatData).not.toHaveBeenCalled();
        expect(resetGame).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.getByTestId('seat-reset-cancel')).toHaveFocus());
        expect(within(dialog).queryByTestId('seat-grid')).toBeNull();
    });

    test('the Chinese desk confirms in Chinese and names the seat being cleared', async () => {
        const { dialog } = await openPicker('zh');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        const confirm = within(dialog).getByRole('alertdialog');
        expect(within(confirm).getByRole('heading', { level: 3 })).toHaveTextContent('清空「默认书桌」？');
        expect(screen.getByTestId('seat-reset-cancel')).toHaveTextContent('取消');
        expect(screen.getByTestId('seat-reset-confirm')).toHaveTextContent('确认重置');
    });

    test('Cancel steps back to the seats without clearing anything and returns focus to the trigger', async () => {
        const { dialog, reloadDesk } = await openPicker('en');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        await waitFor(() => expect(screen.getByTestId('seat-reset-cancel')).toHaveFocus());

        fireEvent.click(screen.getByTestId('seat-reset-cancel'));

        expect(within(dialog).queryByRole('alertdialog')).toBeNull();
        expect(within(dialog).getByTestId('seat-grid')).toBeInTheDocument();
        expect(screen.getByTestId('seat-reset-trigger')).toHaveFocus();
        expect(resetActiveSeatData).not.toHaveBeenCalled();
        expect(resetGame).not.toHaveBeenCalled();
        expect(reloadDesk).not.toHaveBeenCalled();
    });

    test('Escape and a backdrop click step back out of the confirmation first, leaving the picker open', async () => {
        const { dialog } = await openPicker('en');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(within(dialog).queryByRole('alertdialog')).toBeNull();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByTestId('seat-reset-trigger')).toHaveFocus();

        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        fireEvent.click(screen.getByTestId('seat-switcher-backdrop'));
        expect(within(dialog).queryByRole('alertdialog')).toBeNull();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    test('Confirm Reset clears the seat, resets the in-memory game and shows a calm status', async () => {
        const { dialog, reloadDesk } = await openPicker('en');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));

        fireEvent.click(screen.getByTestId('seat-reset-confirm'));

        await waitFor(() => expect(screen.getByTestId('seat-reset-status')).toBeInTheDocument());
        expect(resetActiveSeatData).toHaveBeenCalledTimes(1);
        expect(resetGame).toHaveBeenCalledTimes(1);
        expect(resetActiveSeatData.mock.invocationCallOrder[0]).toBeLessThan(resetGame.mock.invocationCallOrder[0]);
        expect(switchActiveSeat).not.toHaveBeenCalled();
        const status = within(dialog).getByTestId('seat-reset-status');
        expect(within(status).getByRole('status')).toHaveTextContent('Default Desk is clear and ready for a new learner.');
        expect(within(status).getByRole('heading', { level: 3 })).toHaveTextContent('This seat is clear');
        expect(within(status).getByText('Default Desk is clear and ready for a new learner.')).toHaveAttribute('lang', 'en');
        await waitFor(() => expect(within(status).getByRole('heading', { level: 3 })).toHaveFocus());
        expect(within(dialog).queryByTestId('seat-grid')).toBeNull();
        expect(within(dialog).queryByRole('alertdialog')).toBeNull();
        expect(reloadDesk).not.toHaveBeenCalled();
    });

    test('Done closes the picker and restarts the desk so no in-memory leftover survives the reset', async () => {
        const { trigger, reloadDesk } = await openPicker('en');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        fireEvent.click(screen.getByTestId('seat-reset-confirm'));
        await screen.findByTestId('seat-reset-done');

        fireEvent.click(screen.getByTestId('seat-reset-done'));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(trigger).toHaveFocus();
        await waitFor(() => expect(reloadDesk).toHaveBeenCalled());
        // The seat itself is unchanged: a reset clears records, it never switches seats.
        expect(trigger).toHaveAttribute('data-seat', 'seat-default');
        expect(switchActiveSeat).not.toHaveBeenCalled();
    });

    test('Escape from the confirmation status also restarts the desk', async () => {
        const { reloadDesk } = await openPicker('en');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        fireEvent.click(screen.getByTestId('seat-reset-confirm'));
        await screen.findByTestId('seat-reset-status');

        fireEvent.keyDown(window, { key: 'Escape' });

        expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(reloadDesk).toHaveBeenCalled());
    });

    test('a failed reset stays on the confirmation with an alert and a retry, and never restarts', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => undefined);
        resetActiveSeatData.mockRejectedValueOnce(new Error('blocked'));
        const { dialog, reloadDesk } = await openPicker('en');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));

        fireEvent.click(screen.getByTestId('seat-reset-confirm'));

        const alert = await within(dialog).findByRole('alert');
        expect(alert).toHaveTextContent(SEAT_SWITCHER_COPY.en.resetFailed);
        expect(screen.getByTestId('seat-reset-confirm')).toHaveTextContent('Try again');
        expect(resetGame).not.toHaveBeenCalled();
        expect(within(dialog).queryByTestId('seat-reset-status')).toBeNull();
        await act(async () => { await Promise.resolve(); });
        expect(reloadDesk).not.toHaveBeenCalled();

        // The retry goes through the same confirmation and succeeds.
        fireEvent.click(screen.getByTestId('seat-reset-confirm'));
        await within(dialog).findByTestId('seat-reset-status');
        expect(resetActiveSeatData).toHaveBeenCalledTimes(2);
        expect(resetGame).toHaveBeenCalledTimes(1);
    });
});

describe('SeatSwitcherModal: bilingual parity and standalone use', () => {
    test('both copy tables expose the same keys with non-empty strings', () => {
        const en = Object.keys(SEAT_SWITCHER_COPY.en).sort();
        const zh = Object.keys(SEAT_SWITCHER_COPY.zh).sort();
        expect(en).toEqual(zh);
        for (const key of en) {
            expect(SEAT_SWITCHER_COPY.en[key as keyof typeof SEAT_SWITCHER_COPY.en].length).toBeGreaterThan(0);
            expect(SEAT_SWITCHER_COPY.zh[key as keyof typeof SEAT_SWITCHER_COPY.zh].length).toBeGreaterThan(0);
        }
    });

    test('the Chinese desk leads with the Chinese title, privacy banner and reset copy', async () => {
        const { dialog } = await openPicker('zh');
        expect(dialog).toHaveAttribute('lang', 'zh-CN');
        expect(within(dialog).getByTestId('seat-privacy-banner')).toHaveTextContent('不会存储任何真实学生姓名');
        expect(within(dialog).getByTestId('seat-reset-section')).toHaveTextContent('共用平板重置');
        expect(within(dialog).getByTestId('seat-reset-trigger')).toHaveTextContent('清空此席位');
        expect(screen.getByTestId('seat-switcher-close')).toHaveAccessibleName('关闭席位选择');
    });

    test('SeatSwitcherModal can be rendered on its own for any active seat', async () => {
        const onClose = jest.fn();
        render(<SeatSwitcherModal language="en" activeSeatId="seat-turtle" onClose={onClose} />);

        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByTestId('select-seat-seat-turtle')).toHaveAttribute('aria-pressed', 'true');
        expect(within(dialog).getByTestId('active-seat-tag-seat-turtle')).toBeInTheDocument();
        fireEvent.click(within(dialog).getByTestId('seat-switcher-close'));
        expect(onClose).toHaveBeenCalledWith({ reload: false });
    });

    test('server-renders the pill without touching the browser', () => {
        const html = renderToString(<SeatSwitcher language="en" />);
        expect(html).toContain('data-testid="seat-switcher-trigger"');
        expect(html).toContain('Default Desk');
        expect(html).not.toContain('role="dialog"');
    });
});

describe('WCAG AA contrast and tone contract', () => {
    test.each(Object.keys(TONE_CONTRACT) as Array<keyof typeof TONE_CONTRACT>)('%s: ink holds at least 4.5:1 on its surface in both themes', (tone) => {
        const contract = TONE_CONTRACT[tone];
        const classes = SEAT_SWITCHER_TONE[tone].split(' ');
        for (const token of contract.classes) expect(classes).toContain(token);
        const [lightInk, lightSurface] = contract.light;
        const [darkInk, darkTint] = contract.dark;
        expect(contrast(hex(PALETTE[lightInk]), hex(PALETTE[lightSurface]))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hex(PALETTE[darkInk]), tint(hex(PALETTE[darkTint]), 0.15, DARK_CARD))).toBeGreaterThanOrEqual(4.5);
    });

    test('every tone carries an explicit dark pair', () => {
        for (const tone of Object.values(SEAT_SWITCHER_TONE)) {
            const classes = tone.split(' ');
            expect(classes.some((token) => token.startsWith('dark:bg-'))).toBe(true);
            expect(classes.some((token) => token.startsWith('dark:text-'))).toBe(true);
        }
    });

    test('the privacy banner, confirmation and status actually use their tones', async () => {
        const { dialog } = await openPicker('en');
        expect(screen.getByTestId('seat-privacy-banner').className).toContain('bg-sky-50');
        fireEvent.click(screen.getByTestId('seat-reset-trigger'));
        expect(screen.getByRole('alertdialog').className).toContain('bg-red-50');
        resetActiveSeatData.mockResolvedValue(undefined);
        fireEvent.click(screen.getByTestId('seat-reset-confirm'));
        await screen.findByTestId('seat-reset-status');
        expect(screen.getByTestId('seat-reset-status').className).toContain('bg-emerald-50');
        expect(dialog).toHaveAttribute('data-view', 'done');
    });
});
