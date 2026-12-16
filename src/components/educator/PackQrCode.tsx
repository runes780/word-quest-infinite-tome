'use client';

/**
 * Offline QR code · Classroom Ecosystem V4 / R02.
 *
 * Draws one QR symbol as an inline SVG: a white quiet zone (4 modules, the ISO 18004 minimum) and a
 * single crisp black path, generated on the device by `renderQrSvgData` — never by a QR web service,
 * so the text it encodes (a share link) never leaves the device. The colours are fixed black on
 * white regardless of theme, because a camera needs that contrast; the frame around it is white too,
 * so a dark-mode dashboard cannot bleed into the quiet zone.
 *
 * A denser symbol (a higher version) needs more physical size for the same module width. The two
 * helpers below keep every surface honest about that: a screen code grows with its version, and a
 * paper stamp is only offered while its modules stay at least ~0.4 mm wide at the printed size.
 *
 * Accessibility: the symbol is an image with an accessible name (`role="img"` + `aria-label`) and is
 * never focusable; the caption next to it carries the same information as text.
 */

import { cn } from '@/lib/utils';
import { QR_QUIET_ZONE_MODULES, type QrSvgData } from '@/lib/offline/qrSvg';

interface PackQrCodeProps {
    /** The rendered symbol (`renderQrSvgData`); the caller decides whether and where to show it. */
    data: QrSvgData;
    /** Accessible name of the image, e.g. "QR code that opens the shared pack …". */
    label: string;
    /** Sizing for the white frame, e.g. `w-44` on screen or `w-[30mm]` on paper. */
    className?: string;
    testId?: string;
}

/** Highest version whose modules stay >= 0.4 mm wide inside the 30 mm worksheet stamp (V10 = 65 modules incl. quiet zone, ~0.43 mm). */
export const MAX_PAPER_QR_VERSION = 10;
/** Above this version a screen code is drawn larger so each module keeps >= ~3 CSS px. */
const LARGE_SCREEN_QR_VERSION = 10;

/** Frame width class for an on-screen code: 176 px up to V10, 240 px for denser symbols (still fits a 375px viewport). */
export function screenQrSizeClass(version: number): string {
    return version > LARGE_SCREEN_QR_VERSION ? 'w-60' : 'w-44';
}

/** True while the symbol prints at a module width a phone camera can resolve on paper. */
export function isPaperScannable(version: number): boolean {
    return version <= MAX_PAPER_QR_VERSION;
}

export function PackQrCode({ data, label, className, testId = 'pack-qr' }: PackQrCodeProps) {
    const quiet = QR_QUIET_ZONE_MODULES;
    return (
        <div className={cn('inline-block max-w-full rounded-lg bg-white p-1', className)} data-testid={`${testId}-frame`}>
            <svg
                viewBox={data.viewBox}
                role="img"
                aria-label={label}
                shapeRendering="crispEdges"
                focusable="false"
                data-testid={testId}
                data-version={data.version}
                className="h-auto w-full"
            >
                <rect x={-quiet} y={-quiet} width={data.size + quiet * 2} height={data.size + quiet * 2} fill="#ffffff" />
                <path d={data.pathD} fill="#000000" />
            </svg>
        </div>
    );
}
