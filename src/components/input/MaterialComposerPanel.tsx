'use client';

/**
 * Studio tools card of the learner desk (extracted from `InputSection.tsx`, Pedagogy V2 / P14):
 * the custom study-material composer with its attachment dropzone, the local-material quest
 * entry, and the AI mission / sample-level controls.
 *
 * It is purely presentational and fully controlled through typed props: every state value and
 * callback is owned by `InputSection`, which keeps the AI request boundary, OCR, attachment text
 * bookkeeping and quest launching in one orchestration module. Markup, copy, `data-testid` and
 * ARIA hooks are unchanged.
 */

import type { RefObject } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import {
    AlertCircle,
    BookOpen,
    Brain,
    CheckCircle2,
    FileText,
    ImageIcon,
    Paperclip,
    PlayCircle,
    RefreshCw,
    Settings,
    Sparkles,
    Trophy,
    X
} from 'lucide-react';
import type { translations } from '@/lib/translations';
import type { SampleLevel } from '@/lib/sampleLevels';
import type { LocalMaterialAnalysis } from '@/lib/data/localMaterialPlanner';
import { LocalMaterialBrief, localMaterialStatusHint } from '../LocalMaterialBrief';
import { MATERIAL_ACCEPT, formatAttachmentSize, type MaterialAttachment } from './inputHelpers';

interface MaterialComposerPanelProps {
    t: (typeof translations)['en'];
    language: 'en' | 'zh';
    /** Composer text; attachment text is appended to / removed from it by the owner. */
    input: string;
    onInputChange: (value: string) => void;
    attachments: MaterialAttachment[];
    fileInputRef: RefObject<HTMLInputElement | null>;
    onFilesSelected: (event: React.ChangeEvent<HTMLInputElement>) => void;
    onOpenFilePicker: () => void;
    onRemoveAttachment: (attachmentId: string) => void;
    onPaste: (event: React.ClipboardEvent<HTMLElement>) => void;
    onDrop: (event: React.DragEvent<HTMLElement>) => void;
    onDragOver: (event: React.DragEvent<HTMLElement>) => void;
    /** Result of the deterministic, on-device material analysis; `null` while the composer is empty. */
    materialAnalysis: LocalMaterialAnalysis | null;
    showMaterialBrief: boolean;
    onShowMaterialBrief: () => void;
    onDismissMaterialBrief: () => void;
    onStartMaterialQuest: (selectedTargetIds: string[]) => void;
    localQuestError: string;
    /** AI mission error copy and the fallback sample offered when generation fails. */
    error: string;
    fallbackLevel: SampleLevel | null;
    onUseSample: () => void;
    apiKey: string;
    model: string;
    isLoading: boolean;
    onGenerate: () => void;
    onStartLocalQuest: () => void;
    /** Opens the settings dialog so the learner can connect an AI provider. */
    onConnectAi: () => void;
    onOpenSrs: () => void;
    onOpenDaily: () => void;
}

