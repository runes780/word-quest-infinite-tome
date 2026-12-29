
'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Zap, ArrowRight, X } from 'lucide-react';
import { createAIClient } from '@/lib/ai/providerClient';
import { MENTOR_SYSTEM_PROMPT, generateMentorPrompt } from '@/lib/ai/prompts';
import { useSettingsStore } from '@/store/settingsStore';
import { Monster, useGameStore } from '@/store/gameStore';
import { translations } from '@/lib/translations';
import { cacheMentorAnalysis, loadMentorCache } from '@/lib/data/mistakes';
import { hashQuestion, logLearningEvent } from '@/db/db';
import { normalizeCauseTag } from '@/lib/data/learningObjectives';
import { normalizeMissionMonsters } from '@/lib/data/missionSanitizer';

interface MentorOverlayProps {
    isOpen: boolean;
    onClose: () => void;
    question: Monster;
    wrongAnswer: string;
    onRevenge: (revengeQuestion: Monster) => void;
}

const COOLDOWN_MS = 6000;

function normalizeRevengeQuestionPayload(
    payload: {
        question: string;
        options: string[];
        correct_index: number;
        type?: Monster['type'];
        explanation?: string;
    },
    sourceQuestion: Monster,
    explanationFallback: string,
    causeTag?: string
): Monster {
    const [normalized] = normalizeMissionMonsters([{
        ...payload,
        type: payload.type || sourceQuestion.type,
        explanation: payload.explanation || explanationFallback,
        skillTag: sourceQuestion.skillTag,
        difficulty: sourceQuestion.difficulty,
        questionMode: 'choice'
    }], {
        sourceText: `${sourceQuestion.question}\n${sourceQuestion.explanation}`,
        maxDifficulty: sourceQuestion.difficulty
    });

    return {
        ...normalized,
        id: Date.now(),
        skillTag: sourceQuestion.skillTag,
        learningObjectiveId: sourceQuestion.learningObjectiveId,
        supportLevel: Math.min(3, (sourceQuestion.supportLevel ?? 2) + 1) as Monster['supportLevel'],
        attemptKind: 'practice',
        causeTag: normalizeCauseTag(causeTag),
        sourceContextSpan: 'revenge',
        difficulty: sourceQuestion.difficulty,
        questionMode: 'choice',
        correctAnswer: normalized.options[normalized.correct_index] || ''
    };
}

