import React, { useEffect, useState } from 'react';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
import { Badge, Button, Card, CardHeader, LinkButton, Meter, Notice } from '../../components/ui';
import { csrfHeaders } from '../../lib/csrf';
import {
    Activity,
    Archive,
    ClipboardList,
    Copy,
    Database,
    Download,
    MapPin,
    ShieldAlert,
    Ticket,
    Users,
    Vote,
} from 'lucide-react';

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

const StatCard: React.FC<{ label: string; value: string | number; icon: React.ReactNode; hint?: string }> = ({
    label,
    value,
    icon,
    hint,
}) => (
    <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
            <div>
                <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-muted">{label}</p>
                <p className="mt-1 font-display text-3xl leading-none font-semibold text-ink">{value}</p>
                {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cream text-ink-soft">
                {icon}
            </span>
        </div>
    </Card>
);

const statusTone = (status: SessionItem['status']) =>
    status === 'OPEN' ? 'success' : status === 'CLOSED' ? 'danger' : 'neutral';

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

    const handleManualOverride = async (e: React.SyntheticEvent<HTMLFormElement>) => {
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

    const participationPct = stats.totalDpt > 0 ? (stats.totalVoted / stats.totalDpt) * 100 : 0;
    const blankPct = stats.totalVoted > 0 ? (Number(stats.blankVotes ?? 0) / stats.totalVoted) * 100 : 0;

    return (
        <div className="min-h-screen bg-cream">
            <GreekHeader subtitle="Dashboard Kontrol & Quick Count" />

            <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
                <AdminNav active="/kpr/dashboard" onLogout={handleLogout} />

                {statusNotice && <Notice tone="info">{statusNotice}</Notice>}

                {emergencyToken && (
                    <div className="space-y-2 rounded-2xl border border-gold/50 bg-ink px-5 py-4 text-cream">
                        <p className="flex items-center gap-2 text-xs font-bold tracking-[0.12em] uppercase text-gold">
                            <Ticket className="h-4 w-4" aria-hidden="true" />
                            Token Darurat untuk {emergencyToken.name} ({emergencyToken.nim})
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                            <code className="min-w-60 flex-1 break-all rounded-lg bg-white/10 px-3 py-2 font-mono text-xs">
                                {emergencyToken.token}
                            </code>
                            <Button
                                type="button"
                                onClick={handleCopyToken}
                                tone="warning"
                                icon={<Copy className="h-4 w-4" aria-hidden="true" />}
                            >
                                Salin Token
                            </Button>
                        </div>
                        <p className="text-xs text-cream/80">
                            Berlaku 5 menit. Minta mahasiswa membuka bilik suara, klik “QR KTM Rusak? Masukkan Token
                            Darurat”, lalu tempel token ini.
                        </p>
                    </div>
                )}

                {/* 1. RINGKASAN */}
                <section aria-labelledby="section-summary" className="space-y-3">
                    <h2 id="section-summary" className="section-label">
                        Ringkasan
                    </h2>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <StatCard
                            label="Total DPT"
                            value={stats.totalDpt}
                            icon={<Users className="h-5 w-5" aria-hidden="true" />}
                        />
                        <StatCard
                            label="Suara Masuk"
                            value={stats.totalVoted}
                            icon={<Vote className="h-5 w-5" aria-hidden="true" />}
                            hint={`${stats.totalDpt - stats.totalVoted} belum memilih`}
                        />
                        <StatCard
                            label="Partisipasi"
                            value={`${participationPct.toFixed(1)}%`}
                            icon={<Activity className="h-5 w-5" aria-hidden="true" />}
                        />
                        <StatCard
                            label="Jalur Remote"
                            value={stats.remoteVoted}
                            icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
                            hint="Mahasiswa via tunnel"
                        />
                    </div>
                </section>

                {/* 2. OPERASIONAL */}
                <section aria-labelledby="section-ops" className="space-y-3">
                    <h2 id="section-ops" className="section-label">
                        Operasional Pemilihan
                    </h2>

                    <Card className="space-y-4 p-5 sm:p-6">
                        <CardHeader
                            title="Manajemen Sesi Tempat & Waktu"
                            description="Hanya satu sesi yang boleh dibuka pada satu waktu."
                        />

                        <div className="grid gap-3 md:grid-cols-2">
                            {sessions.map((s) => (
                                <div
                                    key={s.id}
                                    className="flex flex-col justify-between gap-3 rounded-xl border border-line p-4"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-2">
                                            <span className="font-semibold text-ink">{s.name}</span>
                                            <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                                        </div>
                                        <p className="mt-1 text-xs text-muted">{s.location}</p>
                                        <p className="text-xs text-muted">
                                            {s.start_time} — {s.end_time}
                                        </p>
                                        <p className="mt-2 text-sm font-semibold text-ink">
                                            Suara sesi ini: {s.vote_count}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                                        <Button
                                            tone="success"
                                            onClick={() => handleToggleSession(s.id, 'OPEN', false)}
                                            className="flex-1"
                                        >
                                            Buka Sesi
                                        </Button>
                                        <Button
                                            tone="warning"
                                            onClick={() => handleToggleSession(s.id, 'OPEN', true)}
                                            className="flex-1"
                                        >
                                            Buka (Override)
                                        </Button>
                                        <Button
                                            tone="danger"
                                            onClick={() => handleToggleSession(s.id, 'CLOSED', false)}
                                            className="flex-1"
                                        >
                                            Tutup
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    <div className="grid gap-4 md:grid-cols-2">
                        <Card className="space-y-4 p-5 sm:p-6">
                            <CardHeader
                                title="Perolehan Suara Sementara"
                                description="Kotak kosong dihitung terpisah."
                            />

                            {candidates.map((c) => {
                                const pct = stats.totalVoted > 0 ? (c.total_votes / stats.totalVoted) * 100 : 0;
                                return (
                                    <div key={c.id} className="space-y-1.5">
                                        <div className="flex items-baseline justify-between gap-3 text-sm">
                                            <span className="font-semibold text-ink">
                                                0{c.candidate_number} · {c.president_name} &amp; {c.vice_president_name}
                                            </span>
                                            <span className="shrink-0 font-semibold text-ink-soft">
                                                {c.total_votes}{' '}
                                                <span className="font-normal text-muted">({pct.toFixed(1)}%)</span>
                                            </span>
                                        </div>
                                        <Meter
                                            percent={pct}
                                            label={`Suara ${c.president_name}: ${pct.toFixed(1)} persen`}
                                        />
                                    </div>
                                );
                            })}

                            {(stats.blankVotes ?? 0) > 0 && (
                                <div className="space-y-1.5">
                                    <div className="flex items-baseline justify-between gap-3 text-sm">
                                        <span className="font-semibold text-ink">Kotak Kosong</span>
                                        <span className="shrink-0 font-semibold text-ink-soft">
                                            {stats.blankVotes}{' '}
                                            <span className="font-normal text-muted">({blankPct.toFixed(1)}%)</span>
                                        </span>
                                    </div>
                                    <Meter
                                        percent={blankPct}
                                        tone="neutral"
                                        label={`Kotak kosong: ${blankPct.toFixed(1)} persen`}
                                    />
                                </div>
                            )}
                        </Card>

                        <Card className="p-5 sm:p-6">
                            <CardHeader
                                title="Login Darurat (QR KTM Rusak)"
                                description="Terbitkan token 5 menit dan tercatat di audit log."
                            />
                            <form onSubmit={handleManualOverride} className="mt-4 space-y-3">
                                <div>
                                    <label htmlFor="override-nim" className="label">
                                        NIM Mahasiswa
                                    </label>
                                    <input
                                        id="override-nim"
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="225443001"
                                        value={overrideNim}
                                        onChange={(e) => setOverrideNim(e.target.value)}
                                        className="field font-mono"
                                        required
                                    />
                                </div>
                                <div>
                                    <label htmlFor="override-booth" className="label">
                                        Label Bilik
                                    </label>
                                    <input
                                        id="override-booth"
                                        type="text"
                                        value={overrideBooth}
                                        onChange={(e) => setOverrideBooth(e.target.value)}
                                        className="field"
                                        required
                                    />
                                </div>
                                <div>
                                    <label htmlFor="override-reason" className="label">
                                        Alasan (min. 8 karakter)
                                    </label>
                                    <input
                                        id="override-reason"
                                        type="text"
                                        placeholder="QR pada KTM tergores"
                                        value={overrideReason}
                                        onChange={(e) => setOverrideReason(e.target.value)}
                                        className="field"
                                        required
                                    />
                                </div>
                                <Button
                                    type="submit"
                                    className="w-full"
                                    icon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
                                >
                                    Terbitkan Token Darurat
                                </Button>
                            </form>
                        </Card>
                    </div>
                </section>

                {/* 3. PARTISIPASI & DATA */}
                <section aria-labelledby="section-data" className="space-y-3">
                    <h2 id="section-data" className="section-label">
                        Partisipasi &amp; Data
                    </h2>

                    <Card className="p-5 sm:p-6">
                        <CardHeader title="Partisipasi per Jurusan & Kelas" />
                        {participation.length === 0 ? (
                            <p className="mt-3 text-sm text-muted">Belum ada data DPT.</p>
                        ) : (
                            <div className="mt-4 overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-line text-left text-[11px] font-bold tracking-widest uppercase text-muted">
                                            <th scope="col" className="py-2 pr-4">
                                                Jurusan
                                            </th>
                                            <th scope="col" className="py-2 pr-4">
                                                Kelas
                                            </th>
                                            <th scope="col" className="py-2 pr-4 text-right">
                                                Memilih
                                            </th>
                                            <th scope="col" className="py-2 pr-4 text-right">
                                                Total
                                            </th>
                                            <th scope="col" className="py-2 text-right">
                                                Partisipasi
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {participation.map((row) => {
                                            const pct = row.total > 0 ? (row.voted / row.total) * 100 : 0;
                                            return (
                                                <tr
                                                    key={`${row.major}-${row.class_group}`}
                                                    className="border-b border-line/70 last:border-0"
                                                >
                                                    <td className="py-2 pr-4 text-ink">{row.major}</td>
                                                    <td className="py-2 pr-4 font-mono text-ink-soft">
                                                        {row.class_group}
                                                    </td>
                                                    <td className="py-2 pr-4 text-right font-semibold tabular-nums text-success">
                                                        {row.voted}
                                                    </td>
                                                    <td className="py-2 pr-4 text-right tabular-nums text-ink-soft">
                                                        {row.total}
                                                    </td>
                                                    <td className="py-2 text-right tabular-nums text-ink-soft">
                                                        {pct.toFixed(1)}%
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>

                    <Card className="space-y-3 p-5 sm:p-6">
                        <CardHeader
                            title="Backup & Berita Acara"
                            description="Simpan salinan database atau unduh rekapitulasi untuk berita acara."
                        />
                        <div className="flex flex-wrap gap-2">
                            <Button
                                tone="secondary"
                                onClick={handleBackup}
                                icon={<Database className="h-4 w-4" aria-hidden="true" />}
                            >
                                Backup SQLite
                            </Button>
                            <LinkButton
                                href="/kpr/export-csv"
                                icon={<Download className="h-4 w-4" aria-hidden="true" />}
                            >
                                Unduh Berita Acara (CSV)
                            </LinkButton>
                        </div>
                    </Card>
                </section>

                {/* 4. KEAMANAN & AUDIT */}
                <section aria-labelledby="section-audit" className="space-y-3">
                    <h2 id="section-audit" className="section-label">
                        Keamanan &amp; Audit
                    </h2>
                    <Card className="p-5 sm:p-6">
                        <CardHeader
                            title="Log Audit Keamanan"
                            description="15 aktivitas terakhir panitia, terbaru di atas."
                            actions={<Archive className="h-5 w-5 text-muted" aria-hidden="true" />}
                        />
                        <ul className="mt-4 space-y-1.5 text-xs">
                            {auditLogs.map((log) => (
                                <li
                                    key={log.id}
                                    className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-cream px-3 py-2"
                                >
                                    <span className="flex min-w-0 items-baseline gap-2">
                                        <ClipboardList className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                                        <strong className="font-mono text-[11px] tracking-wide text-ink-soft">
                                            [{log.action}]
                                        </strong>
                                        <span className="text-ink">{log.description}</span>
                                    </span>
                                    <time className="shrink-0 font-mono text-[11px] text-muted">{log.created_at}</time>
                                </li>
                            ))}
                            {auditLogs.length === 0 && <li className="text-sm text-muted">Belum ada aktivitas.</li>}
                        </ul>
                    </Card>
                </section>
            </main>
        </div>
    );
}
