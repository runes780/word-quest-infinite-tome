'use client';

/**
 * One numeric tile for the Mission Report's evidence summaries (extracted from `MissionReport.tsx`,
 * Pedagogy & Mastery V3 / Q09). A pure function of its props shared by the progress-reward, scaffold-fading
 * and expedition reports; markup is unchanged.
 */

export interface ReportMetricTileProps {
    label: string;
    value: number | string;
}

export function ReportMetricTile({ label, value }: ReportMetricTileProps) {
    return (
        <div className="rounded-xl border border-border/60 bg-background/50 p-3">
            <p className="text-xs font-semibold text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-black text-foreground">{value}</p>
        </div>
    );
}
