import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GreekHeader, MeanderDivider } from '../../components/GreekDecorations';
import { QRScanner } from '../../components/QRScanner';
import { CandidatePhoto } from '../../components/CandidatePhoto';
import { Button, Card, Notice } from '../../components/ui';
import { csrfHeaders } from '../../lib/csrf';
import { AlertTriangle, ArrowRight, Check, ShieldCheck, Ticket, Vote } from 'lucide-react';

interface ActiveSession {
    id: number;
    session_code: string;
    name: string;
    location: string;
    status: string;
}

interface Candidate {
    id: number;
    candidate_number: number;
    president_name: string;
    vice_president_name: string;
    vision: string;
    mission: string;
    photo_path: string;
}

interface VoterInfo {
    nim: string;
    name: string;
    major: string;
    class_group: string;
}

interface Props {
    activeSession: ActiveSession | null;
    candidates: Candidate[];
    boothIdentifier: string;
    blankOptionAllowed: boolean;
}

type BoothStep = 'SCAN' | 'CONFIRM' | 'VOTE' | 'SUCCESS';

const stepOrder: BoothStep[] = ['SCAN', 'CONFIRM', 'VOTE', 'SUCCESS'];
const stepLabels: Record<BoothStep, string> = {
    SCAN: 'Verifikasi KTM',
    CONFIRM: 'Konfirmasi',
    VOTE: 'Memilih',
    SUCCESS: 'Selesai',
};

