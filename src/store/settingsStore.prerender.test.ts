/**
 * @jest-environment node
 *
 * Mirrors the static prerender environment: no `window`, but Node 21+ exposes a
 * global `navigator` whose language follows the build machine locale.
 */
import { detectPreferredLanguage } from './settingsStore';

describe('detectPreferredLanguage in the prerender environment', () => {
    test('falls back to English so a statically generated page never depends on the build machine locale', () => {
        expect(typeof window).toBe('undefined');
        expect(typeof navigator).not.toBe('undefined');
        expect(detectPreferredLanguage()).toBe('en');
    });
});
