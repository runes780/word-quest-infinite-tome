/**
 * Shared option-elimination matching for the Strategy Pouch (P06).
 *
 * The engine keys eliminated options by their exact `options` / `fixOptions` text. The UI
 * re-checks that match case-insensitively with collapsed whitespace, so a pack that spells an
 * option with different casing or spacing still strikes the same button, and so a stale or
 * hand-edited eliminated list can never match a *different* option.
 */

export function normalizeStrategyOption(value: string | null | undefined): string {
    if (typeof value !== 'string') return '';
    return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** True when `option` (a question option or spot-fix fix option) was crossed out by `eliminate-trap`. */
export function isEliminatedOption(option: string | null | undefined, eliminatedOptions: readonly string[]): boolean {
    const key = normalizeStrategyOption(option);
    if (!key) return false;
    return eliminatedOptions.some((eliminated) => normalizeStrategyOption(eliminated) === key);
}
