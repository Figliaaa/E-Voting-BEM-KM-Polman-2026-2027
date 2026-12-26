import React, { useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';

export default function AdminLogin() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loginError, setLoginError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const csrfHeaders = (): HeadersInit => {
        const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
        return {
            'Content-Type': 'application/json',
            ...(match ? { 'X-XSRF-TOKEN': decodeURIComponent(match[1]) } : {}),
        };
    };

    const handleAdminLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoginError(null);
        setSubmitting(true);
        try {
            const res = await fetch('/api/kpr/login', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ username, password }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                setLoginError(data.message || 'Gagal masuk.');
                return;
            }
            router.visit('/kpr/dashboard');
        } catch {
            setLoginError('Tidak dapat terhubung ke server. Pastikan aplikasi sudah berjalan.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F8F6F0] flex flex-col">
            <GreekHeader subtitle="PANEL OTORISASI PANITIA KPR" />
            <div className="flex-1 flex items-center justify-center p-6">
                <div className="max-w-md w-full space-y-4">
                    <form
                        onSubmit={handleAdminLogin}
                        className="bg-white border-2 border-[#D4AF37] rounded-2xl p-8 w-full shadow-xl space-y-4"
                    >
                        <h2 className="font-serif text-2xl font-bold text-[#0F172A]">Login Panitia KPR</h2>
                        {loginError && <p className="text-xs text-red-600 font-semibold">{loginError}</p>}
                        <div>
                            <label htmlFor="kpr-username" className="block text-xs font-bold uppercase mb-1">
                                Username
                            </label>
                            <input
                                id="kpr-username"
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full border rounded-xl px-3 py-2"
                                autoComplete="username"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="kpr-password" className="block text-xs font-bold uppercase mb-1">
                                Password
                            </label>
                            <input
                                id="kpr-password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full border rounded-xl px-3 py-2"
                                autoComplete="current-password"
                                required
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold border border-[#D4AF37] disabled:opacity-60"
                        >
                            {submitting ? 'Memproses...' : 'Masuk Dashboard KPR'}
                        </button>
                    </form>
                    <p className="text-center text-xs text-slate-600">
                        <Link href="/" className="text-[#0F172A] font-semibold underline underline-offset-2">
                            Kembali ke Bilik Suara
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
