import React from 'react';
import { Link } from '@inertiajs/react';
import { LayoutDashboard, Users, Vote, ShieldCheck, LogOut } from 'lucide-react';

const links = [
    { href: '/kpr/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/kpr/voters', label: 'DPT', icon: Users },
    { href: '/kpr/candidates', label: 'Paslon', icon: Vote },
    { href: '/kpr/admins', label: 'Akun Panitia', icon: ShieldCheck },
];

interface AdminNavProps {
    active: string;
    onLogout: () => void;
}

export const AdminNav: React.FC<AdminNavProps> = ({ active, onLogout }) => (
    <nav className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper p-2 shadow-sm">
        <div className="flex flex-wrap gap-1">
            {links.map(({ href, label, icon: Icon }) => {
                const isActive = href === active;
                return (
                    <Link
                        key={href}
                        href={href}
                        aria-current={isActive ? 'page' : undefined}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors duration-150 ${
                            isActive ? 'bg-ink text-gold' : 'text-ink-soft hover:bg-cream hover:text-ink'
                        }`}
                    >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {label}
                    </Link>
                );
            })}
        </div>
        <button
            onClick={onLogout}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold text-ink-soft transition-colors duration-150 hover:bg-cream hover:text-ink"
        >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Keluar
        </button>
    </nav>
);
