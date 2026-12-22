'use client';

import { Sparkles, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';

/**
 * The 1-click Kid Focus Mode toggle. A >= 44px toggle button with `aria-pressed`; its label
 * names the action it performs (enter the calm desk, or bring the studio tools back), and the
 * hint explains what will be hidden or restored. Nothing else on the desk moves.
 */
export function LearnerFocusToggle({
    enabled,
    onToggle,
    t,
    language
}: {
    enabled: boolean;
    onToggle: () => void;
    t: (typeof translations)['en'];
    language: 'en' | 'zh';
}) {
    return (
        <div
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-2.5 shadow-card backdrop-blur-sm"
            data-testid="learner-focus-bar"
            data-focus-mode={enabled ? 'true' : 'false'}
        >
            <p className="text-xs font-black uppercase tracking-[0.12em] text-muted-foreground">
                {language === 'zh'
                    ? (enabled ? '学习桌面 · 专注阅读视图' : '学习桌面 · 完整工坊视图')
                    : (enabled ? 'Learner desk · Focus view' : 'Learner desk · Full studio view')}
            </p>
            <button
                type="button"
                onClick={onToggle}
                aria-pressed={enabled}
                data-testid="learner-focus-toggle"
                title={enabled ? t.input.learnerFocusShowAllHint : t.input.learnerFocusHint}
                className={cn(
                    'inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                    enabled
                        ? 'border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:bg-primary/90'
                        : 'border-border bg-background/70 text-foreground hover:bg-secondary'
                )}
            >
                {enabled
                    ? <Wrench className="h-4 w-4" aria-hidden="true" />
                    : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                <span>{enabled ? t.input.learnerFocusToggleOff : t.input.learnerFocusToggleOn}</span>
            </button>
        </div>
    );
}