const StepIndicator: React.FC<{ step: BoothStep }> = ({ step }) => {
    const currentIndex = stepOrder.indexOf(step);
    return (
        <ol className="mx-auto flex max-w-md items-center justify-between gap-2" aria-label="Langkah memilih">
            {stepOrder.slice(0, 3).map((item, index) => {
                const isDone = index < currentIndex;
                const isCurrent = index === currentIndex;
                return (
                    <li key={item} className="flex flex-1 items-center gap-2">
                        <span
                            aria-current={isCurrent ? 'step' : undefined}
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                                isDone
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : isCurrent
                                      ? 'border-ink bg-ink text-gold'
                                      : 'border-line bg-paper text-muted'
                            }`}
                        >
                            {isDone ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
                        </span>
                        <span
                            className={`hidden text-xs font-semibold sm:inline ${isCurrent ? 'text-ink' : 'text-muted'}`}
                        >
                            {stepLabels[item]}
                        </span>
                        {index < 2 && <span className="h-px flex-1 bg-line" aria-hidden="true" />}
                    </li>
                );
            })}
        </ol>
    );
};

export default function BoothIndex({ activeSession, candidates, boothIdentifier, blankOptionAllowed }: Props) {
    const [step, setStep] = useState<BoothStep>('SCAN');
    const [voterToken, setVoterToken] = useState<string>('');
    const [voter, setVoter] = useState<VoterInfo | null>(null);
    const [sessionName, setSessionName] = useState<string>(activeSession?.name ?? '');
    const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
    const [selectedBlank, setSelectedBlank] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [countdown, setCountdown] = useState<number>(4);
    const [manualToken, setManualToken] = useState<string>('');
    const [showManual, setShowManual] = useState<boolean>(false);
    const [scanKey, setScanKey] = useState<number>(0);

    // Proteksi Mode Kiosk: Blokir klik kanan & tombol Back browser
    useEffect(() => {
        const preventContext = (e: MouseEvent) => e.preventDefault();
        window.history.pushState(null, '', window.location.href);
        const preventBack = () => window.history.pushState(null, '', window.location.href);

        document.addEventListener('contextmenu', preventContext);
        window.addEventListener('popstate', preventBack);
        return () => {
            document.removeEventListener('contextmenu', preventContext);
            window.removeEventListener('popstate', preventBack);
        };
    }, []);

    // Auto-Reset 4 detik setelah layar sukses
    useEffect(() => {
        if (step !== 'SUCCESS') return;
        setCountdown(4);
        const timer = setInterval(() => {
            setCountdown((prev) => {
                if (prev <= 1) {
                    clearInterval(timer);
                    resetBooth();
                    return 4;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [step]);

    const resetBooth = () => {
        setVoterToken('');
        setVoter(null);
        setSelectedCandidate(null);
        setSelectedBlank(false);
        setErrorMsg(null);
        setManualToken('');
        setScanKey((prev) => prev + 1);
        setStep('SCAN');
    };

    const handleQrScanned = async (rawText: string) => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch('/api/booth/verify-qr', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ qr_raw: rawText, booth_identifier: boothIdentifier }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                setErrorMsg(data.message || 'Validasi QR gagal.');
                return;
            }
            setVoterToken(data.voter_token);
            setVoter(data.voter);
            setSessionName(data.session_name);
            setStep('CONFIRM');
        } catch {
            setErrorMsg('Gagal terhubung ke server lokal KPR.');
        } finally {
            setLoading(false);
        }
    };

    const handleTokenSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
        e.preventDefault();
        const token = manualToken.trim();
        if (!token) return;
        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch('/api/booth/verify-token', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ voter_token: token }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                setErrorMsg(data.message || 'Token darurat tidak valid.');
                return;
            }
            setVoterToken(data.voter_token);
            setVoter(data.voter);
            setSessionName(data.session_name);
            setStep('CONFIRM');
        } catch {
            setErrorMsg('Gagal terhubung ke server lokal KPR.');
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmVote = async () => {
        if ((!selectedCandidate && !selectedBlank) || !voterToken) return;
        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch('/api/booth/submit-vote', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify(
                    selectedBlank
                        ? { voter_token: voterToken, is_blank: true }
                        : { voter_token: voterToken, candidate_id: selectedCandidate?.id },
                ),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                setErrorMsg(data.message || 'Gagal menyimpan suara.');
                return;
            }
            setStep('SUCCESS');
        } catch {
            setErrorMsg('Terjadi gangguan jaringan saat mengirim suara.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen select-none flex-col bg-cream text-ink">
            <GreekHeader subtitle={`${boothIdentifier} · ${activeSession ? activeSession.name : 'Sesi ditutup'}`} />

            <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
                {!activeSession ? (
                    <Card className="mx-auto w-full max-w-lg p-8 text-center">
                        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                        </span>
                        <h2 className="font-display text-xl font-semibold text-ink">Bilik Suara Belum Dibuka</h2>
                        <p className="mt-2 text-sm text-muted">
                            Menunggu Panitia KPR mengaktifkan sesi pemilihan pada lokasi dan waktu yang dijadwalkan.
                        </p>
                    </Card>
                ) : (
                    <AnimatePresence mode="wait">
                        {/* LANGKAH 1: SCAN QR KTM */}
                        {step === 'SCAN' && (
                            <motion.div
                                key="scan"
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -12 }}
                                className="space-y-6 text-center"
                            >
                                <StepIndicator step={step} />

                                <div>
                                    <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                                        Selamat Datang di Bilik Suara Digital
                                    </h2>
                                    <p className="mx-auto mt-2 max-w-lg text-sm text-muted sm:text-base">
                                        Pindai QR Code Kartu Tanda Mahasiswa (KTM) Anda untuk memulai.
                                    </p>
                                </div>

                                <QRScanner onScanSuccess={handleQrScanned} resetKey={scanKey} />

                                <div className="mx-auto max-w-md">
                                    <button
                                        type="button"
                                        onClick={() => setShowManual((prev) => !prev)}
                                        aria-expanded={showManual}
                                        aria-controls="manual-token-form"
                                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ink-soft underline underline-offset-4 hover:text-ink"
                                    >
                                        <Ticket className="h-4 w-4" aria-hidden="true" />
                                        {showManual
                                            ? 'Tutup input token darurat'
                                            : 'QR KTM rusak? Masukkan token darurat'}
                                    </button>
                                    {showManual && (
                                        <form
                                            id="manual-token-form"
                                            onSubmit={handleTokenSubmit}
                                            className="mt-3 space-y-3 rounded-xl border border-line bg-paper p-4 text-left shadow-sm"
                                        >
                                            <div>
                                                <label htmlFor="manual-token" className="label">
                                                    Token Darurat dari Panitia KPR
                                                </label>
                                                <input
                                                    id="manual-token"
                                                    type="text"
                                                    value={manualToken}
                                                    onChange={(e) => setManualToken(e.target.value)}
                                                    placeholder="Tempel token darurat di sini"
                                                    className="field font-mono"
                                                    autoComplete="off"
                                                    required
                                                />
                                            </div>
                                            <Button type="submit" disabled={loading} className="w-full">
                                                {loading ? 'Memverifikasi…' : 'Gunakan Token Darurat'}
                                            </Button>
                                        </form>
                                    )}
                                </div>

                                {loading && (
                                    <p role="status" className="animate-pulse text-sm font-medium text-ink-soft">
                                        Memverifikasi data DPT…
                                    </p>
                                )}

                                {errorMsg && (
                                    <div className="mx-auto max-w-lg space-y-3">
                                        <Notice tone="error">{errorMsg}</Notice>
                                        <Button tone="danger" onClick={resetBooth} className="w-full">
                                            Coba Scan Ulang
                                        </Button>
                                    </div>
                                )}
                            </motion.div>
                        )}

                        {/* LANGKAH 2: KONFIRMASI IDENTITAS PEMILIH */}
                        {step === 'CONFIRM' && voter && (
                            <motion.div
                                key="confirm"
                                initial={{ opacity: 0, scale: 0.98 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0 }}
                                className="mx-auto w-full max-w-xl space-y-4"
                            >
                                <StepIndicator step={step} />
                                <Card className="w-full p-6 sm:p-8">
                                    <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] uppercase text-gold-deep">
                                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                                        Verifikasi Identitas DPT
                                    </p>
                                    <h2 className="mt-1 font-display text-2xl font-semibold text-ink">
                                        Konfirmasi Data Pemilih
                                    </h2>
                                    <MeanderDivider />

                                    <dl className="my-6 space-y-3 text-sm">
                                        {[
                                            ['Nama Lengkap', voter.name, false],
                                            ['NIM', voter.nim, true],
                                            ['Jurusan / Kelas', `${voter.major} (${voter.class_group})`, false],
                                            ['Lokasi Sesi', sessionName, false],
                                        ].map(([label, value, mono]) => (
                                            <div
                                                key={String(label)}
                                                className="flex items-baseline justify-between gap-4 border-b border-line/70 pb-2 last:border-0"
                                            >
                                                <dt className="text-muted">{label}</dt>
                                                <dd
                                                    className={`text-right font-semibold text-ink ${mono ? 'font-mono' : ''}`}
                                                >
                                                    {value}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>

                                    <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                                        <Button tone="secondary" onClick={resetBooth} className="flex-1">
                                            Bukan Saya (Batal)
                                        </Button>
                                        <Button
                                            onClick={() => setStep('VOTE')}
                                            className="flex-1"
                                            icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                                        >
                                            Benar, Lanjut Memilih
                                        </Button>
                                    </div>
                                </Card>
                            </motion.div>
                        )}

                        {/* LANGKAH 3: SURAT SUARA DIGITAL */}
                        {step === 'VOTE' && (
                            <motion.div
                                key="vote"
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                className="space-y-6"
                            >
                                <StepIndicator step={step} />

                                <div className="text-center">
                                    <span className="flex items-center justify-center gap-2 text-[11px] font-bold tracking-[0.16em] uppercase text-gold-deep">
                                        <Vote className="h-4 w-4" aria-hidden="true" />
                                        Surat Suara Resmi · Rahasia Terjamin
                                    </span>
                                    <h2 className="mt-1 font-display text-2xl font-semibold text-ink sm:text-3xl">
                                        Pilih Pasangan Calon Presiden KM
                                    </h2>
                                </div>

                                <div
                                    role="radiogroup"
                                    aria-label="Pilihan pasangan calon"
                                    className="grid grid-cols-1 gap-4 md:grid-cols-2"
                                >
                                    {candidates.map((c) => {
                                        const selected = selectedCandidate?.id === c.id;
                                        return (
                                            <div
                                                key={c.id}
                                                role="radio"
                                                aria-checked={selected}
                                                tabIndex={0}
                                                onClick={() => {
                                                    setSelectedCandidate(c);
                                                    setSelectedBlank(false);
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        setSelectedCandidate(c);
                                                        setSelectedBlank(false);
                                                    }
                                                }}
                                                className={`cursor-pointer rounded-2xl border-2 bg-paper p-5 shadow-sm transition-all duration-150 ${
                                                    selected
                                                        ? 'border-ink ring-2 ring-ink/20'
                                                        : 'border-line hover:border-ink/40'
                                                }`}
                                            >
                                                <div className="mb-4 flex items-center justify-between gap-2">
                                                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink font-display text-lg font-semibold text-gold">
                                                        0{c.candidate_number}
                                                    </span>
                                                    <span className="rounded-full border border-line bg-cream px-3 py-1 text-[11px] font-semibold tracking-wide uppercase text-ink-soft">
                                                        Nomor Urut {c.candidate_number}
                                                    </span>
                                                </div>

                                                <div className="mb-4 aspect-4/3 w-full overflow-hidden rounded-xl border border-line bg-cream">
                                                    <CandidatePhoto
                                                        number={c.candidate_number}
                                                        name={c.president_name}
                                                        photoPath={c.photo_path}
                                                    />
                                                </div>

                                                <h3 className="font-display text-lg font-semibold text-ink">
                                                    {c.president_name}
                                                </h3>
                                                <p className="mb-2 text-sm font-semibold text-gold-deep">
                                                    Wakil: {c.vice_president_name}
                                                </p>
                                                <p className="line-clamp-3 text-xs text-muted">{c.vision}</p>

                                                <Button
                                                    type="button"
                                                    tone={selected ? 'primary' : 'secondary'}
                                                    onClick={() => {
                                                        setSelectedCandidate(c);
                                                        setSelectedBlank(false);
                                                    }}
                                                    className="mt-4 w-full"
                                                >
                                                    {selected ? 'Terpilih' : `Pilih Paslon 0${c.candidate_number}`}
                                                </Button>
                                            </div>
                                        );
                                    })}

                                    {blankOptionAllowed && (
                                        <div
                                            role="radio"
                                            aria-checked={selectedBlank}
                                            tabIndex={0}
                                            onClick={() => {
                                                setSelectedBlank(true);
                                                setSelectedCandidate(null);
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    setSelectedBlank(true);
                                                    setSelectedCandidate(null);
                                                }
                                            }}
                                            className={`flex cursor-pointer flex-col rounded-2xl border-2 bg-paper p-5 shadow-sm transition-all duration-150 ${
                                                selectedBlank
                                                    ? 'border-ink ring-2 ring-ink/20'
                                                    : 'border-line hover:border-ink/40'
                                            }`}
                                        >
                                            <div className="mb-4 flex items-center justify-between gap-2">
                                                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-line font-display text-lg font-semibold text-ink-soft">
                                                    —
                                                </span>
                                                <span className="rounded-full border border-line bg-cream px-3 py-1 text-[11px] font-semibold tracking-wide uppercase text-ink-soft">
                                                    Pilihan Kosong
                                                </span>
                                            </div>

                                            <div className="mb-4 flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-cream">
                                                <span className="font-display text-xl font-semibold text-muted">
                                                    KOTAK KOSONG
                                                </span>
                                            </div>

                                            <h3 className="font-display text-lg font-semibold text-ink">
                                                Kotak Kosong
                                            </h3>
                                            <p className="mt-2 text-xs text-muted">
                                                Pilih ini bila Anda tidak memilih pasangan calon yang tersedia.
                                            </p>

                                            <Button
                                                type="button"
                                                tone={selectedBlank ? 'primary' : 'secondary'}
                                                onClick={() => {
                                                    setSelectedBlank(true);
                                                    setSelectedCandidate(null);
                                                }}
                                                className="mt-auto w-full"
                                            >
                                                {selectedBlank ? 'Terpilih' : 'Pilih Kotak Kosong'}
                                            </Button>
                                        </div>
                                    )}
                                </div>

                                {/* Modal Konfirmasi Pilihan */}
                                {(selectedCandidate || selectedBlank) && (
                                    <div
                                        className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4"
                                        role="dialog"
                                        aria-modal="true"
                                        aria-labelledby="confirm-choice-title"
                                    >
                                        <div className="w-full max-w-md rounded-2xl border border-line bg-paper p-6 text-center shadow-xl">
                                            <h3
                                                id="confirm-choice-title"
                                                className="font-display text-xl font-semibold text-ink"
                                            >
                                                Konfirmasi Pilihan Anda
                                            </h3>
                                            <p className="mt-2 text-sm text-muted">
                                                {selectedBlank ? (
                                                    <>
                                                        Anda akan memberikan suara untuk{' '}
                                                        <strong className="text-ink">KOTAK KOSONG</strong>.
                                                    </>
                                                ) : (
                                                    <>
                                                        Anda akan memberikan suara untuk{' '}
                                                        <strong className="text-ink">
                                                            Paslon 0{selectedCandidate?.candidate_number} (
                                                            {selectedCandidate?.president_name})
                                                        </strong>
                                                        .
                                                    </>
                                                )}{' '}
                                                Pilihan tidak dapat diubah setelah dikirim.
                                            </p>
                                            {errorMsg && (
                                                <div className="mt-3">
                                                    <Notice tone="error">{errorMsg}</Notice>
                                                </div>
                                            )}
                                            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                                                <Button
                                                    tone="secondary"
                                                    disabled={loading}
                                                    onClick={() => {
                                                        setSelectedCandidate(null);
                                                        setSelectedBlank(false);
                                                    }}
                                                    className="flex-1"
                                                >
                                                    Ubah Pilihan
                                                </Button>
                                                <Button
                                                    disabled={loading}
                                                    onClick={handleConfirmVote}
                                                    className="flex-1"
                                                >
                                                    {loading ? 'Menyimpan…' : 'Ya, Sah & Kirim'}
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </motion.div>
                        )}

                        {/* LANGKAH 4: LAYAR SUKSES & AUTO-RESET 4 DETIK */}
                        {step === 'SUCCESS' && (
                            <motion.div
                                key="success"
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="mx-auto w-full max-w-lg rounded-2xl border border-line bg-paper p-8 text-center shadow-sm sm:p-10"
                            >
                                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                                    <Check className="h-8 w-8" aria-hidden="true" />
                                </div>
                                <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                                    Suara Anda Telah Tercatat
                                </h2>
                                <p className="mt-2 text-sm text-muted">
                                    Terima kasih telah berpartisipasi dalam PEMIRA Presiden KM POLMAN 2026–2027.
                                    Identitas dan pilihan Anda dipisahkan secara anonim.
                                </p>
                                <div className="mt-6 inline-block rounded-full border border-line bg-cream px-4 py-2 text-xs font-semibold text-ink-soft">
                                    Layar kembali siaga dalam {countdown} detik…
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                )}
            </main>
        </div>
    );
}
