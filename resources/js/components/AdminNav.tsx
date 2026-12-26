import React from 'react';
import { Link } from '@inertiajs/react';

const links = [
    { href: '/kpr/dashboard', label: 'Dashboard' },
    { href: '/kpr/voters', label: 'DPT' },
    { href: '/kpr/candidates', label: 'Paslon' },
    { href: '/kpr/admins', label: 'Akun Panitia' },
];

interface AdminNavProps {
    active: string;
    onLogout: () => void;
}

export const AdminNav: React.FC<AdminNavProps> = ({ active, onLogout }) => (
    <nav className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/60 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap gap-1">
            {links.map((link) => {
                const isActive = link.href === active;
                return (
                    <Link
                        key={link.href}
                        href={link.href}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                            isActive ? 'bg-[#0F172A] text-[#D4AF37]' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                        {link.label}
                    </Link>
                );
            })}
        </div>
        <button
            onClick={onLogout}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
            Keluar (Logout)
        </button>
    </nav>
);
