import React from 'react';

/** Card surface shared by every admin panel. */
export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
    <div className={`rounded-2xl border border-line bg-paper shadow-sm ${className}`}>{children}</div>
);

export const CardHeader: React.FC<{ title: string; description?: string; actions?: React.ReactNode }> = ({
    title,
    description,
    actions,
}) => (
    <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
            <h2 className="font-display text-lg font-semibold text-ink sm:text-xl">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
);

const buttonBase =
    'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ' +
    'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60';

type ButtonTone = 'primary' | 'secondary' | 'success' | 'warning' | 'danger';

const tones: Record<ButtonTone, string> = {
    primary: 'bg-ink text-gold hover:bg-ink-soft',
    secondary: 'border border-line bg-paper text-ink-soft hover:bg-cream hover:text-ink',
    success: 'bg-emerald-700 text-white hover:bg-emerald-800',
    warning: 'bg-amber-700 text-white hover:bg-amber-800',
    danger: 'bg-danger text-white hover:bg-red-800',
};

export const Button: React.FC<
    React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: ButtonTone; icon?: React.ReactNode }
> = ({ tone = 'primary', icon, className = '', children, ...props }) => (
    <button {...props} className={`${buttonBase} ${tones[tone]} ${className}`}>
        {icon}
        {children}
    </button>
);

export const LinkButton: React.FC<
    React.AnchorHTMLAttributes<HTMLAnchorElement> & { tone?: ButtonTone; icon?: React.ReactNode }
> = ({ tone = 'primary', icon, className = '', children, ...props }) => (
    <a {...props} className={`${buttonBase} ${tones[tone]} ${className}`}>
        {icon}
        {children}
    </a>
);

/** Small non-interactive pill used for statuses. */
export const Badge: React.FC<{ tone: 'success' | 'danger' | 'neutral' | 'warning'; children: React.ReactNode }> = ({
    tone,
    children,
}) => {
    const map = {
        success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        danger: 'bg-red-50 text-red-800 border-red-200',
        warning: 'bg-amber-50 text-amber-900 border-amber-200',
        neutral: 'bg-cream text-ink-soft border-line',
    } as const;
    return (
        <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide ${map[tone]}`}
        >
            {children}
        </span>
    );
};

/** Notice banner with matching semantics. */
export const Notice: React.FC<{ tone: 'info' | 'success' | 'error'; children: React.ReactNode }> = ({
    tone,
    children,
}) => {
    const map = {
        info: 'border-gold/50 bg-amber-50 text-ink',
        success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
        error: 'border-danger/30 bg-danger-soft text-danger',
    } as const;
    return (
        <div
            role={tone === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${map[tone]}`}
        >
            {children}
        </div>
    );
};

/** Accessible horizontal meter (progress role) with a real fill colour. */
export const Meter: React.FC<{ percent: number; label: string; tone?: 'gold' | 'neutral' }> = ({
    percent,
    label,
    tone = 'gold',
}) => {
    const clamped = Math.max(0, Math.min(100, percent));
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clamped)}
            className="h-2.5 w-full overflow-hidden rounded-full bg-cream"
        >
            <div
                className={`h-full rounded-full transition-[width] duration-300 ${tone === 'gold' ? 'bg-gold' : 'bg-ink-soft'}`}
                style={{ width: `${clamped}%` }}
            />
        </div>
    );
};
