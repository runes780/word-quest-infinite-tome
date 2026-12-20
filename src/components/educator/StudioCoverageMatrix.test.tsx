import { fireEvent, render, screen, within } from '@testing-library/react';
import { StudioCoverageMatrix } from './StudioCoverageMatrix';
import { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID } from '@/lib/data/goldenUnitPack';
import {
    CLOUDBRIDGE_WEATHER_PACK_ID,
    FORGOTTEN_LETTERS_PACK_ID,
    LANTERN_MARKET_PACK_ID,
    MOONLIT_OBSERVATORY_PACK_ID,
    STARTER_UNIT_PACKS,
    WHISPERING_HARBOR_PACK_ID
} from '@/lib/data/starterUnitPacks';
import { LEARNING_OBJECTIVES } from '@/lib/data/learningObjectives';
import { MEASUREMENT_SLOTS } from '@/lib/data/retentionProbeResolver';
import type { UnitPackItem } from '@/lib/data/unitPack';

/**
 * Measurement Readiness Matrix · Pedagogy V3 / Q07.
 *
 * The matrix is the studio's live view of `summarizeOfflineMeasurementCoverage`: both scopes, the
 * honest summary badge, the semantic table in a focusable scroll region, the chapter inspector, the
 * 44px controls, and full EN / ZH parity. Every number here is pinned against the same starter
 * library the resolver suite audits (Chapter 1 = 13 / 28, the six chapters together = 28 / 28; V4 / R05 added the two
 * Bridge chapters, which deepen the matrix without any slot depending on them).
 */

const EMERALD = 'text-emerald-700';
const AMBER = 'text-amber-800';
const PACK_TITLE = GOLDEN_UNIT_PACK.title;
const zh = translations.zh as unknown as (typeof translations)['en'];

function renderMatrix(overrides: Partial<Parameters<typeof StudioCoverageMatrix>[0]> = {}) {
    const onSelectStarterPack = jest.fn();
    const utils = render(<StudioCoverageMatrix t={translations.en} items={GOLDEN_UNIT_PACK.items} packId={GOLDEN_UNIT_PACK_ID} title={PACK_TITLE} onSelectStarterPack={onSelectStarterPack} {...overrides} />);
    return { ...utils, onSelectStarterPack };
}

const cell = (objectiveId: string, slot: string) => screen.getByTestId(`coverage-cell-${objectiveId}-${slot}`);

