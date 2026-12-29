'use client';

import { useId, useMemo, useState } from 'react';
import { Feather, Pencil, Sparkles, Trash2, Volume2 } from 'lucide-react';
import type { StoryChapterProgress } from '@/lib/data/storyChapter';
import { speakText } from '@/lib/tts';
import {
    MAX_MY_PAGE_CHARS,
    announceMyStoryPagesChanged,
    clearMyStoryPage,
    collectChapterWordSparks,
    countWovenWordSparks,
    loadMyStoryPage,
    saveMyStoryPage,
    type MyStoryPageEntry
} from '@/lib/data/tomeMyPages';

interface MyStoryPageCardProps {
    progress: StoryChapterProgress;
    language: 'en' | 'zh';
    /** Honours the Narration (TTS) setting for self-voice read-aloud. Defaults to `false`. */
    ttsEnabled?: boolean;
    /**
     * Page 6 was just inscribed or cleared on this seat. The card also broadcasts the desk's local-data
     * refresh event on its own (so the whole-book `Page 6` badges update at once wherever it is rendered);
     * this is an explicit hook for a host that wants to react directly.
     */
    onMyPageChanged?: () => void;
}

/**
 * Constructivist Co-Authorship Card · Living Tome V6.3 ("My Page · Page 6").
 *
 * Sits calmly below the five-page chapter reader (leaving the 5-tab `role="tablist"` untouched)
 * and invites the learner to write 1–2 sentences of their own English ending using Word Sparks
 * from the chapter. Purely private (`data-export-private`), seat-isolated, ungraded, zero AI.
 */
