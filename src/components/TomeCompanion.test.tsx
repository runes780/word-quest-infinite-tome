import { fireEvent, render, screen } from '@testing-library/react';
import { TomeCompanion, type TomeMood } from './TomeCompanion';
import { translations } from '@/lib/translations';
import { getGremlin } from '@/lib/data/gremlins';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

const MOODS: TomeMood[] = ['curious', 'celebrating', 'encouraging', 'proud'];

describe('TomeCompanion', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test.each(MOODS)('renders an inline SVG mascot and an accessible status bubble in the %s mood', (mood) => {
        render(<TomeCompanion mood={mood} t={translations.en} />);

        const root = screen.getByTestId('tome-companion');
        expect(root).toHaveAttribute('data-mood', mood);
        const svg = screen.getByTestId('tome-companion-svg');
        expect(svg.tagName.toLowerCase()).toBe('svg');
        expect(svg).toHaveAttribute('role', 'img');
        expect(svg.getAttribute('aria-label')).toContain('Lumi');
        expect(svg.getAttribute('aria-label')).toContain(translations.en.battle.companion.moods[mood].label);
        // Inline only: no external image or network dependency.
        expect(root.querySelector('img, image, use[href^="http"]')).toBeNull();

        const bubble = screen.getByRole('status');
        expect(bubble).toHaveAttribute('aria-live', 'polite');
        expect(bubble).toHaveAttribute('aria-atomic', 'true');
        expect(bubble).toHaveTextContent(translations.en.battle.companion.moods[mood].message);
        expect(root).toHaveTextContent(translations.en.battle.companion.moods[mood].label);
    });

    test('each mood ships its own copy and a visibly different face', () => {
        const faces = new Set<string>();
        MOODS.forEach((mood) => {
            const { container, unmount } = render(<TomeCompanion mood={mood} t={translations.en} />);
            faces.add(screen.getByTestId('tome-companion-svg').innerHTML);
            expect(screen.getByTestId('tome-companion-bubble').textContent).not.toBe('');
            unmount();
            expect(container).toBeTruthy();
        });
        expect(faces.size).toBe(MOODS.length);
    });

    test('accepts a specific strategy-focused message instead of the default mood copy', () => {
        render(<TomeCompanion mood="celebrating" t={translations.en} message="Nice catch! Yesterday pointed straight to visited!" />);
        expect(screen.getByRole('status')).toHaveTextContent('Nice catch! Yesterday pointed straight to visited!');
        expect(screen.getByRole('status')).not.toHaveTextContent('Nice catch! You used the clue!');
    });

    test('shows a Gremlin badge with its glyph so the villain is never identified by colour alone', () => {
        render(<TomeCompanion mood="encouraging" t={translations.en} gremlin={getGremlin('clock-thief')} />);
        const badge = screen.getByTestId('tome-companion-gremlin');
        expect(badge).toHaveTextContent('Clock-Thief Gremlin');
        expect(badge).toHaveTextContent('-ed');
    });

    test('localises the Gremlin name for zh learners and renders Chinese mood copy', () => {
        render(
            <TomeCompanion
                mood="proud"
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                gremlin={getGremlin('clock-thief')}
            />
        );
        expect(screen.getByRole('status')).toHaveTextContent('书页修复完成！你找出了线索，还修好了漏洞！');
        expect(screen.getByTestId('tome-companion-gremlin')).toHaveTextContent('时光偷词怪');
        expect(screen.getByTestId('tome-companion-svg').getAttribute('aria-label')).toContain('小墨');
    });

    test('hideLabel keeps the mood available to screen readers while removing the visible chip', () => {
        render(<TomeCompanion mood="curious" t={translations.en} hideLabel />);
        expect(screen.getByTestId('tome-companion').querySelector('.sr-only')).toHaveTextContent('Curious');
        expect(screen.queryByText('Curious', { ignore: '.sr-only' })).not.toBeInTheDocument();
    });

    test('compact mode shrinks the sprite for 375px battle headers', () => {
        render(<TomeCompanion mood="curious" t={translations.en} compact />);
        const svg = screen.getByTestId('tome-companion-svg');
        expect(svg).toHaveAttribute('width', '44');
        expect(svg).toHaveAttribute('height', '44');
    });

    test('stops decorative bobbing under prefers-reduced-motion', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        render(<TomeCompanion mood="curious" t={translations.en} />);
        expect(screen.getByTestId('tome-companion')).toHaveAttribute('data-reduced-motion', 'true');
        // The mood and message stay fully legible without any motion.
        expect(screen.getByRole('status')).toHaveTextContent('Look for the clue word first!');
    });

    test('is not interactive: nothing to click, no drag, no focusable controls', () => {
        render(<TomeCompanion mood="curious" t={translations.en} gremlin={getGremlin('fog-clue')} />);
        expect(screen.getByTestId('tome-companion').querySelectorAll('button, a, input, [tabindex]')).toHaveLength(0);
        expect(fireEvent.click(screen.getByRole('status'))).toBe(true);
    });
});
