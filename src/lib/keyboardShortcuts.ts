/**
 * Pure guards for the keyboard shortcuts of the four authentic mechanics (Classroom Ecosystem V4 / R08).
 *
 * Every shortcut goes through these helpers so the same three promises hold everywhere:
 *   1. typing is never hijacked: a keypress inside an `<input>`, `<textarea>`, `<select>`, or any
 *      `contenteditable` host (the L0 free-input Spot & Fix box, the API key field, ...) belongs to
 *      the learner's text, never to a shortcut;
 *   2. modified keys keep their browser or assistive meaning: `Ctrl+R`, `Cmd+S`, `Alt+1`, ... are
 *      never repurposed;
 *   3. a key that already activates the focused control (Enter on a button) stays native.
 *
 * The helpers are DOM-reading but side-effect free, so they run identically in the browser and in jsdom.
 */

/** Focus inside any of these means the learner is typing. */
const TYPING_TARGET_SELECTOR = [
    'input',
    'textarea',
    'select',
    '[role="textbox"]',
    '[contenteditable]:not([contenteditable="false"])'
].join(', ');

/** Elements whose Enter / Space keypress already has a native meaning (activate, toggle, open). */
const ACTIVATABLE_TARGET_SELECTOR = [
    'button',
    'a[href]',
    'summary',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    '[role="link"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="switch"]',
    '[role="tab"]',
    '[role="menuitem"]',
    '[role="option"]',
    '[contenteditable]:not([contenteditable="false"])'
].join(', ');

/**
 * The modifier flags a shortcut inspects. `Ctrl`, `Cmd` (meta), and `Alt` suspend shortcuts;
 * `Shift` is listed only because callers pass whole keyboard events: it never suspends anything
 * (Shift+1 is still the `!` key, which `digitKeyToIndex` rejects on its own).
 */
export interface ShortcutModifiers {
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
}

function asElement(target: EventTarget | null): Element | null {
    if (!target || typeof Element === 'undefined') return null;
    return target instanceof Element ? target : null;
}

/** `true` when the event target is (or sits inside) a text-entry control. */
export function isTypingTarget(target: EventTarget | null): boolean {
    const element = asElement(target);
    return element !== null && element.closest(TYPING_TARGET_SELECTOR) !== null;
}

/** `true` when the event target is a control that Enter / Space already activates natively. */
export function isActivatableTarget(target: EventTarget | null): boolean {
    const element = asElement(target);
    return element !== null && element.closest(ACTIVATABLE_TARGET_SELECTOR) !== null;
}

/** `Ctrl`, `Cmd` (meta), or `Alt` is held: the key keeps its system meaning. */
export function hasShortcutModifier(modifiers: ShortcutModifiers): boolean {
    return Boolean(modifiers.ctrlKey || modifiers.metaKey || modifiers.altKey);
}

/**
 * Maps the keys `1`..`9` to the zero-based choice `0`..`maxCount - 1`.
 * Returns `null` for any other key (including `0`, letters, and numpad-only values that do not
 * report a plain digit), for a digit past `maxCount`, and whenever a command modifier is held.
 * A `KeyboardEvent` satisfies `ShortcutModifiers`, so callers pass the event straight in.
 */
export function digitKeyToIndex(key: string, maxCount: number, modifiers: ShortcutModifiers = {}): number | null {
    if (hasShortcutModifier(modifiers)) return null;
    if (key.length !== 1) return null;
    const code = key.charCodeAt(0);
    const FIRST_DIGIT = 0x31; // '1'
    const LAST_DIGIT = 0x39; // '9'
    if (code < FIRST_DIGIT || code > LAST_DIGIT) return null;
    const index = code - FIRST_DIGIT;
    return index < maxCount ? index : null;
}
