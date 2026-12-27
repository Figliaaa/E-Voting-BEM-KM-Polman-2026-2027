import React, { useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { GreekHeader, MeanderDivider } from '../../components/GreekDecorations';
import { csrfHeaders } from '../../lib/csrf';
import { AlertCircle, Lock, ArrowLeft, LogIn } from 'lucide-react';

export default function AdminLogin() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loginError, setLoginError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const handleAdminLogin = async (e: React.SyntheticEvent<HTMLFormElement>) => {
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
        <div className="flex min-h-screen flex-col bg-cream">
            <GreekHeader subtitle="PANEL OTORISASI PANITIA KPR" />

            <main className="flex flex-1 items-center justify-center px-4 py-10">
                <div className="w-full max-w-md space-y-5">
                    <form
                        onSubmit={handleAdminLogin}
                        noValidate
                        className="w-full rounded-2xl border border-line bg-paper p-6 shadow-sm sm:p-8"
                    >
                        <div className="mb-2 flex items-center gap-2 text-ink-soft">
                            <Lock className="h-4 w-4" aria-hidden="true" />
                            <span className="section-label">Akses Terbatas</span>
                        </div>
                        <h2 className="font-display text-2xl font-semibold text-ink">Login Panitia KPR</h2>
                        <p className="mt-1 text-sm text-muted">
                            Masuk untuk membuka sesi pemilihan, memantau rekapitulasi, dan menerbitkan token darurat.
                        </p>

                        <MeanderDivider />

                        {loginError && (
                            <div
                                role="alert"
                                className="mb-4 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
                            >
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                <span>{loginError}</span>
                            </div>
                        )}

                        <div className="space-y-4">
                            <div>
                                <label htmlFor="kpr-username" className="label">
                                    Username
                                </label>
                                <input
                                    id="kpr-username"
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    className="field"
                                    autoComplete="username"
                                    autoFocus
                                    aria-invalid={Boolean(loginError)}
                                    required
                                />
                            </div>
                            <div>
                                <label htmlFor="kpr-password" className="label">
                                    Password
                                </label>
                                <input
                                    id="kpr-password"
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="field"
                                    autoComplete="current-password"
                                    aria-invalid={Boolean(loginError)}
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="mt-6 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-gold transition-colors duration-150 hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <LogIn className="h-4 w-4" aria-hidden="true" />
                            {submitting ? 'Memproses…' : 'Masuk Dashboard KPR'}
                        </button>
                    </form>

                    <p className="text-center text-sm">
                        <Link
                            href="/"
                            className="inline-flex items-center gap-1.5 font-semibold text-ink-soft underline underline-offset-4 hover:text-ink"
                        >
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            Kembali ke Bilik Suara
                        </Link>
                    </p>
                </div>
            </main>
        </div>
    );
}