describe('StudioCoverageMatrix', () => {
    describe('This Pack scope (default)', () => {
        test('opens on This Pack with the live Chapter 1 counts, an honest partial badge, and the library hint', () => {
            renderMatrix();

            const group = screen.getByRole('group', { name: 'Coverage scope' });
            expect(within(group).getByTestId('coverage-scope-pack')).toHaveAttribute('aria-pressed', 'true');
            expect(within(group).getByTestId('coverage-scope-library')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('coverage-matrix')).toHaveAttribute('data-scope', 'pack');

            // Chapter 1 fills 13 of the 28 slots: the summary says so, the badge names the exact gap without judgement.
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');
            const badge = screen.getByTestId('coverage-badge');
            expect(badge).toHaveAttribute('data-state', 'partial');
            expect(badge).toHaveTextContent('15 slots still open');
            expect(badge).toHaveClass(AMBER);
            expect(badge).not.toHaveClass(EMERALD);
            expect(screen.getByTestId('coverage-library-hint')).toHaveTextContent('With the built-in 6 chapters: 28 / 28 slots covered.');
            expect(screen.getByTestId('coverage-summary')).toHaveAttribute('role', 'status');
            // One calm sentence on what the columns mean, and an explicit "not student results".
            expect(screen.getByText(/Practice builds the skill; the 24h and 7d Memory Echoes and a Transfer item/)).toHaveTextContent(/These count reviewed items, never student results\./);
            // The chapter breakdown belongs to the library scope only.
            expect(screen.queryByTestId('coverage-chapters')).not.toBeInTheDocument();
        });

        test('renders a semantic table with column and row headers, a Gremlin per objective, and an explicit number in every cell', () => {
            renderMatrix();

            const table = screen.getByRole('table');
            expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Objective', 'Practice', '24h Echo', '7d Echo', 'Transfer']);
            within(table).getAllByRole('columnheader').forEach((header) => expect(header).toHaveAttribute('scope', 'col'));

            const rows = within(table).getAllByRole('rowheader');
            expect(rows.map((header) => header.textContent)).toHaveLength(LEARNING_OBJECTIVES.length);
            LEARNING_OBJECTIVES.forEach((objective, index) => {
                expect(rows[index]).toHaveAttribute('scope', 'row');
                expect(rows[index]).toHaveTextContent(objective.title);
                // Every objective has exactly one Misconception Gremlin beside its title.
                expect(within(rows[index]).getByTestId(`coverage-gremlin-${objective.objectiveId}`)).toHaveTextContent(/Gremlin$/);
            });
            expect(screen.getByTestId('coverage-gremlin-past_tense_basic')).toHaveTextContent('Clock-Thief Gremlin');
            expect(screen.getByTestId('coverage-gremlin-present_simple')).toHaveTextContent('Echo-Skip Gremlin');

            // 7 × 4 cells, each printing its count; filled slots get the emerald pill, empty ones the muted explicit 0.
            const cells = within(table).getAllByRole('cell');
            expect(cells).toHaveLength(LEARNING_OBJECTIVES.length * MEASUREMENT_SLOTS.length);
            cells.forEach((element) => expect(element.textContent).toMatch(/^\d+$/));
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('6');
            expect(cell('past_tense_basic', 'practice')).toHaveAttribute('data-filled', 'true');
            expect(cell('past_tense_basic', 'practice').firstElementChild).toHaveClass(EMERALD);
            expect(cell('present_simple', 'day-7')).toHaveTextContent(/^0$/);
            expect(cell('present_simple', 'day-7')).toHaveAttribute('data-filled', 'false');
            expect(cell('present_simple', 'day-7').firstElementChild).not.toHaveClass(EMERALD);
            expect(cell('present_simple', 'day-7').firstElementChild).toHaveClass('tabular-nums');
        });

        test('sits in a labelled, keyboard-focusable horizontal scroll region', () => {
            renderMatrix();
            const region = screen.getByTestId('coverage-scroll-region');
            expect(region).toHaveAttribute('role', 'region');
            expect(region).toHaveAttribute('tabindex', '0');
            expect(region).toHaveAccessibleName(`Measurement readiness by objective (scrolls): ${PACK_TITLE}`);
            expect(region).toHaveClass('overflow-x-auto');
            expect(within(region).getByRole('table')).toHaveClass('min-w-[30rem]');
            region.focus();
            expect(region).toHaveFocus();
        });
    });

    describe('Full 6-Chapter Library scope', () => {
        test('switches with two 44px toggle buttons and shows the complete 28 / 28 Gold-Seal-Ready banner', () => {
            renderMatrix();
            const pack = screen.getByTestId('coverage-scope-pack');
            const library = screen.getByTestId('coverage-scope-library');
            [pack, library].forEach((button) => expect(button).toHaveClass('min-h-[44px]'));
            expect(library).toHaveTextContent('Full 6-Chapter Library');

            fireEvent.click(library);
            expect(library).toHaveAttribute('aria-pressed', 'true');
            expect(pack).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('coverage-matrix')).toHaveAttribute('data-scope', 'library');

            expect(screen.getByTestId('coverage-count')).toHaveTextContent('28 / 28 slots covered');
            const badge = screen.getByTestId('coverage-badge');
            expect(badge).toHaveAttribute('data-state', 'complete');
            expect(badge).toHaveTextContent('All 7 Gold Seals Ready Offline');
            expect(badge).toHaveClass(EMERALD);
            expect(badge).not.toHaveClass(AMBER);
            expect(screen.queryByTestId('coverage-library-hint')).not.toBeInTheDocument();
            expect(screen.getByTestId('coverage-scroll-region')).toHaveAccessibleName('Measurement readiness by objective (scrolls): Full 6-Chapter Library');
            // The combined matrix has no empty cell left.
            screen.getAllByRole('cell').forEach((element) => expect(element).toHaveAttribute('data-filled', 'true'));
            // Switching back restores the pack view.
            fireEvent.click(pack);
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('15 slots still open');
        });

        test('lists the six chapters with their contribution and marks the chapter being edited', () => {
            renderMatrix();
            fireEvent.click(screen.getByTestId('coverage-scope-library'));

            expect(screen.getByText('What each chapter contributes')).toBeInTheDocument();
            const rows = STARTER_UNIT_PACKS.map((meta) => screen.getByTestId(`coverage-chapter-${meta.pack.packId}`));
            expect(rows.map((row) => row.getAttribute('data-testid'))).toEqual([
                'coverage-chapter-golden-lost-clockwork-library',
                `coverage-chapter-${MOONLIT_OBSERVATORY_PACK_ID}`,
                `coverage-chapter-${WHISPERING_HARBOR_PACK_ID}`,
                `coverage-chapter-${LANTERN_MARKET_PACK_ID}`,
                `coverage-chapter-${CLOUDBRIDGE_WEATHER_PACK_ID}`,
                `coverage-chapter-${FORGOTTEN_LETTERS_PACK_ID}`
            ]);
            const pinned = [
                { badge: 'Chapter 1', title: PACK_TITLE, stats: '23 items · 7/7 objectives · 13/28 slots' },
                { badge: 'Chapter 2', title: 'Moonlit Botanical Observatory', stats: '18 items · 7/7 objectives · 11/28 slots' },
                { badge: 'Chapter 3', title: 'Harbor of Whispering Maps', stats: '18 items · 7/7 objectives · 11/28 slots' },
                { badge: 'Chapter 4', title: 'Lantern Market of Irregular Verbs', stats: '25 items · 7/7 objectives · 20/28 slots' },
                // The Bridge chapters (V4 / R05): each fills thirteen slots on its own, deepening slots the Foundations already cover.
                { badge: 'Chapter 5', title: 'Cloudbridge Weather Station', stats: '20 items · 7/7 objectives · 13/28 slots' },
                { badge: 'Chapter 6', title: 'Archive of Forgotten Letters', stats: '20 items · 7/7 objectives · 13/28 slots' }
            ];
            pinned.forEach((expected, index) => {
                expect(rows[index]).toHaveTextContent(expected.badge);
                expect(rows[index]).toHaveTextContent(expected.title);
                expect(rows[index]).toHaveTextContent(expected.stats);
            });

            // The active chapter shows the live draft title and an Editing chip, and offers no Inspect button.
            expect(rows[0]).toHaveAttribute('data-active', 'true');
            expect(within(rows[0]).getByText('Editing')).toBeInTheDocument();
            expect(within(rows[0]).queryByRole('button')).not.toBeInTheDocument();
            // Every other chapter is one tap away.
            [1, 2, 3, 4, 5].forEach((index) => {
                expect(rows[index]).toHaveAttribute('data-active', 'false');
                expect(within(rows[index]).queryByText('Editing')).not.toBeInTheDocument();
                expect(within(rows[index]).getAllByRole('button')).toHaveLength(1);
            });
            expect(screen.getByTestId(`coverage-inspect-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveTextContent('Inspect Chapter 2');
            expect(screen.getByTestId(`coverage-inspect-${LANTERN_MARKET_PACK_ID}`)).toHaveTextContent('Inspect Chapter 4');
            expect(screen.getByTestId(`coverage-inspect-${CLOUDBRIDGE_WEATHER_PACK_ID}`)).toHaveTextContent('Inspect Chapter 5');
            expect(screen.getByTestId(`coverage-inspect-${FORGOTTEN_LETTERS_PACK_ID}`)).toHaveTextContent('Inspect Chapter 6');
            expect(screen.queryByTestId(`coverage-inspect-${GOLDEN_UNIT_PACK_ID}`)).not.toBeInTheDocument();
        });

        test('Inspects a chapter through the callback with a 44px button', () => {
            const { onSelectStarterPack } = renderMatrix();
            fireEvent.click(screen.getByTestId('coverage-scope-library'));

            const inspect = screen.getByTestId(`coverage-inspect-${WHISPERING_HARBOR_PACK_ID}`);
            expect(inspect).toHaveClass('min-h-[44px]');
            expect(inspect).toHaveAccessibleName('Inspect Chapter 3: Harbor of Whispering Maps');
            fireEvent.click(inspect);
            expect(onSelectStarterPack).toHaveBeenCalledTimes(1);
            expect(onSelectStarterPack).toHaveBeenCalledWith(WHISPERING_HARBOR_PACK_ID);
        });

        test('offers no Inspect buttons without a chapter-switch callback', () => {
            renderMatrix({ onSelectStarterPack: undefined });
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getAllByTestId(/^coverage-chapter-/)).toHaveLength(6);
            expect(screen.queryAllByTestId(/^coverage-inspect-/)).toHaveLength(0);
        });

        test('reflects live edits to the active chapter: emptying Chapter 1 opens its unique 7-day past-tense echo (27 / 28)', () => {
            renderMatrix({ items: [] });
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('27 / 28 slots covered');
            const badge = screen.getByTestId('coverage-badge');
            expect(badge).toHaveAttribute('data-state', 'partial');
            expect(badge).toHaveTextContent(/^1 slot still open$/);
            expect(badge).toHaveClass(AMBER);
            expect(cell('past_tense_basic', 'day-7')).toHaveTextContent(/^0$/);
            expect(cell('past_tense_basic', 'practice')).not.toHaveTextContent(/^0$/);
            expect(screen.getByTestId(`coverage-chapter-${GOLDEN_UNIT_PACK_ID}`)).toHaveTextContent('0 items · 0/7 objectives · 0/28 slots');
            expect(screen.getByTestId(`coverage-chapter-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveTextContent('18 items · 7/7 objectives · 11/28 slots');
        });

        test('pluralises the gap and keeps the badge calm when several slots are open', () => {
            renderMatrix({ items: [], packId: LANTERN_MARKET_PACK_ID, title: 'Lantern Market' });
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('0 / 28 slots covered');
            expect(screen.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'empty');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('No slots covered yet');
            // Chapter 4 emptied instead: of the thirteen slots only it supplied before R05, the seven the Bridge chapters do not
            // touch still open, and the badge pluralises.
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('21 / 28 slots covered');
            expect(screen.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'partial');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('7 slots still open');
            expect(screen.getByTestId(`coverage-chapter-${LANTERN_MARKET_PACK_ID}`)).toHaveAttribute('data-active', 'true');
            expect(screen.getByTestId(`coverage-inspect-${GOLDEN_UNIT_PACK_ID}`)).toBeInTheDocument();
        });

        test('layers a custom pack first as "This pack" with no Inspect button, beside all six inspectable chapters', () => {
            renderMatrix({ packId: 'my-past-booster', title: 'My Past Tense Booster' });
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            const rows = screen.getAllByTestId(/^coverage-chapter-/);
            expect(rows).toHaveLength(7);
            expect(rows[0]).toHaveAttribute('data-testid', 'coverage-chapter-my-past-booster');
            expect(rows[0]).toHaveAttribute('data-active', 'true');
            expect(rows[0]).toHaveTextContent('This pack');
            expect(rows[0]).toHaveTextContent('My Past Tense Booster');
            expect(within(rows[0]).queryByRole('button')).not.toBeInTheDocument();
            STARTER_UNIT_PACKS.forEach((meta) => expect(screen.getByTestId(`coverage-inspect-${meta.pack.packId}`)).toBeInTheDocument());
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('28 / 28 slots covered');
        });
    });

    describe('collapse toggle, live updates, and studio hygiene', () => {
        test('collapses to a 44px header toggle and restores the same scope', () => {
            renderMatrix();
            const toggle = screen.getByTestId('coverage-toggle');
            expect(toggle).toHaveClass('min-h-[44px]');
            expect(toggle).toHaveAttribute('aria-expanded', 'true');
            expect(toggle).toHaveTextContent('Hide matrix');
            const bodyId = toggle.getAttribute('aria-controls');
            expect(bodyId && document.getElementById(bodyId)).toBe(screen.getByTestId('coverage-scope').parentElement);

            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            fireEvent.click(toggle);
            expect(toggle).toHaveAttribute('aria-expanded', 'false');
            // Like the studio's Edit button, no dangling aria-controls while the body is unmounted.
            expect(toggle).not.toHaveAttribute('aria-controls');
            expect(toggle).toHaveTextContent('Show matrix');
            expect(document.getElementById(bodyId as string)).not.toBeInTheDocument();
            expect(screen.queryByRole('table')).not.toBeInTheDocument();
            expect(screen.queryByTestId('coverage-summary')).not.toBeInTheDocument();

            fireEvent.click(toggle);
            expect(toggle).toHaveAttribute('aria-expanded', 'true');
            expect(toggle).toHaveAttribute('aria-controls', bodyId as string);
            expect(screen.getByRole('table')).toBeInTheDocument();
            expect(screen.getByTestId('coverage-scope-library')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('28 / 28 slots covered');
        });

        test('re-counts on every selection change without remounting the table', () => {
            const { rerender } = renderMatrix();
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('6');
            const table = screen.getByRole('table');
            const fewer: UnitPackItem[] = GOLDEN_UNIT_PACK.items.filter((item) => item.id !== 'past-visited-spot-fix' && item.id !== 'past-played-spot-fix');
            rerender(<StudioCoverageMatrix t={translations.en} items={fewer} packId={GOLDEN_UNIT_PACK_ID} title={PACK_TITLE} onSelectStarterPack={jest.fn()} />);
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('4');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');
            expect(screen.getByRole('table')).toBe(table);
            // Removing the chapter's only 7-day past-tense echo opens that slot here and in the library.
            const day7 = GOLDEN_UNIT_PACK.items.find((item) => item.assessmentRole === 'delayed-probe' && item.probeStage === 'day-7')!;
            rerender(<StudioCoverageMatrix t={translations.en} items={GOLDEN_UNIT_PACK.items.filter((item) => item.id !== day7.id)} packId={GOLDEN_UNIT_PACK_ID} title={PACK_TITLE} onSelectStarterPack={jest.fn()} />);
            expect(cell('past_tense_basic', 'day-7')).toHaveTextContent(/^0$/);
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('12 / 28 slots covered');
            expect(screen.getByTestId('coverage-library-hint')).toHaveTextContent('With the built-in 6 chapters: 27 / 28 slots covered.');
        });

        test('adds no checkbox, never claims student results, and stays export-private like the rest of the educator controls', () => {
            renderMatrix();
            const matrix = screen.getByTestId('coverage-matrix');
            expect(matrix).toHaveAttribute('data-export-private', 'true');
            expect(within(matrix).queryByRole('checkbox')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(within(matrix).queryByRole('checkbox')).not.toBeInTheDocument();
            expect(matrix).not.toHaveTextContent(/mastered|mastery|student gains|learned/i);
            expect(matrix).toHaveTextContent(/never student results/);
        });
    });

    describe('Chinese copy', () => {
        test('renders the full matrix in Chinese with the same numbers and structure', () => {
            render(<StudioCoverageMatrix t={zh} language="zh" items={GOLDEN_UNIT_PACK.items} packId={GOLDEN_UNIT_PACK_ID} title={GOLDEN_UNIT_PACK.titleZh ?? PACK_TITLE} onSelectStarterPack={jest.fn()} />);
            expect(screen.getByRole('heading', { name: '测量就绪矩阵' })).toBeInTheDocument();
            expect(screen.getByRole('group', { name: '覆盖范围' })).toBeInTheDocument();
            expect(screen.getByTestId('coverage-scope-pack')).toHaveTextContent('本包');
            expect(screen.getByTestId('coverage-scope-library')).toHaveTextContent('完整 6 章库');
            expect(screen.getByTestId('coverage-toggle')).toHaveTextContent('收起矩阵');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('已覆盖 13 / 28 个测量位');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('还有 15 个测量位空缺');
            expect(screen.getByTestId('coverage-library-hint')).toHaveTextContent('加上内置 6 章：已覆盖 28 / 28 个测量位。');
            const table = screen.getByRole('table');
            expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['目标', 'Practice 练习', '24 小时回声', '7 天回声', 'Transfer 迁移']);
            expect(screen.getByTestId('coverage-gremlin-past_tense_basic')).toHaveTextContent('时光偷词怪');
            expect(screen.getByTestId('coverage-row-present_simple')).toHaveTextContent('一般现在时');
            expect(cell('past_tense_basic', 'day-7')).toHaveTextContent('1');
            expect(screen.getByTestId('coverage-scroll-region')).toHaveAccessibleName(`按目标查看测量就绪度（可滚动）：${GOLDEN_UNIT_PACK.titleZh}`);

            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('已覆盖 28 / 28 个测量位');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('7 枚黄金印章均可离线获得');
            expect(screen.getByText('各章节的贡献')).toBeInTheDocument();
            const first = screen.getByTestId(`coverage-chapter-${GOLDEN_UNIT_PACK_ID}`);
            expect(first).toHaveTextContent('第 1 章');
            expect(first).toHaveTextContent('编辑中');
            expect(first).toHaveTextContent('23 题 · 7/7 个目标 · 13/28 个测量位');
            expect(screen.getByTestId(`coverage-inspect-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveTextContent('查看第 2 章');
            expect(screen.getByTestId(`coverage-inspect-${FORGOTTEN_LETTERS_PACK_ID}`)).toHaveTextContent('查看第 6 章');
            expect(screen.getByTestId(`coverage-chapter-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveTextContent('月光植物天文台');
            fireEvent.click(screen.getByTestId('coverage-toggle'));
            expect(screen.getByTestId('coverage-toggle')).toHaveTextContent('展开矩阵');
        });
    });
});
