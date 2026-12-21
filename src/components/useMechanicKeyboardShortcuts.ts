'use client';

import { useEffect, useRef } from 'react';
import { isTypingTarget } from '@/lib/keyboardShortcuts';

/** Receives the keydown event a mechanic may act on. Call `event.preventDefault()` when it does. */
export type MechanicShortcutHandler = (event: KeyboardEvent) => void;

/**
 * Window-level keyboard shortcuts for one authentic mechanic (Classroom Ecosystem V4 / R08).
 *
 * The listener sits on `window` so a Chromebook learner can press `1`..`9` without first tabbing
 * into the question, and it is inert whenever the mechanic is locked (`enabled === false`: the
 * result state, or an answered board). Before the mechanic's handler runs, the shared guards keep
 * the shortcut out of the way when:
 *   - the learner is typing (an `<input>`, `<textarea>`, `<select>`, or `contenteditable` host has focus);
 *   - a command modifier (`Ctrl` / `Cmd` / `Alt`) is held, so `Ctrl+R` still reloads;
 *   - the key is auto-repeating (a held key must not place a dozen tiles);
 *   - an earlier listener already handled the event, or an IME composition is in progress;
 *   - a modal dialog is open on top of the battle, because that dialog owns the keyboard.
 *
 * The handler is read through a ref, so re-renders never re-subscribe and never see stale state.
 */
export function useMechanicKeyboardShortcuts(enabled: boolean, onShortcut: MechanicShortcutHandler): void {
    const handlerRef = useRef<MechanicShortcutHandler>(onShortcut);

    useEffect(() => {
        handlerRef.current = onShortcut;
    }, [onShortcut]);

    useEffect(() => {
        if (!enabled) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.repeat || event.isComposing) return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (isTypingTarget(event.target)) return;
            if (document.querySelector('[aria-modal="true"]')) return;
            handlerRef.current(event);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [enabled]);
}
