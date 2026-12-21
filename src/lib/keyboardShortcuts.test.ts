import {
    digitKeyToIndex,
    hasShortcutModifier,
    isActivatableTarget,
    isTypingTarget
} from './keyboardShortcuts';

function mount<T extends HTMLElement>(element: T): T {
    document.body.appendChild(element);
    return element;
}

function element(tag: string, attributes: Record<string, string> = {}): HTMLElement {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
}

describe('isTypingTarget', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    test('flags every text-entry control, whether it is the target itself or an ancestor', () => {
        const input = mount(element('input', { type: 'text' }));
        const textarea = mount(element('textarea'));
        const select = mount(element('select'));
        const editable = mount(element('div', { contenteditable: 'true' }));
        const roleTextbox = mount(element('div', { role: 'textbox' }));

        expect(isTypingTarget(input)).toBe(true);
        expect(isTypingTarget(textarea)).toBe(true);
        expect(isTypingTarget(select)).toBe(true);
        expect(isTypingTarget(editable)).toBe(true);
        expect(isTypingTarget(roleTextbox)).toBe(true);

        // Rich-text hosts put the caret on a descendant: the keypress target is the inner node.
        const richLine = element('div');
        const richText = element('span');
        richLine.appendChild(richText);
        editable.appendChild(richLine);
        expect(isTypingTarget(richText)).toBe(true);
        expect(isTypingTarget(richLine)).toBe(true);
    });

    test('treats contenteditable="" and "plaintext-only" as editable but leaves contenteditable="false" alone', () => {
        const emptyAttribute = mount(element('div', { contenteditable: '' }));
        const plainText = mount(element('div', { contenteditable: 'plaintext-only' }));
        const locked = mount(element('div', { contenteditable: 'false' }));

        expect(isTypingTarget(emptyAttribute)).toBe(true);
        expect(isTypingTarget(plainText)).toBe(true);
        expect(isTypingTarget(locked)).toBe(false);
    });

    test('never flags buttons, links, plain divs, spans, the body, or null / non-element targets', () => {
        const button = mount(element('button'));
        const link = mount(element('a', { href: '/project' }));
        const container = mount(element('div'));
        const text = element('span');
        container.appendChild(text);

        expect(isTypingTarget(button)).toBe(false);
        expect(isTypingTarget(link)).toBe(false);
        expect(isTypingTarget(container)).toBe(false);
        expect(isTypingTarget(text)).toBe(false);
        expect(isTypingTarget(document.body)).toBe(false);
        expect(isTypingTarget(document.documentElement)).toBe(false);
        expect(isTypingTarget(document)).toBe(false);
        expect(isTypingTarget(window)).toBe(false);
        expect(isTypingTarget(null)).toBe(false);
    });

    test('a button nested inside a contenteditable host is still typing: the host owns the keyboard', () => {
        const host = mount(element('div', { contenteditable: 'true' }));
        const button = element('button');
        host.appendChild(button);

        expect(isTypingTarget(button)).toBe(true);
    });
});

describe('isActivatableTarget', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    test('flags native controls and widgets whose Enter / Space keypress has a meaning', () => {
        const button = mount(element('button'));
        const link = mount(element('a', { href: '#hero' }));
        const summary = mount(element('summary'));
        const checkbox = mount(element('div', { role: 'checkbox' }));
        const switchControl = mount(element('div', { role: 'switch' }));
        const menuItem = mount(element('div', { role: 'menuitem' }));

        expect(isActivatableTarget(button)).toBe(true);
        expect(isActivatableTarget(link)).toBe(true);
        expect(isActivatableTarget(summary)).toBe(true);
        expect(isActivatableTarget(checkbox)).toBe(true);
        expect(isActivatableTarget(switchControl)).toBe(true);
        expect(isActivatableTarget(menuItem)).toBe(true);
    });

    test('the icon inside a button counts as the button, so a decorator span never looks inert', () => {
        const button = mount(element('button'));
        const icon = element('svg');
        const label = element('span');
        button.append(icon, label);

        expect(isActivatableTarget(icon)).toBe(true);
        expect(isActivatableTarget(label)).toBe(true);
    });

    test('leaves plain content, the body, and null / non-element targets alone', () => {
        const paragraph = mount(element('p'));
        const anchorWithoutHref = mount(element('a'));

        expect(isActivatableTarget(paragraph)).toBe(false);
        expect(isActivatableTarget(anchorWithoutHref)).toBe(false);
        expect(isActivatableTarget(document.body)).toBe(false);
        expect(isActivatableTarget(window)).toBe(false);
        expect(isActivatableTarget(null)).toBe(false);
    });
});

describe('hasShortcutModifier', () => {
    test('is true for Ctrl, Cmd (meta), or Alt in any combination and false for Shift alone or nothing', () => {
        expect(hasShortcutModifier({ ctrlKey: true })).toBe(true);
        expect(hasShortcutModifier({ metaKey: true })).toBe(true);
        expect(hasShortcutModifier({ altKey: true })).toBe(true);
        expect(hasShortcutModifier({ ctrlKey: true, metaKey: true, altKey: true })).toBe(true);
        expect(hasShortcutModifier({ shiftKey: true })).toBe(false);
        expect(hasShortcutModifier({})).toBe(false);
    });
});

describe('digitKeyToIndex', () => {
    test('maps 1..9 to 0..8 when every choice exists', () => {
        expect(digitKeyToIndex('1', 9)).toBe(0);
        expect(digitKeyToIndex('5', 9)).toBe(4);
        expect(digitKeyToIndex('9', 9)).toBe(8);
    });

    test('returns null for a digit past the number of choices', () => {
        expect(digitKeyToIndex('3', 3)).toBe(2);
        expect(digitKeyToIndex('4', 3)).toBeNull();
        expect(digitKeyToIndex('1', 0)).toBeNull();
        expect(digitKeyToIndex('1', -2)).toBeNull();
    });

    test('accepts an optional modifiers bag so callers can pass the keyboard event straight in', () => {
        expect(digitKeyToIndex('2', 4, { ctrlKey: false, metaKey: false, altKey: false })).toBe(1);
        expect(digitKeyToIndex('2', 4, { shiftKey: true })).toBe(1);
    });

    test('never claims a key while Ctrl, Cmd, or Alt is held', () => {
        expect(digitKeyToIndex('2', 4, { ctrlKey: true })).toBeNull();
        expect(digitKeyToIndex('2', 4, { metaKey: true })).toBeNull();
        expect(digitKeyToIndex('2', 4, { altKey: true })).toBeNull();
    });

    test('ignores 0, letters, punctuation, whitespace, and multi-character key names', () => {
        for (const key of ['0', 'a', 'R', ' ', '', 'Enter', 'Backspace', 'ArrowUp', 'F1', '12', '①']) {
            expect(digitKeyToIndex(key, 9)).toBeNull();
        }
    });

    test('compares the digit by character code, not by a locale-sensitive parse', () => {
        // A full-width digit is not the key a Chromebook number row produces; it must not match.
        expect(digitKeyToIndex('１', 9)).toBeNull();
        expect(digitKeyToIndex('1', Number.NaN)).toBeNull();
        expect(digitKeyToIndex('1', Number.POSITIVE_INFINITY)).toBe(0);
    });
});
