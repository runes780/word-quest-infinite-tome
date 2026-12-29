import { fireEvent, render, screen, within } from '@testing-library/react';
import { StorybookShelf, STORYBOOK_SHELF_CHAPTERS, storybookShelfChaptersFor } from './StorybookShelf';
import { CURRICULUM_TRACK_LABELS, STARTER_UNIT_PACKS, type StarterPackMeta } from '@/lib/data/starterUnitPacks';
import { translations } from '@/lib/translations';
import { deriveTomeLibraryProgress } from '@/lib/data/tomeLibraryProgress';

/**
 * Storybook Shelf · track filter (Classroom Ecosystem V4 / R05).
 *
 * The shelf lists Chapters 2–6 in two curriculum tracks. These tests pin the pure filter helpers, the three
 * `aria-pressed` toggle buttons (`All` by default, so every later chapter stays on the desk), the bilingual track
 * pill on every card, the 44px / wrapping / AA class contract, and the exact EN / ZH key parity of the shelf copy.
 * The launch path itself (a tap starts the pack's reviewed session with zero AI requests) is covered in
 * `InputSection.test.tsx`, where the shelf sits inside the real desk.
 */

const zh = translations.zh as unknown as (typeof translations)['en'];
const SHELF_KEYS = ['storybookShelfTitle', 'storybookShelfHint', 'storybookShelfItems', 'storybookShelfPlay', 'storybookShelfFilterLabel', 'storybookShelfFilterAll', 'storybookShelfFilterFoundations', 'storybookShelfFilterBridge'] as const;

function renderShelf(language: 'en' | 'zh' = 'en') {
    const onLaunch = jest.fn();
    render(<StorybookShelf t={language === 'zh' ? zh : translations.en} language={language} onLaunch={onLaunch} />);
    return { onLaunch };
}

const cardFor = (meta: StarterPackMeta) => screen.getByTestId(`play-starter-pack-${meta.pack.packId}`);
const visibleCards = () => within(screen.getByTestId('shelf-chapters')).getAllByTestId(/^play-starter-pack-/);

describe('StorybookShelf · catalogue and filter helpers', () => {
    test('lists the five chapters after Chapter 1 in chapter order, each carrying its track', () => {
        expect(STORYBOOK_SHELF_CHAPTERS.map((meta) => meta.chapterNumber)).toEqual([2, 3, 4, 5, 6]);
        expect(STORYBOOK_SHELF_CHAPTERS.map((meta) => meta.track)).toEqual(['foundations', 'foundations', 'foundations', 'bridge', 'bridge']);
        expect(STARTER_UNIT_PACKS.find((meta) => meta.chapterNumber === 1)?.track).toBe('foundations');
    });

    test('storybookShelfChaptersFor: all → five, foundations → Chapters 2–4, bridge → Chapters 5–6', () => {
        expect(storybookShelfChaptersFor('all')).toEqual(STORYBOOK_SHELF_CHAPTERS);
        expect(storybookShelfChaptersFor('foundations').map((meta) => meta.chapterNumber)).toEqual([2, 3, 4]);
        expect(storybookShelfChaptersFor('bridge').map((meta) => meta.chapterNumber)).toEqual([5, 6]);
        expect([...storybookShelfChaptersFor('foundations'), ...storybookShelfChaptersFor('bridge')]).toEqual(STORYBOOK_SHELF_CHAPTERS);
    });

    test('the track labels are the bilingual pair the spec names', () => {
        expect(CURRICULUM_TRACK_LABELS).toEqual({ foundations: { en: 'Foundations', zh: '基础进阶' }, bridge: { en: 'Bridge', zh: '初中衔接' } });
    });
});