export function MyStoryPageCard({ progress, language, ttsEnabled = false, onMyPageChanged }: MyStoryPageCardProps) {
    const isZh = language === 'zh';
    const inputId = useId();
    const packId = progress.chapter.packId;
    const sparks = useMemo(() => collectChapterWordSparks(progress, 6), [progress]);

    const [savedEntry, setSavedEntry] = useState<MyStoryPageEntry | null>(() => loadMyStoryPage(packId));
    const [draft, setDraft] = useState(() => loadMyStoryPage(packId)?.text ?? '');
    const [isEditing, setIsEditing] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    // Reset local state when the host swaps chapters (previous-props pattern, no effect).
    const [seenPackId, setSeenPackId] = useState(packId);
    if (seenPackId !== packId) {
        setSeenPackId(packId);
        const nextEntry = loadMyStoryPage(packId);
        setSavedEntry(nextEntry);
        setDraft(nextEntry?.text ?? '');
        setIsEditing(false);
        setErrorMessage('');
    }

    if (progress.restoredPageCount === 0) return null;

    const handleAddSpark = (word: string) => {
        setErrorMessage('');
        setDraft((previous) => {
            const trimmed = previous.trimEnd();
            const next = trimmed ? `${trimmed} ${word}` : word;
            return next.slice(0, MAX_MY_PAGE_CHARS);
        });
    };

    const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setErrorMessage('');
        const result = saveMyStoryPage(packId, draft);
        if (!result.ok) {
            if (result.reason === 'pii') {
                setErrorMessage(
                    isZh
                        ? '请不要在故事里写邮箱或电话号码哦，只写故事本身就好。'
                        : 'Please keep e-mail addresses and phone numbers out of your story page.'
                );
            } else if (result.reason === 'empty') {
                setErrorMessage(
                    isZh ? '先写下一句英文故事再保存吧。' : 'Write a short English sentence before inscribing your page.'
                );
            } else {
                setErrorMessage(
                    isZh ? '当前浏览器暂时无法保存到本机。' : 'This browser could not save your page locally right now.'
                );
            }
            return;
        }
        setSavedEntry(result.entry);
        setDraft(result.entry.text);
        setIsEditing(false);
        announceMyStoryPagesChanged();
        onMyPageChanged?.();
    };

    const handleClear = () => {
        clearMyStoryPage(packId);
        setSavedEntry(null);
        setDraft('');
        setIsEditing(false);
        setErrorMessage('');
        announceMyStoryPagesChanged();
        onMyPageChanged?.();
    };

    const wovenSparkCount = savedEntry ? countWovenWordSparks(savedEntry.text, sparks) : 0;

    return (
        <div
            data-testid="my-story-page-card"
            data-export-private="true"
            className="mt-4 rounded-2xl border border-primary/25 bg-background/75 p-4 shadow-card"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-primary">
                    <Feather className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{isZh ? '第 6 页 · 写下我的续写' : 'Page 6 · Write Your Own Ending'}</span>
                </p>

                {!isEditing && !savedEntry && (
                    <button
                        type="button"
                        data-testid="my-page-toggle"
                        aria-expanded={false}
                        onClick={() => setIsEditing(true)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-primary/40 bg-primary/10 px-3.5 py-2 text-xs font-black text-primary transition-colors hover:bg-primary/15 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{isZh ? '动笔写一两句' : 'Write 1–2 sentences'}</span>
                    </button>
                )}
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-secondary-foreground">
                {isZh
                    ? '用你刚点亮的英文词，给这个故事加上一句属于你的结局。不打分，只保存在本机典籍里。'
                    : 'Use the words you just restored to add your own 1–2 sentence ending. Never graded, and stays private on this device.'}
            </p>

            {savedEntry && !isEditing && (
                <div className="mt-3 space-y-3">
                    <blockquote
                        data-testid="my-page-inscribed"
                        lang="en"
                        data-reading-comfort="text"
                        className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 font-display text-base leading-relaxed text-foreground"
                    >
                        “{savedEntry.text}”
                    </blockquote>
                    {wovenSparkCount > 0 && (
                        <p
                            data-testid="my-page-sparks-woven"
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-200"
                        >
                            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                                {isZh
                                    ? `融入了 ${wovenSparkCount} 个本章灵感词块`
                                    : `${wovenSparkCount} chapter Word ${wovenSparkCount === 1 ? 'Spark' : 'Sparks'} woven in`}
                            </span>
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {ttsEnabled && (
                            <button
                                type="button"
                                data-testid="my-page-listen"
                                onClick={() => speakText(savedEntry.text, 'en-US')}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary transition-colors hover:bg-primary/15 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                            >
                                <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>{isZh ? '听我写的这一页' : 'Listen to my page'}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            data-testid="my-page-edit"
                            onClick={() => {
                                setDraft(savedEntry.text);
                                setIsEditing(true);
                            }}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:border-primary hover:bg-primary/10 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{isZh ? '修改这一页' : 'Edit my page'}</span>
                        </button>
                        <button
                            type="button"
                            data-testid="my-page-clear"
                            onClick={handleClear}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-secondary-foreground transition-colors hover:border-amber-500/60 hover:bg-amber-500/10 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{isZh ? '清空' : 'Clear'}</span>
                        </button>
                    </div>
                </div>
            )}

            {isEditing && (
                <form onSubmit={handleSave} className="mt-3 space-y-3" data-testid="my-page-form">
                    {sparks.length > 0 && (
                        <div>
                            <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-secondary-foreground">
                                <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                                <span>{isZh ? '灵感词块（点一下插入）' : 'Word Sparks (tap to add)'}</span>
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {sparks.map((word) => (
                                    <button
                                        key={word}
                                        type="button"
                                        data-testid={`my-page-spark-${word.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                                        onClick={() => handleAddSpark(word)}
                                        className="inline-flex min-h-[44px] items-center rounded-xl border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/15 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    >
                                        + {word}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div>
                        <label htmlFor={inputId} className="block text-xs font-bold text-foreground">
                            {isZh ? '我的英文续写（1–2 句）' : 'My English ending (1–2 sentences)'}
                        </label>
                        <textarea
                            id={inputId}
                            value={draft}
                            onChange={(event) => {
                                setErrorMessage('');
                                setDraft(event.target.value.slice(0, MAX_MY_PAGE_CHARS));
                            }}
                            rows={3}
                            maxLength={MAX_MY_PAGE_CHARS}
                            placeholder={
                                isZh
                                    ? '例如：Yesterday the owl flew to the garden and found a golden key.'
                                    : 'Example: Yesterday the owl flew to the garden and found a golden key.'
                            }
                            data-testid="my-page-textarea"
                            className="mt-1.5 w-full rounded-xl border border-input bg-card p-3 text-sm leading-relaxed text-foreground outline-none focus:ring-2 focus:ring-primary"
                        />
                        <p className="mt-1 text-right text-[11px] font-semibold tabular-nums text-secondary-foreground">
                            {draft.length} / {MAX_MY_PAGE_CHARS}
                        </p>
                    </div>

                    {errorMessage && (
                        <p role="alert" data-testid="my-page-error" className="text-xs font-bold text-amber-800 dark:text-amber-300">
                            {errorMessage}
                        </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="submit"
                            data-testid="my-page-save"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-black text-primary-foreground transition-colors hover:bg-primary/90 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            <Feather className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{isZh ? '写入我的典籍' : 'Inscribe into My Tome'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setDraft(savedEntry?.text ?? '');
                                setErrorMessage('');
                                setIsEditing(false);
                            }}
                            className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-card px-4 py-2 text-xs font-bold text-foreground transition-colors hover:bg-secondary motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            {isZh ? '取消' : 'Cancel'}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}
