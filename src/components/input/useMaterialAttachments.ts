'use client';

/**
 * Material-attachment intake for the learner desk (extracted from `InputSection.tsx`,
 * Pedagogy V2 / P14): picker / paste / drop intake, kind gating, object-URL bookkeeping,
 * OCR or text extraction, and inserting / removing the extracted text in the composer.
 *
 * The logic is unchanged; only its home moved, so `InputSection` keeps the AI request boundary,
 * quest launching and blessing hand-off while this hook owns everything attachment-related.
 */

import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { translations } from '@/lib/translations';
import { recognizeImageText } from '@/lib/ocr/tesseractOcr';
import {
    appendMaterialText,
    createAttachmentId,
    materialKindFor,
    readFileAsText,
    removeInsertedText,
    type AttachmentKind,
    type AttachmentSource,
    type MaterialAttachment
} from './inputHelpers';

export interface MaterialAttachmentsController {
    attachments: MaterialAttachment[];
    fileInputRef: RefObject<HTMLInputElement | null>;
    handlePaste: (event: React.ClipboardEvent<HTMLElement>) => void;
    handleDrop: (event: React.DragEvent<HTMLElement>) => void;
    handleDragOver: (event: React.DragEvent<HTMLElement>) => void;
    handleFilesSelected: (event: React.ChangeEvent<HTMLInputElement>) => void;
    handleOpenFilePicker: () => void;
    handleRemoveAttachment: (attachmentId: string) => void;
}

export function useMaterialAttachments({
    t,
    setInput
}: {
    t: (typeof translations)['en'];
    /** Composer text setter; extracted attachment text is appended to / removed from it. */
    setInput: Dispatch<SetStateAction<string>>;
}): MaterialAttachmentsController {
    const [attachments, setAttachments] = useState<MaterialAttachment[]>([]);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const previewUrlsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        const previewUrls = previewUrlsRef.current;
        return () => {
            previewUrls.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
            previewUrls.clear();
        };
    }, []);

    const extractAttachmentText = async (file: File, kind: AttachmentKind) => {
        if (kind === 'text') {
            const text = await readFileAsText(file);
            return `${t.input.textFileImported}: ${file.name}\n${text}`;
        }
        if (kind === 'image') {
            const text = await recognizeImageText(file);
            return `${t.input.imageStubText}: ${file.name}\n${text}`;
        }
        throw new Error(t.input.attachmentUnsupported);
    };

    const addFiles = (files: File[], source: AttachmentSource) => {
        if (files.length === 0) return;

        for (const file of files) {
            const kind = materialKindFor(file);
            const previewUrl = kind === 'image' ? URL.createObjectURL(file) : undefined;
            if (previewUrl) previewUrlsRef.current.add(previewUrl);

            // PDF/DOC/DOCX stay explicitly unsupported until real local parsing
            // exists; no demo placeholder text is inserted into the material.
            const rejected = kind === 'unsupported' || kind === 'document';
            const rejectionMessage = kind === 'document'
                ? t.input.attachmentDocumentUnsupported
                : t.input.attachmentUnsupported;

            const attachment: MaterialAttachment = {
                id: createAttachmentId(),
                name: file.name,
                size: file.size,
                mimeType: file.type || 'unknown',
                source,
                kind,
                status: rejected ? 'unsupported' : 'extracting',
                previewUrl,
                error: rejected ? rejectionMessage : undefined
            };

            setAttachments((prev) => [...prev, attachment]);

            if (rejected) continue;

            void extractAttachmentText(file, kind)
                .then((text) => {
                    const insertedText = text.trim();
                    setInput((prev) => appendMaterialText(prev, insertedText));
                    setAttachments((prev) => prev.map((item) => item.id === attachment.id
                        ? {
                            ...item,
                            status: 'ready',
                            extractedText: insertedText,
                            insertedText
                        }
                        : item));
                })
                .catch(() => {
                    setAttachments((prev) => prev.map((item) => item.id === attachment.id
                        ? {
                            ...item,
                            status: 'error',
                            error: t.input.attachmentError
                        }
                        : item));
                });
        }
    };

    const filesFromClipboard = (clipboardData: DataTransfer) => {
        const directFiles = Array.from(clipboardData.files || []);
        if (directFiles.length > 0) return directFiles;

        return Array.from(clipboardData.items || [])
            .filter((item) => item.kind === 'file')
            .map((item) => item.getAsFile())
            .filter((file): file is File => Boolean(file));
    };

    const handlePaste = (event: React.ClipboardEvent<HTMLElement>) => {
        const files = filesFromClipboard(event.clipboardData);
        if (files.length === 0) return;
        event.preventDefault();
        addFiles(files, 'paste');
    };

    const handleDrop = (event: React.DragEvent<HTMLElement>) => {
        event.preventDefault();
        const files = Array.from(event.dataTransfer.files || []);
        addFiles(files, 'drop');
    };

    const handleDragOver = (event: React.DragEvent<HTMLElement>) => {
        event.preventDefault();
    };

    const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);
        addFiles(files, 'picker');
        event.target.value = '';
    };

    const handleOpenFilePicker = () => {
        fileInputRef.current?.click();
    };

    const handleRemoveAttachment = (attachmentId: string) => {
        const target = attachments.find((attachment) => attachment.id === attachmentId);
        if (!target) return;
        if (target.previewUrl) {
            URL.revokeObjectURL(target.previewUrl);
            previewUrlsRef.current.delete(target.previewUrl);
        }
        if (target.insertedText) {
            setInput((prev) => removeInsertedText(prev, target.insertedText!));
        }
        setAttachments((prev) => prev.filter((attachment) => attachment.id !== attachmentId));
    };

    return {
        attachments,
        fileInputRef,
        handlePaste,
        handleDrop,
        handleDragOver,
        handleFilesSelected,
        handleOpenFilePicker,
        handleRemoveAttachment
    };
}
