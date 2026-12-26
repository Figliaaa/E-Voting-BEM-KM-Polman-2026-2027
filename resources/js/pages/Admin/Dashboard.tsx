import React, { useEffect, useState } from 'react';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
import { csrfHeaders } from '../../lib/csrf';

declare global {
    interface Window {
        Pusher: typeof Pusher;
    }
}

interface SessionItem {
    id: number;
    session_code: string;
    name: string;
    location: string;
    start_time: string;
    end_time: string;
    status: 'UPCOMING' | 'OPEN' | 'CLOSED';
    time_override: boolean;
    vote_count: number;
}

interface CandidateTally {
    id: number;
    candidate_number: number;
    president_name: string;
    vice_president_name: string;
    total_votes: number;
}

interface AuditLogItem {
    id: number;
    action: string;
    description: string;
    created_at: string;
}

interface ParticipationRow {
    major: string;
    class_group: string;
    total: number;
    voted: number;
}

interface Props {
    sessions: SessionItem[];
    candidates: CandidateTally[];
    auditLogs: AuditLogItem[];
    participation: ParticipationRow[];
    stats: {
        totalDpt: number;
        totalVoted: number;
        remoteVoted: number;
        blankVotes?: number;
    };
}

export default function AdminDashboard({ sessions, candidates, auditLogs, participation, stats }: Props) {
    const [overrideNim, setOverrideNim] = useState('');
    const [overrideBooth, setOverrideBooth] = useState('BILIK-01');
    const [overrideReason, setOverrideReason] = useState('');
    const [statusNotice, setStatusNotice] = useState<string | null>(null);
    const [emergencyToken, setEmergencyToken] = useState<{ token: string; name: string; nim: string } | null>(null);

    // Dengarkan siaran Real-Time dari Laravel Rust Reverb
    useEffect(() => {
        const appKey = import.meta.env.VITE_REVERB_APP_KEY;
        if (!appKey) return;

        window.Pusher = Pusher;
        const echo = new Echo({
            broadcaster: 'reverb',
            key: appKey,
            wsHost: window.location.hostname,
            wsPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
            wssPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
            forceTLS: window.location.protocol === 'https:',
            enabledTransports: ['ws', 'wss'],
        });

        echo.channel('pemira.live').listen('VoteCastEvent', () => {
            router.reload({ only: ['sessions', 'candidates', 'stats', 'auditLogs'] });
        });

        return () => {
            echo.disconnect();
        };
    }, []);

    const handleToggleSession = async (sessionId: number, status: 'OPEN' | 'CLOSED', timeOverride = false) => {
        await fetch('/api/kpr/session/toggle', {
            method: 'POST',
            headers: csrfHeaders(),
            body: JSON.stringify({ session_id: sessionId, status, time_override: timeOverride }),
        });
        router.reload();
    };

    const handleManualOverride = async (e: React.FormEvent) => {
        e.preventDefault();
        const res = await fetch('/api/kpr/override-qr', {
            method: 'POST',
            headers: csrfHeaders(),
            body: JSON.stringify({
                nim: overrideNim,
                booth_identifier: overrideBooth,
                reason: overrideReason,
            }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
            setStatusNotice(`Gagal: ${data.message}`);
            return;
        }
        setEmergencyToken({ token: data.voter_token, name: data.voter.name, nim: data.voter.nim });
        setStatusNotice(null);
        setOverrideNim('');
        setOverrideReason('');
        router.reload({ only: ['auditLogs'] });
    };

    const handleCopyToken = async () => {
        if (!emergencyToken) return;
        try {
            await navigator.clipboard.writeText(emergencyToken.token);
            setStatusNotice('Token darurat disalin ke clipboard.');
        } catch {
            setStatusNotice('Gagal menyalin otomatis. Silakan salin token secara manual.');
        }
    };

    const handleLogout = async () => {
        await fetch('/api/kpr/logout', { method: 'POST', headers: csrfHeaders() });
        window.location.href = '/kpr/login';
    };

    const handleBackup = async () => {
        const res = await fetch('/api/kpr/backup', { method: 'POST', headers: csrfHeaders() });
        const data = await res.json();
        if (data.ok) {
            setStatusNotice(`Backup SQLite berhasil disimpan ke: ${data.file}`);
            router.reload({ only: ['auditLogs'] });
        }
    };

    const participationPct = stats.totalDpt > 0 ? ((stats.totalVoted / stats.totalDpt) * 100).toFixed(1) : '0.0';

    return (
        <div className="min-h-screen bg-[#F8F6F0] text-[#0F172A]">
            <GreekHeader subtitle="DASHBOARD KONTROL & REAL-TIME QUICK COUNT" />

            <main className="max-w-6xl mx-auto p-6 space-y-8">
                <AdminNav active="/kpr/dashboard" onLogout={handleLogout} />

                {statusNotice && (
                    <div className="bg-amber-50 border border-[#D4AF37] text-slate-900 px-4 py-3 rounded-xl text-sm font-medium">
                        {statusNotice}
                    </div>
                )}

                {emergencyToken && (
                    <div className="bg-[#0F172A] text-[#F8F6F0] border-2 border-[#D4AF37] rounded-2xl px-5 py-4 space-y-2">
                        <p className="text-xs uppercase tracking-wider text-[#D4AF37] font-bold">
                            Token Darurat untuk {emergencyToken.name} ({emergencyToken.nim})
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                            <code className="flex-1 min-w-[240px] break-all rounded-lg bg-white/10 px-3 py-2 font-mono text-xs">
                                {emergencyToken.token}
                            </code>
                            <button
                                type="button"
                                onClick={handleCopyToken}
                                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0F172A] text-xs font-bold"
                            >
                                Salin Token
                            </button>
                        </div>
                        <p className="text-xs text-slate-300">
                            Berlaku 5 menit. Minta mahasiswa membuka halaman bilik suara (/), klik &quot;QR KTM Rusak?
                            Masukkan Token Darurat&quot;, lalu tempel token ini dan pilih &quot;Gunakan Token
                            Darurat&quot;.
                        </p>
                    </div>
                )}

                {/* 1. RINGKASAN */}
                <section className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">Ringkasan</h2>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="bg-white p-5 rounded-xl border border-[#D4AF37]/50 shadow-sm">
                            <p className="text-xs text-slate-500 uppercase">Total DPT</p>
                            <p className="text-3xl font-bold mt-1">{stats.totalDpt}</p>
                        </div>
                        <div className="bg-white p-5 rounded-xl border border-[#D4AF37]/50 shadow-sm">
                            <p className="text-xs text-slate-500 uppercase">Total Suara Masuk</p>
                            <p className="text-3xl font-bold mt-1 text-emerald-700">{stats.totalVoted}</p>
                        </div>
                        <div className="bg-white p-5 rounded-xl border border-[#D4AF37]/50 shadow-sm">
                            <p className="text-xs text-slate-500 uppercase">Partisipasi</p>
                            <p className="text-3xl font-bold mt-1">{participationPct}%</p>
                        </div>
                        <div className="bg-white p-5 rounded-xl border border-[#D4AF37]/50 shadow-sm">
                            <p className="text-xs text-slate-500 uppercase">Jalur Remote Tunnel</p>
                            <p className="text-3xl font-bold mt-1">{stats.remoteVoted}</p>
                        </div>
                    </div>
                </section>

                {/* 2. OPERASIONAL PEMILIHAN */}
                <section className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
                        Operasional Pemilihan
                    </h2>

                    <div className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h3 className="font-serif text-xl font-bold">Manajemen Sesi Tempat & Waktu</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {sessions.map((s) => (
                                <div key={s.id} className="border rounded-xl p-4 flex flex-col justify-between gap-3">
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-base">{s.name}</span>
                                            <span
                                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                                    s.status === 'OPEN'
                                                        ? 'bg-emerald-100 text-emerald-800'
                                                        : s.status === 'CLOSED'
                                                          ? 'bg-red-100 text-red-800'
                                                          : 'bg-slate-100 text-slate-700'
                                                }`}
                                            >
                                                {s.status}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1">{s.location}</p>
                                        <p className="text-xs text-slate-500">
                                            Jadwal: {s.start_time} s/d {s.end_time}
                                        </p>
                                        <p className="text-sm font-semibold mt-2">
                                            Suara Masuk Sesi Ini: {s.vote_count}
                                        </p>
                                    </div>

                                    <div className="flex gap-2 pt-2 border-t">
                                        <button
                                            onClick={() => handleToggleSession(s.id, 'OPEN', false)}
                                            className="flex-1 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold"
                                        >
                                            Buka Sesi
                                        </button>
                                        <button
                                            onClick={() => handleToggleSession(s.id, 'OPEN', true)}
                                            className="flex-1 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold"
                                        >
                                            Buka (Override Waktu)
                                        </button>
                                        <button
                                            onClick={() => handleToggleSession(s.id, 'CLOSED', false)}
                                            className="flex-1 py-2 rounded-lg bg-red-700 text-white text-xs font-bold"
                                        >
                                            Tutup Sesi
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                            <h3 className="font-serif text-xl font-bold">Perolehan Suara Sementara</h3>
                            {candidates.map((c) => {
                                const pct =
                                    stats.totalVoted > 0
                                        ? ((c.total_votes / stats.totalVoted) * 100).toFixed(1)
                                        : '0.0';
                                return (
                                    <div key={c.id} className="space-y-1">
                                        <div className="flex justify-between text-sm font-bold">
                                            <span>
                                                0{c.candidate_number}. {c.president_name} & {c.vice_president_name}
                                            </span>
                                            <span>
                                                {c.total_votes} suara ({pct}%)
                                            </span>
                                        </div>
                                        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-[#D4AF37]" style={{ width: `${pct}%` }} />
                                        </div>
                                    </div>
                                );
                            })}
                            {(stats.blankVotes ?? 0) > 0 && (
                                <div className="space-y-1">
                                    <div className="flex justify-between text-sm font-bold">
                                        <span>KOTAK KOSONG</span>
                                        <span>
                                            {stats.blankVotes} suara (
                                            {((Number(stats.blankVotes) / Math.max(stats.totalVoted, 1)) * 100).toFixed(
                                                1,
                                            )}
                                            %)
                                        </span>
                                    </div>
                                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-slate-500"
                                            style={{
                                                width: `${((Number(stats.blankVotes) / Math.max(stats.totalVoted, 1)) * 100).toFixed(1)}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm">
                            <h3 className="font-serif text-xl font-bold mb-3">Login Darurat (QR KTM Rusak)</h3>
                            <form onSubmit={handleManualOverride} className="space-y-3 text-sm">
                                <input
                                    type="text"
                                    placeholder="NIM Mahasiswa (contoh: 225443001)"
                                    value={overrideNim}
                                    onChange={(e) => setOverrideNim(e.target.value)}
                                    className="w-full border rounded-xl px-3 py-2"
                                    required
                                />
                                <input
                                    type="text"
                                    placeholder="Label Bilik (contoh: BILIK-01)"
                                    value={overrideBooth}
                                    onChange={(e) => setOverrideBooth(e.target.value)}
                                    className="w-full border rounded-xl px-3 py-2"
                                    required
                                />
                                <input
                                    type="text"
                                    placeholder="Alasan wajib (contoh: QR pada KTM tergores)"
                                    value={overrideReason}
                                    onChange={(e) => setOverrideReason(e.target.value)}
                                    className="w-full border rounded-xl px-3 py-2"
                                    required
                                />
                                <button
                                    type="submit"
                                    className="w-full py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold"
                                >
                                    Terbitkan Token Darurat (Teraudit)
                                </button>
                            </form>
                        </div>
                    </div>
                </section>

                {/* 3. PARTISIPASI & DATA */}
                <section className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">Partisipasi & Data</h2>

                    <div className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-3">
                        <h3 className="font-serif text-xl font-bold">Partisipasi per Jurusan & Kelas</h3>
                        {participation.length === 0 ? (
                            <p className="text-sm text-slate-500">Belum ada data DPT.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-left text-xs uppercase text-slate-500 border-b">
                                            <th className="py-2 pr-4">Jurusan</th>
                                            <th className="py-2 pr-4">Kelas</th>
                                            <th className="py-2 pr-4">Sudah Memilih</th>
                                            <th className="py-2 pr-4">Total</th>
                                            <th className="py-2">Partisipasi</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {participation.map((row) => {
                                            const pct =
                                                row.total > 0 ? ((row.voted / row.total) * 100).toFixed(1) : '0.0';
                                            return (
                                                <tr
                                                    key={`${row.major}-${row.class_group}`}
                                                    className="border-b last:border-0"
                                                >
                                                    <td className="py-2 pr-4">{row.major}</td>
                                                    <td className="py-2 pr-4 font-mono">{row.class_group}</td>
                                                    <td className="py-2 pr-4 font-semibold text-emerald-700">
                                                        {row.voted}
                                                    </td>
                                                    <td className="py-2 pr-4">{row.total}</td>
                                                    <td className="py-2">{pct}%</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    <div className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-3">
                        <h3 className="font-serif text-xl font-bold">Backup & Berita Acara</h3>
                        <p className="text-sm text-slate-500">
                            Simpan salinan database atau unduh rekapitulasi suara untuk berita acara.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <button
                                onClick={handleBackup}
                                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold"
                            >
                                Backup SQLite (VACUUM INTO)
                            </button>
                            <a
                                href="/kpr/export-csv"
                                className="px-4 py-2 rounded-xl bg-[#0F172A] text-[#D4AF37] border border-[#D4AF37] text-xs font-semibold"
                            >
                                Unduh Berita Acara (CSV)
                            </a>
                        </div>
                    </div>
                </section>

                {/* 4. KEAMANAN & AUDIT */}
                <section className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">Keamanan & Audit</h2>

                    <div className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm">
                        <h3 className="font-serif text-xl font-bold mb-3">Log Audit Keamanan</h3>
                        <div className="space-y-2 text-xs font-mono">
                            {auditLogs.map((log) => (
                                <div key={log.id} className="p-2 bg-slate-50 rounded border flex justify-between gap-3">
                                    <span>
                                        <strong>[{log.action}]</strong> {log.description}
                                    </span>
                                    <span className="text-slate-400 shrink-0">{log.created_at}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}
