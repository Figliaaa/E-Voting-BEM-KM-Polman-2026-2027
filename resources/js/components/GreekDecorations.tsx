import React from 'react';

/** KPR emblem drawn as SVG so it scales cleanly and keeps its own accessible name. */
export const KprEmblem: React.FC<{ className?: string }> = ({ className = '' }) => (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={className}>
        <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
        <path
            d="M24 12v24M17 36h14M13 20h22M17 20l-4 7h8l-4-7M31 20l-4 7h8l-4-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
        />
        <circle cx="24" cy="12" r="2" fill="currentColor" />
    </svg>
);

interface GreekHeaderProps {
    subtitle?: string;
    /** Right-side slot for page-level actions (nav links, logout). */
    actions?: React.ReactNode;
}

export const GreekHeader: React.FC<GreekHeaderProps> = ({ subtitle, actions }) => (
    <header className="w-full border-b border-gold/40 bg-ink text-cream">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/70 text-gold">
                    <KprEmblem className="h-7 w-7" />
                </span>
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-gold">
                        Komisi Pemilihan Raya · POLMAN Bandung
                    </p>
                    <h1 className="font-display text-lg leading-tight font-semibold tracking-wide sm:text-xl">
                        PEMIRA Presiden KM 2026–2027
                    </h1>
                </div>
            </div>

            <div className="flex items-center gap-2">
                {subtitle && (
                    <span className="hidden rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-medium text-gold md:inline-block">
                        {subtitle}
                    </span>
                )}
                {actions}
            </div>
        </div>
        {subtitle && (
            <p className="border-t border-white/10 px-4 py-1.5 text-center text-[11px] font-medium tracking-[0.15em] uppercase text-cream/70 md:hidden">
                {subtitle}
            </p>
        )}
    </header>
);

export const MeanderDivider: React.FC = () => (
    <div className="my-4 h-px w-full bg-linear-to-r from-transparent via-gold/70 to-transparent" aria-hidden="true" />
);