describe('StorybookShelf · track filter pills and track badges', () => {
    test('opens on All with all five later chapters on the desk, in a labelled group of three 44px aria-pressed toggles', () => {
        renderShelf();
        expect(screen.getByTestId('storybook-shelf')).toHaveAttribute('data-track-filter', 'all');
        expect(screen.getByTestId('storybook-shelf')).toHaveTextContent('Six built-in story chapters');
        expect(visibleCards()).toHaveLength(5);

        const group = screen.getByRole('group', { name: 'Filter chapters by track' });
        expect(group).toHaveAttribute('data-testid', 'shelf-track-filter');
        const toggles = within(group).getAllByRole('button');
        expect(toggles.map((toggle) => toggle.getAttribute('data-testid'))).toEqual(['shelf-filter-all', 'shelf-filter-foundations', 'shelf-filter-bridge']);
        expect(toggles.map((toggle) => toggle.textContent)).toEqual(['All (5)', 'Foundations (Ch 2–4)', 'Bridge (Ch 5–6)']);
        expect(toggles.map((toggle) => toggle.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
        toggles.forEach((toggle) => {
            expect(toggle.tagName).toBe('BUTTON');
            expect(toggle).toHaveAttribute('type', 'button');
            expect(toggle).toHaveClass('min-h-[44px]', 'min-w-0', 'max-w-full', 'break-words', 'focus-visible:ring-2', 'focus-visible:ring-primary', 'focus-visible:ring-offset-2');
            expect(toggle).not.toHaveClass('animate-pulse');
            // The visible label is the accessible name: nothing for a voice-control user to drift from.
            expect(toggle.getAttribute('aria-label')).toBeNull();
        });
        // Only the pressed toggle carries the primary fill; the idle ones keep foreground text on the background.
        expect(screen.getByTestId('shelf-filter-all')).toHaveClass('border-primary', 'bg-primary', 'text-primary-foreground');
        expect(screen.getByTestId('shelf-filter-foundations')).toHaveClass('border-border', 'bg-background/70', 'text-foreground');
        expect(screen.getByTestId('shelf-filter-bridge')).toHaveClass('border-border', 'bg-background/70', 'text-foreground');
        // The group wraps, so the three pills never force a 375px viewport to scroll sideways.
        expect(group).toHaveClass('flex-wrap');
    });

    test('every card carries a bilingual track pill beside the chapter badge and item count, styled as a secondary cue only', () => {
        renderShelf();
        STORYBOOK_SHELF_CHAPTERS.forEach((meta) => {
            const card = cardFor(meta);
            const pill = within(card).getByTestId(`shelf-track-${meta.pack.packId}`);
            expect(pill).toHaveTextContent(meta.track === 'bridge' ? 'Bridge' : 'Foundations');
            expect(pill).toHaveAttribute('lang', 'en');
            expect(pill).toHaveClass('text-foreground');
            expect(card).toHaveAttribute('data-track', meta.track);
            expect(card).toHaveTextContent(meta.badge);
            expect(card).toHaveTextContent(`${meta.pack.items.length} items`);
            if (meta.track === 'bridge') expect(pill).toHaveClass('border-primary/50', 'bg-primary/10');
            else expect(pill).toHaveClass('border-border', 'bg-secondary');
        });
    });

    test('Foundations shows Chapters 2–4 only, Bridge shows Chapters 5–6 only, and All restores every chapter', () => {
        renderShelf();

        fireEvent.click(screen.getByTestId('shelf-filter-foundations'));
        expect(screen.getByTestId('shelf-filter-foundations')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByTestId('storybook-shelf')).toHaveAttribute('data-track-filter', 'foundations');
        expect(visibleCards().map((card) => card.getAttribute('data-testid'))).toEqual([
            'play-starter-pack-starter-moonlit-observatory',
            'play-starter-pack-starter-whispering-harbor',
            'play-starter-pack-starter-lantern-market'
        ]);
        expect(screen.getByTestId('shelf-chapters')).toHaveAttribute('data-chapter-count', '3');

        fireEvent.click(screen.getByTestId('shelf-filter-bridge'));
        expect(screen.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('shelf-filter-foundations')).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByTestId('storybook-shelf')).toHaveAttribute('data-track-filter', 'bridge');
        expect(visibleCards().map((card) => card.getAttribute('data-testid'))).toEqual([
            'play-starter-pack-starter-cloudbridge-weather',
            'play-starter-pack-starter-forgotten-letters'
        ]);
        expect(screen.getByTestId('shelf-chapters')).toHaveAttribute('data-chapter-count', '2');
        visibleCards().forEach((card) => expect(within(card).getByTestId(/^shelf-track-starter-/)).toHaveTextContent('Bridge'));

        fireEvent.click(screen.getByTestId('shelf-filter-all'));
        expect(screen.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'true');
        expect(visibleCards()).toHaveLength(5);
    });

    test('a tap on a card launches exactly that chapter, whatever filter is active', () => {
        const { onLaunch } = renderShelf();
        fireEvent.click(screen.getByTestId('shelf-filter-bridge'));
        fireEvent.click(cardFor(STORYBOOK_SHELF_CHAPTERS[3]));
        expect(onLaunch).toHaveBeenCalledTimes(1);
        expect(onLaunch).toHaveBeenCalledWith(STORYBOOK_SHELF_CHAPTERS[3].pack);
        fireEvent.click(screen.getByTestId('shelf-filter-foundations'));
        fireEvent.click(cardFor(STORYBOOK_SHELF_CHAPTERS[1]));
        expect(onLaunch).toHaveBeenCalledTimes(2);
        expect(onLaunch).toHaveBeenCalledWith(STORYBOOK_SHELF_CHAPTERS[1].pack);
    });

    test('names the filter pills, the hint, and the track pills in Chinese while the chapter names stay bilingual', () => {
        renderShelf('zh');
        const shelf = screen.getByTestId('storybook-shelf');
        expect(within(shelf).getByRole('heading', { level: 3, name: '故事书架' })).toBeInTheDocument();
        expect(shelf).toHaveTextContent('内置六章故事课程包');
        const group = within(shelf).getByRole('group', { name: '按课程轨道筛选章节' });
        expect(within(group).getAllByRole('button').map((toggle) => toggle.textContent)).toEqual(['全部 (5)', '基础进阶 (第 2–4 章)', '初中衔接 (第 5–6 章)']);
        expect(within(cardFor(STORYBOOK_SHELF_CHAPTERS[2])).getByTestId('shelf-track-starter-lantern-market')).toHaveTextContent('基础进阶');
        const bridge = cardFor(STORYBOOK_SHELF_CHAPTERS[4]);
        expect(bridge).toHaveTextContent('第 6 章');
        expect(bridge).toHaveTextContent('遗忘信件档案馆');
        expect(bridge).toHaveTextContent('20 题');
        expect(within(bridge).getByTestId('shelf-track-starter-forgotten-letters')).toHaveTextContent('初中衔接');
        expect(within(bridge).getByTestId('shelf-track-starter-forgotten-letters')).toHaveAttribute('lang', 'zh-CN');
        expect(bridge.querySelector('[lang="en"]')).toHaveTextContent('Archive of Forgotten Letters');
        fireEvent.click(within(group).getByTestId('shelf-filter-bridge'));
        expect(visibleCards()).toHaveLength(2);
    });

    test('keeps the EN and ZH shelf copy in exact key parity with the same placeholders', () => {
        const en = translations.en.input as unknown as Record<string, string>;
        const zhInput = zh.input as unknown as Record<string, string>;
        SHELF_KEYS.forEach((key) => {
            expect(key in en).toBe(true);
            expect(key in zhInput).toBe(true);
            const placeholders = (template: string) => (template.match(/\{(\w+)\}/g) ?? []).sort();
            expect(placeholders(zhInput[key])).toEqual(placeholders(en[key]));
            expect(zhInput[key]).toMatch(/[\u3400-\u9FFF]/);
            expect(en[key]).not.toMatch(/[\u3400-\u9FFF]/);
        });
        expect(en.storybookShelfHint).toContain('Six built-in story chapters');
        expect(zhInput.storybookShelfHint).toContain('内置六章故事课程包');
    });
});

// -------------------------------------------------------------------------------------------------------
// Read My Tome (Living Tome V6 closure): a calm secondary button beside the play card, never inside it
// -------------------------------------------------------------------------------------------------------

describe('StorybookShelf · Read My Tome button', () => {
    const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
    const moonlit = STORYBOOK_SHELF_CHAPTERS[0];
    const harbor = STORYBOOK_SHELF_CHAPTERS[1];

    /** `count` independent correct answers on the first `count` distinct practice families of a pack. */
    const solved = (meta: StarterPackMeta, count: number) => {
        const practice = meta.pack.items.filter((item) => item.assessmentRole === 'practice');
        const seen = new Set<string>();
        return practice.filter((item) => (seen.has(item.itemFamilyId) ? false : Boolean(seen.add(item.itemFamilyId)))).slice(0, count).map((item, index) => ({
            eventType: 'answer' as const,
            source: 'battle' as const,
            timestamp: NOW - (count - index) * 60_000,
            result: 'correct' as const,
            skillTag: item.skillTag,
            learningObjectiveId: item.learningObjectiveId,
            itemFamilyId: item.itemFamilyId,
            contextId: item.contextId,
            assessmentRole: 'practice' as const,
            evidenceStrength: 'independent' as const,
            hintUsed: false
        }));
    };

    const progressWith = (events: ReturnType<typeof solved>, myPages: Record<string, { packId: string; text: string; updatedAt: number }> = {}) =>
        deriveTomeLibraryProgress({ events, myPages });

    test('appears only for a chapter with a lit page or a written Page 6, as a sibling of the play button, named with its chapter', () => {
        const onLaunch = jest.fn();
        const onRead = jest.fn();
        const libraryProgress = progressWith(solved(moonlit, 2), {
            [harbor.pack.packId]: { packId: harbor.pack.packId, text: 'Mia waved from the mist wharf.', updatedAt: NOW }
        });
        render(
            <StorybookShelf
                t={translations.en}
                language="en"
                onLaunch={onLaunch}
                libraryProgress={libraryProgress}
                onRead={onRead}
            />
        );

        const moonlitRead = screen.getByTestId(`read-tome-${moonlit.pack.packId}`);
        const moonlitPlay = screen.getByTestId(`play-starter-pack-${moonlit.pack.packId}`);
        expect(moonlitRead).toHaveTextContent('Read My Tome');
        expect(moonlitRead).toHaveAccessibleName('Read My Tome · Moonlit Botanical Observatory');
        expect(moonlitRead.tagName).toBe('BUTTON');
        expect(moonlitRead).toHaveAttribute('type', 'button');
        expect(moonlitRead).toHaveClass('min-h-[44px]');
        // Never nested: the Read button is a sibling inside the same list item, and neither card contains a button.
        expect(moonlitRead.parentElement).toBe(moonlitPlay.parentElement);
        expect(moonlitRead.closest('li')).toBe(moonlitPlay.closest('li'));
        expect(moonlitPlay.querySelector('button')).toBeNull();
        expect(moonlitRead.querySelector('button')).toBeNull();
        expect(moonlitPlay).not.toHaveAttribute('aria-label', /./);
        expect(moonlitPlay).toHaveTextContent('Play this chapter');
        // A Page 6 alone is enough to read a chapter whose pages are still fogged.
        expect(screen.getByTestId(`read-tome-${harbor.pack.packId}`)).toBeInTheDocument();
        expect(screen.getByTestId(`shelf-progress-${harbor.pack.packId}`)).toHaveTextContent('Ready');
        // Nothing lit, no Page 6: no Read button at all.
        STORYBOOK_SHELF_CHAPTERS.slice(2).forEach((meta) => {
            expect(screen.queryByTestId(`read-tome-${meta.pack.packId}`)).toBeNull();
        });
        expect(screen.getAllByTestId(/^read-tome-/)).toHaveLength(2);
        // The shelf's own card count is untouched by the extra buttons.
        expect(visibleCards()).toHaveLength(5);

        fireEvent.click(moonlitRead);
        expect(onRead).toHaveBeenCalledTimes(1);
        expect(onRead.mock.calls[0][0]).toBe(moonlit.pack);
        expect(onRead.mock.calls[0][1]).toBe(moonlitRead);
        expect(onLaunch).not.toHaveBeenCalled();

        fireEvent.click(moonlitPlay);
        expect(onLaunch).toHaveBeenCalledWith(moonlit.pack);
        expect(onRead).toHaveBeenCalledTimes(1);
    });

    test('shows no Read button without a reader to open, even when pages are lit', () => {
        render(
            <StorybookShelf
                t={translations.en}
                language="en"
                onLaunch={jest.fn()}
                libraryProgress={progressWith(solved(moonlit, 6))}
            />
        );
        expect(screen.getByTestId(`shelf-progress-${moonlit.pack.packId}`)).toHaveTextContent('5/5 lit');
        expect(screen.queryByTestId(/^read-tome-/)).toBeNull();
    });

    test('names the Read button in Chinese while the chapter title stays bilingual', () => {
        render(
            <StorybookShelf
                t={zh}
                language="zh"
                onLaunch={jest.fn()}
                libraryProgress={progressWith(solved(moonlit, 1))}
                onRead={jest.fn()}
            />
        );
        const read = screen.getByTestId(`read-tome-${moonlit.pack.packId}`);
        expect(read).toHaveTextContent('翻阅书页');
        expect(read).toHaveAccessibleName('翻阅书页 · 月光植物天文台');
        expect(read).not.toHaveTextContent(/wrong|fail|locked|punish/i);
    });
});