export function MaterialComposerPanel({
    t,
    language,
    input,
    onInputChange,
    attachments,
    fileInputRef,
    onFilesSelected,
    onOpenFilePicker,
    onRemoveAttachment,
    onPaste,
    onDrop,
    onDragOver,
    materialAnalysis,
    showMaterialBrief,
    onShowMaterialBrief,
    onDismissMaterialBrief,
    onStartMaterialQuest,
    localQuestError,
    error,
    fallbackLevel,
    onUseSample,
    apiKey,
    model,
    isLoading,
    onGenerate,
    onStartLocalQuest,
    onConnectAi,
    onOpenSrs,
    onOpenDaily
}: MaterialComposerPanelProps) {
    const attachmentStatusLabel = (attachment: MaterialAttachment) => {
        if (attachment.status === 'extracting') return t.input.attachmentExtracting;
        if (attachment.status === 'ready') return t.input.attachmentReady;
        if (attachment.status === 'unsupported') return attachment.error || t.input.attachmentUnsupported;
        return attachment.error || t.input.attachmentError;
    };

    return (
        <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="bg-card/50 backdrop-blur-sm border border-border rounded-3xl p-8 shadow-2xl"
            data-testid="studio-tools"
        >
            <div className="flex items-center gap-3 mb-6">
                <div className="p-3 bg-primary/20 rounded-xl">
                    <BookOpen className="w-8 h-8 text-primary" />
                </div>
                <div>
                    <h2 className="text-2xl font-bold text-foreground">{t.input.title}</h2>
                    <p className="text-muted-foreground">{t.input.subtitle}</p>
                </div>
            </div>

            <section
                role="group"
                aria-label={t.input.materialComposerLabel}
                onPaste={onPaste}
                onDrop={onDrop}
                onDragOver={onDragOver}
                className="mb-6 rounded-2xl border border-dashed border-border bg-secondary/30 p-4 transition-colors focus-within:border-primary focus-within:bg-secondary/40"
            >
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <Paperclip className="h-4 w-4" />
                            {t.input.materialComposerTitle}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.input.materialHint}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onOpenFilePicker}
                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary px-3 py-2 text-xs font-bold text-primary transition-colors hover:bg-primary/10"
                    >
                        <FileText className="h-4 w-4" />
                        {t.input.attachFiles}
                    </button>
                </div>

                <textarea
                    value={input}
                    onChange={(e) => onInputChange(e.target.value)}
                    placeholder={t.input.placeholder}
                    className="h-52 w-full resize-none rounded-xl border border-input bg-background/70 p-4 text-foreground outline-none transition-all placeholder:text-muted-foreground focus:ring-2 focus:ring-primary"
                />
                <input
                    ref={fileInputRef}
                    type="file"
                    accept={MATERIAL_ACCEPT}
                    multiple
                    className="hidden"
                    onChange={onFilesSelected}
                />

                {attachments.length > 0 ? (
                    <ul className="mt-3 grid gap-2" aria-label={t.input.attachmentListLabel}>
                        {attachments.map((attachment) => (
                            <li
                                key={attachment.id}
                                className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/60 p-2"
                            >
                                <div className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary text-muted-foreground">
                                    {attachment.previewUrl ? (
                                        <Image
                                            src={attachment.previewUrl}
                                            alt={attachment.name}
                                            fill
                                            sizes="48px"
                                            className="object-cover"
                                            unoptimized
                                        />
                                    ) : attachment.kind === 'image' ? (
                                        <ImageIcon className="h-5 w-5" />
                                    ) : (
                                        <FileText className="h-5 w-5" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold text-foreground">{attachment.name}</p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                                        <span>{formatAttachmentSize(attachment.size)}</span>
                                        <span className="inline-flex items-center gap-1">
                                            {attachment.status === 'extracting' && <RefreshCw className="h-3 w-3 animate-spin" />}
                                            {attachment.status === 'ready' && <CheckCircle2 className="h-3 w-3 text-green-500" />}
                                            {attachment.status === 'unsupported' && <AlertCircle className="h-3 w-3 text-destructive" />}
                                            {attachmentStatusLabel(attachment)}
                                        </span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onRemoveAttachment(attachment.id)}
                                    aria-label={`${t.input.removeAttachment} ${attachment.name}`}
                                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="mt-2 text-xs text-muted-foreground">{t.input.supportedFilesHint}</p>
                )}
            </section>

            {materialAnalysis && !showMaterialBrief && materialAnalysis.status === 'ready' && (
                <section className="mb-6 rounded-2xl border border-primary/40 bg-primary/10 p-4" aria-label={t.input.localMaterialTitle}>
                    <button
                        type="button"
                        onClick={onShowMaterialBrief}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 sm:w-auto"
                    >
                        <PlayCircle className="h-5 w-5" />
                        {t.input.localMaterialStart}
                    </button>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t.input.localMaterialHint}</p>
                </section>
            )}

            {materialAnalysis && materialAnalysis.status !== 'ready' && (
                <p className="mb-4 text-xs leading-relaxed text-muted-foreground" aria-live="polite">
                    {localMaterialStatusHint(materialAnalysis, language === 'zh')}
                </p>
            )}

            {showMaterialBrief && materialAnalysis?.status === 'ready' && (
                <LocalMaterialBrief
                    analysis={materialAnalysis}
                    onDismiss={onDismissMaterialBrief}
                    onStart={onStartMaterialQuest}
                />
            )}

            {localQuestError && (
                <div role="alert" className="mb-4 flex items-center gap-2 text-destructive bg-destructive/10 p-3 rounded-lg">
                    <AlertCircle className="w-5 h-5" />
                    <p className="text-sm font-medium">{localQuestError}</p>
                </div>
            )}

            {error && (
                <div className="space-y-3 mb-4">
                    <div role="alert" aria-live="assertive" className="flex items-center gap-2 text-destructive bg-destructive/10 p-3 rounded-lg">
                        <AlertCircle className="w-5 h-5" />
                        <p className="text-sm font-medium">{error}</p>
                    </div>
                    {fallbackLevel && (
                        <div className="flex flex-col gap-3 bg-secondary/40 border border-border rounded-xl p-4">
                            <div>
                                <p className="text-sm font-bold">{t.input.fallbackTitle}</p>
                                <p className="text-xs text-muted-foreground">{t.input.fallbackSubtitle}</p>
                            </div>
                            <button
                                onClick={onUseSample}
                                className="w-full py-2 px-4 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
                            >
                                {t.input.useSample}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {!apiKey ? (
                <section className="rounded-2xl border border-primary/25 bg-primary/5 p-4" aria-label={t.input.localModeTitle}>
                    <div className="mb-4 flex items-start gap-3">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                            <PlayCircle className="h-5 w-5" />
                        </div>
                        <div>
                            <h3 className="font-black text-foreground">{t.input.localModeTitle}</h3>
                            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t.input.localModeDescription}</p>
                        </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                        <button
                            type="button"
                            onClick={onStartLocalQuest}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary/90"
                        >
                            <PlayCircle className="h-5 w-5" />
                            {t.input.startLocalQuest}
                        </button>
                        <button
                            type="button"
                            onClick={onConnectAi}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-background/70 px-4 py-3 font-bold text-foreground hover:bg-secondary"
                        >
                            <Settings className="h-5 w-5" />
                            {t.input.connectAi}
                        </button>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t.input.localModePrivacy}</p>
                </section>
            ) : (
                <div className="flex gap-3">
                    <button
                        onClick={onOpenSrs}
                        className="px-4 py-4 bg-purple-500/20 border-2 border-purple-500 text-purple-500 rounded-xl font-bold hover:bg-purple-500/30 transition-all flex items-center gap-2"
                        title={language === 'zh' ? '复习看板' : 'Review Dashboard'}
                        aria-label={language === 'zh' ? '打开复习看板' : 'Open review dashboard'}
                    >
                        <Brain className="w-6 h-6" />
                    </button>
                    <button
                        onClick={onOpenDaily}
                        className="px-4 py-4 bg-accent/20 border-2 border-accent text-accent rounded-xl font-bold hover:bg-accent/30 transition-all flex items-center gap-2"
                        title={language === 'zh' ? '每日挑战' : 'Daily Challenge'}
                        aria-label={language === 'zh' ? '打开每日挑战' : 'Open daily challenge'}
                    >
                        <Trophy className="w-6 h-6" />
                    </button>
                    <button
                        onClick={onGenerate}
                        disabled={isLoading || !input.trim()}
                        aria-describedby="ai-material-privacy-note"
                        className={`flex-1 py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 transition-all
                  ${isLoading || !input.trim()
                                        ? 'bg-muted text-muted-foreground cursor-not-allowed'
                                        : 'bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/25'
                                    }`}
                    >
                        {isLoading ? (
                            <>
                                <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                {t.input.analyzing}
                            </>
                        ) : (
                            <>
                                <Sparkles className="w-5 h-5" />
                                {t.input.initialize}
                            </>
                        )}
                    </button>
                </div>
            )}
            {apiKey && (
                <>
                    <p
                        id="ai-material-privacy-note"
                        className="mt-3 text-xs leading-relaxed text-muted-foreground"
                    >
                        {t.input.aiModePrivacy}
                    </p>
                    <p className="mt-2 text-center text-xs text-muted-foreground">{t.input.aiOptionalHint}</p>
                </>
            )}
            {(isLoading || (Boolean(apiKey) && model.endsWith(':free'))) && (
                <p className="text-xs text-muted-foreground mt-3 text-center">
                    {t.input.throttled}
                </p>
            )}
        </motion.div>
    );
}