export function MentorOverlay({ isOpen, onClose, question, wrongAnswer, onRevenge }: MentorOverlayProps) {
    const { apiKey, apiProvider, model, language } = useSettingsStore();
    const t = translations[language];
    const [analysis, setAnalysis] = useState('');
    const [causeTag, setCauseTag] = useState('');
    const [nextAction, setNextAction] = useState('');
    const [revengeQuestion, setRevengeQuestion] = useState<Monster | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');
    const lastRequestRef = useRef(0);

    useEffect(() => {
        if (!isOpen || !question || !wrongAnswer) return;

        let cancelled = false;
        setAnalysis('');
        setCauseTag('');
        setNextAction('');
        setRevengeQuestion(null);
        setStatusMessage('');

        const fetchMentor = async () => {
            setIsLoading(true);
            const cached = await loadMentorCache(question.id, wrongAnswer);
            if (cancelled) return;
            if (cached) {
                setAnalysis(cached.mentorAnalysis || question.explanation);
                setCauseTag(cached.mentorCauseTag || '');
                setNextAction(cached.mentorNextAction || '');
                if (cached.revengeQuestion) {
                    setRevengeQuestion(normalizeRevengeQuestionPayload({
                        question: cached.revengeQuestion.question,
                        options: cached.revengeQuestion.options,
                        correct_index: cached.revengeQuestion.correct_index,
                        type: cached.revengeQuestion.type || question.type,
                        explanation: cached.revengeQuestion.explanation || t.mentor.revengeReady
                    }, question, t.mentor.revengeReady, cached.mentorCauseTag));
                }
                setStatusMessage(t.mentor.cached);
                if (cached.mentorCauseTag) {
                    logLearningEvent({
                        eventType: 'hint',
                        questionId: question.id,
                        questionHash: hashQuestion(question.question),
                        skillTag: question.skillTag,
                        learningObjectiveId: question.learningObjectiveId,
                        attemptKind: question.attemptKind,
                        supportLevel: question.supportLevel,
                        causeTag: normalizeCauseTag(cached.mentorCauseTag),
                        mode: question.questionMode,
                        source: useGameStore.getState().sessionSource
                    }).catch(console.error);
                }
                setIsLoading(false);
                return;
            }

            if (!apiKey) {
                setStatusMessage(t.mentor.noKey);
                setIsLoading(false);
                return;
            }

            const now = Date.now();
            const remaining = Math.max(0, COOLDOWN_MS - (now - lastRequestRef.current));
            if (lastRequestRef.current && remaining > 0) {
                setStatusMessage(`${t.mentor.cooldown} (${Math.ceil(remaining / 1000)}s)`);
                setIsLoading(false);
                return;
            }

            try {
                const client = createAIClient({ apiKey, model, provider: apiProvider });
                const prompt = generateMentorPrompt(
                    question.question,
                    wrongAnswer,
                    question.options[question.correct_index],
                    question.skillTag,
                    question.difficulty,
                    question.questionMode
                );
                const jsonStr = await client.generate(prompt, MENTOR_SYSTEM_PROMPT);
                const cleanJson = jsonStr.replace(/```json\n?|\n?```/g, '').trim();
                const data = JSON.parse(cleanJson);

                const revengePayload = {
                    question: data.revenge_question.question,
                    options: data.revenge_question.options,
                    correct_index: data.revenge_question.correct_index,
                    type: question.type,
                    explanation: t.mentor.revengeComplete
                };

                const sanitizeMentorText = (value: unknown, maxChars: number): string =>
                    typeof value === 'string'
                        ? value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxChars)
                        : '';
                const safeAnalysis = sanitizeMentorText(data.analysis, 600);
                const safeNextAction = sanitizeMentorText(data.next_action, 200);

                setAnalysis(safeAnalysis);
                const normalizedCause = normalizeCauseTag(data.cause_tag);
                setCauseTag(normalizedCause || sanitizeMentorText(data.cause_tag, 40));
                setNextAction(safeNextAction);
                const normalizedRevenge = normalizeRevengeQuestionPayload(
                    revengePayload,
                    question,
                    t.mentor.revengeComplete,
                    normalizedCause || data.cause_tag
                );
                setRevengeQuestion(normalizedRevenge);
                setStatusMessage(t.mentor.revengeReady);
                lastRequestRef.current = Date.now();

                await cacheMentorAnalysis({
                    questionId: question.id,
                    questionText: question.question,
                    wrongAnswer,
                    correctAnswer: question.options[question.correct_index],
                    explanation: question.explanation,
                    analysis: safeAnalysis,
                    causeTag: normalizedCause || sanitizeMentorText(data.cause_tag, 40),
                    nextAction: safeNextAction,
                    mentorExplanation: question.explanation,
                    options: question.options,
                    correctIndex: question.correct_index,
                    type: question.type,
                    skillTag: question.skillTag,
                    revengeQuestion: {
                        question: normalizedRevenge.question,
                        options: normalizedRevenge.options,
                        correct_index: normalizedRevenge.correct_index,
                        type: normalizedRevenge.type,
                        explanation: normalizedRevenge.explanation
                    }
                });

                await logLearningEvent({
                    eventType: 'hint',
                    questionId: question.id,
                    questionHash: hashQuestion(question.question),
                    skillTag: question.skillTag,
                    learningObjectiveId: question.learningObjectiveId,
                    attemptKind: question.attemptKind,
                    supportLevel: question.supportLevel,
                    causeTag: normalizedCause,
                    mode: question.questionMode,
                    source: useGameStore.getState().sessionSource
                });
            } catch (e) {
                console.error(e);
                setAnalysis(t.mentor.error + question.explanation);
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        };

        fetchMentor();

        return () => {
            cancelled = true;
        };
    }, [isOpen, question, wrongAnswer, apiKey, apiProvider, model, language, t]);

    const handleChallenge = () => {
        if (revengeQuestion) {
            onRevenge(revengeQuestion);
            onClose();
        } else {
            onClose();
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/90 p-3 backdrop-blur-md sm:items-center sm:p-4"
                >
                    <motion.div
                        initial={{ scale: 0.8, y: 50 }}
                        animate={{ scale: 1, y: 0 }}
                        role="dialog"
                        aria-modal="true"
                        aria-label={t.mentor.title}
                        className="relative my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-primary/50 bg-card shadow-[0_0_50px_rgba(59,130,246,0.3)]"
                    >
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={language === 'zh' ? '关闭导师分析' : 'Close mentor analysis'}
                            className="absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-background/90 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm backdrop-blur hover:bg-secondary hover:text-foreground"
                        >
                            <X className="h-4 w-4" />
                            <span className="hidden sm:inline">{language === 'zh' ? '关闭' : 'Close'}</span>
                        </button>
                        <div className="shrink-0 bg-primary/10 p-6 border-b border-primary/20 flex items-center gap-4">
                            <div className="p-3 bg-primary rounded-full animate-pulse">
                                <Bot className="w-8 h-8 text-primary-foreground" />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-primary">{t.mentor.title}</h2>
                                <p className="text-sm text-muted-foreground">{t.mentor.analyzing}</p>
                            </div>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto p-8 space-y-6">
                            {isLoading ? (
                                <div className="space-y-4 animate-pulse">
                                    <div className="h-4 bg-secondary rounded w-3/4" />
                                    <div className="h-4 bg-secondary rounded w-1/2" />
                                    <div className="h-4 bg-secondary rounded w-5/6" />
                                </div>
                            ) : (
                                <div className="prose prose-invert max-w-none space-y-3">
                                    <p className="text-lg leading-relaxed text-foreground/90 font-medium">
                                        {analysis}
                                    </p>
                                    {causeTag && (
                                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-xs">
                                            <span className="uppercase tracking-wide text-primary font-semibold">
                                                {language === 'zh' ? '错因标签' : 'Cause Tag'}
                                            </span>
                                            <span className="font-mono text-foreground">{causeTag}</span>
                                        </div>
                                    )}
                                    {nextAction && (
                                        <p className="text-sm text-muted-foreground">
                                            <span className="font-semibold text-primary mr-2">
                                                {language === 'zh' ? '下一步' : 'Next'}
                                            </span>
                                            {nextAction}
                                        </p>
                                    )}
                                </div>
                            )}

                            {statusMessage && (
                                <p className="text-xs text-muted-foreground text-center">
                                    {statusMessage}
                                </p>
                            )}

                            {!isLoading && revengeQuestion && (
                                <motion.button
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    onClick={handleChallenge}
                                    className="w-full py-4 bg-gradient-to-r from-primary to-purple-600 rounded-xl font-bold text-lg flex items-center justify-center gap-2 hover:scale-[1.02] transition-transform shadow-lg"
                                >
                                    <Zap className="w-5 h-5" />
                                    {t.mentor.acceptChallenge}
                                    <ArrowRight className="w-5 h-5" />
                                </motion.button>
                            )}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
