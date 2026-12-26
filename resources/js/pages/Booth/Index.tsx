import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GreekHeader, MeanderDivider } from '../../components/GreekDecorations';
import { QRScanner } from '../../components/QRScanner';
import { CandidatePhoto } from '../../components/CandidatePhoto';
import { csrfHeaders } from '../../lib/csrf';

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

    const handleTokenSubmit = async (e: React.FormEvent) => {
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
        <div className="min-h-screen bg-[#F8F6F0] text-[#0F172A] flex flex-col select-none">
            <GreekHeader subtitle={`${boothIdentifier} • ${activeSession ? activeSession.name : 'SESI DITUTUP'}`} />

            <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 flex flex-col justify-center">
                {!activeSession ? (
                    <div className="bg-white border-2 border-[#D4AF37] rounded-2xl p-10 text-center shadow-lg">
                        <h2 className="font-serif text-2xl font-bold text-[#0F172A] mb-2">Bilik Suara Belum Dibuka</h2>
                        <p className="text-slate-600">
                            Menunggu Panitia KPR mengaktifkan Sesi Pemilihan pada lokasi dan waktu yang dijadwalkan.
                        </p>
                    </div>
                ) : (
                    <AnimatePresence mode="wait">
                        {/* LANGKAH 1: SCAN QR KTM */}
                        {step === 'SCAN' && (
                            <motion.div
                                key="scan"
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -12 }}
                                className="text-center space-y-6"
                            >
                                <div>
                                    <h2 className="font-serif text-3xl font-bold text-[#0F172A]">
                                        Selamat Datang di Bilik Suara Digital
                                    </h2>
                                    <p className="text-slate-600 mt-1">
                                        Silakan pindai QR Code Kartu Tanda Mahasiswa (KTM) Anda untuk memulai.
                                    </p>
                                </div>

                                <QRScanner onScanSuccess={handleQrScanned} resetKey={scanKey} />

                                <div className="max-w-md mx-auto">
                                    <button
                                        type="button"
                                        onClick={() => setShowManual((prev) => !prev)}
                                        className="text-xs font-semibold text-[#0F172A] underline underline-offset-2"
                                    >
                                        {showManual
                                            ? 'Tutup Input Token Darurat'
                                            : 'QR KTM Rusak? Masukkan Token Darurat'}
                                    </button>
                                    {showManual && (
                                        <form onSubmit={handleTokenSubmit} className="mt-3 space-y-3 text-left">
                                            <label htmlFor="manual-token" className="block text-xs font-bold uppercase">
                                                Token Darurat dari Panitia KPR
                                            </label>
                                            <input
                                                id="manual-token"
                                                type="text"
                                                value={manualToken}
                                                onChange={(e) => setManualToken(e.target.value)}
                                                placeholder="Tempel token darurat di sini"
                                                className="w-full border rounded-xl px-3 py-2 font-mono text-sm"
                                                autoComplete="off"
                                                required
                                            />
                                            <button
                                                type="submit"
                                                disabled={loading}
                                                className="w-full py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] border border-[#D4AF37] font-bold disabled:opacity-60"
                                            >
                                                {loading ? 'Memverifikasi...' : 'Gunakan Token Darurat'}
                                            </button>
                                        </form>
                                    )}
                                </div>

                                {loading && (
                                    <p className="text-sm font-medium text-[#0F172A] animate-pulse">
                                        Memverifikasi data DPT...
                                    </p>
                                )}

                                {errorMsg && (
                                    <div className="max-w-lg mx-auto bg-red-50 border border-red-300 text-red-800 px-4 py-3 rounded-xl text-sm">
                                        <p className="font-semibold mb-2">{errorMsg}</p>
                                        <button
                                            onClick={resetBooth}
                                            className="px-4 py-1.5 bg-red-700 text-white rounded-lg text-xs font-semibold"
                                        >
                                            Coba Scan Ulang
                                        </button>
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
                                className="max-w-xl mx-auto w-full bg-white border-2 border-[#D4AF37] rounded-2xl p-8 shadow-xl"
                            >
                                <p className="text-xs uppercase tracking-widest text-[#D4AF37] font-bold">
                                    Verifikasi Identitas DPT
                                </p>
                                <h2 className="font-serif text-2xl font-bold mt-1">Konfirmasi Data Pemilih</h2>
                                <MeanderDivider />

                                <div className="space-y-3 text-sm my-6">
                                    <div className="flex justify-between py-2 border-b border-slate-100">
                                        <span className="text-slate-500">Nama Lengkap</span>
                                        <span className="font-bold text-[#0F172A]">{voter.name}</span>
                                    </div>
                                    <div className="flex justify-between py-2 border-b border-slate-100">
                                        <span className="text-slate-500">NIM</span>
                                        <span className="font-mono font-bold text-[#0F172A]">{voter.nim}</span>
                                    </div>
                                    <div className="flex justify-between py-2 border-b border-slate-100">
                                        <span className="text-slate-500">Jurusan / Kelas</span>
                                        <span className="font-semibold text-[#0F172A]">
                                            {voter.major} ({voter.class_group})
                                        </span>
                                    </div>
                                    <div className="flex justify-between py-2">
                                        <span className="text-slate-500">Lokasi Sesi</span>
                                        <span className="font-semibold text-[#0F172A]">{sessionName}</span>
                                    </div>
                                </div>

                                <div className="flex gap-3 mt-6">
                                    <button
                                        onClick={resetBooth}
                                        className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                                    >
                                        Bukan Saya (Batal)
                                    </button>
                                    <button
                                        onClick={() => setStep('VOTE')}
                                        className="flex-1 py-3 rounded-xl bg-[#0F172A] text-[#D4AF37] border border-[#D4AF37] font-bold hover:bg-slate-900"
                                    >
                                        Benar, Lanjut ke Bilik Suara
                                    </button>
                                </div>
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
                                <div className="text-center">
                                    <span className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] font-bold">
                                        Surat Suara Resmi • Rahasia Terjamin
                                    </span>
                                    <h2 className="font-serif text-3xl font-bold mt-1">
                                        Pilih Pasangan Calon Presiden KM
                                    </h2>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {candidates.map((c) => (
                                        <div
                                            key={c.id}
                                            onClick={() => {
                                                setSelectedCandidate(c);
                                                setSelectedBlank(false);
                                            }}
                                            className={`cursor-pointer rounded-2xl bg-white p-6 border-2 transition-all shadow-md ${
                                                selectedCandidate?.id === c.id
                                                    ? 'border-[#D4AF37] ring-4 ring-[#D4AF37]/30'
                                                    : 'border-slate-200 hover:border-[#D4AF37]/60'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between mb-4">
                                                <span className="w-12 h-12 rounded-full bg-[#0F172A] text-[#D4AF37] font-serif text-2xl font-bold flex items-center justify-center border-2 border-[#D4AF37]">
                                                    0{c.candidate_number}
                                                </span>
                                                <span className="text-xs uppercase tracking-wider px-3 py-1 rounded-full bg-[#F8F6F0] border border-[#D4AF37]/40 font-semibold">
                                                    Paslon Nomor Urut {c.candidate_number}
                                                </span>
                                            </div>

                                            <div className="aspect-[4/3] w-full rounded-xl bg-slate-100 overflow-hidden mb-4 border border-slate-200">
                                                <CandidatePhoto
                                                    number={c.candidate_number}
                                                    name={c.president_name}
                                                    photoPath={c.photo_path}
                                                />
                                            </div>

                                            <h3 className="font-serif text-xl font-bold text-[#0F172A]">
                                                {c.president_name}
                                            </h3>
                                            <p className="text-sm text-[#D4AF37] font-semibold mb-3">
                                                Wakil: {c.vice_president_name}
                                            </p>
                                            <p className="text-xs text-slate-600 line-clamp-3">{c.vision}</p>

                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedCandidate(c);
                                                    setSelectedBlank(false);
                                                }}
                                                className="mt-5 w-full py-2.5 rounded-xl bg-[#0F172A] text-[#F8F6F0] font-semibold hover:bg-slate-800"
                                            >
                                                Pilih Paslon 0{c.candidate_number}
                                            </button>
                                        </div>
                                    ))}

                                    {blankOptionAllowed && (
                                        <div
                                            onClick={() => {
                                                setSelectedBlank(true);
                                                setSelectedCandidate(null);
                                            }}
                                            className={`cursor-pointer rounded-2xl bg-white p-6 border-2 transition-all shadow-md flex flex-col ${
                                                selectedBlank
                                                    ? 'border-[#D4AF37] ring-4 ring-[#D4AF37]/30'
                                                    : 'border-slate-200 hover:border-[#D4AF37]/60'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between mb-4">
                                                <span className="w-12 h-12 rounded-full bg-slate-200 text-slate-600 font-serif text-2xl font-bold flex items-center justify-center border-2 border-slate-400">
                                                    —
                                                </span>
                                                <span className="text-xs uppercase tracking-wider px-3 py-1 rounded-full bg-[#F8F6F0] border border-[#D4AF37]/40 font-semibold">
                                                    Pilihan Kosong
                                                </span>
                                            </div>

                                            <div className="aspect-[4/3] w-full rounded-xl bg-slate-100 overflow-hidden mb-4 border border-slate-200 flex items-center justify-center">
                                                <span className="font-serif text-2xl font-bold text-slate-500">
                                                    KOTAK KOSONG
                                                </span>
                                            </div>

                                            <h3 className="font-serif text-xl font-bold text-[#0F172A]">
                                                Kotak Kosong
                                            </h3>
                                            <p className="text-xs text-slate-600 mt-2">
                                                Pilih opsi ini bila Anda tidak memilih pasangan calon yang tersedia.
                                            </p>

                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedBlank(true);
                                                    setSelectedCandidate(null);
                                                }}
                                                className="mt-auto pt-5 w-full py-2.5 rounded-xl bg-slate-700 text-white font-semibold hover:bg-slate-800"
                                            >
                                                Pilih Kotak Kosong
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Modal Konfirmasi Pilihan */}
                                {(selectedCandidate || selectedBlank) && (
                                    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
                                        <div className="bg-white border-2 border-[#D4AF37] rounded-2xl max-w-md w-full p-6 text-center shadow-2xl">
                                            <h3 className="font-serif text-2xl font-bold text-[#0F172A]">
                                                Konfirmasi Pilihan Anda
                                            </h3>
                                            <p className="text-sm text-slate-600 mt-2">
                                                {selectedBlank ? (
                                                    <>
                                                        Anda akan memberikan suara untuk{' '}
                                                        <strong className="text-[#0F172A]">KOTAK KOSONG</strong>.
                                                    </>
                                                ) : (
                                                    <>
                                                        Anda akan memberikan suara untuk{' '}
                                                        <strong className="text-[#0F172A]">
                                                            Paslon Nomor Urut 0{selectedCandidate?.candidate_number} (
                                                            {selectedCandidate?.president_name})
                                                        </strong>
                                                        .
                                                    </>
                                                )}{' '}
                                                Pilihan tidak dapat diubah setelah dikirim.
                                            </p>
                                            {errorMsg && <p className="text-xs text-red-600 mt-2">{errorMsg}</p>}
                                            <div className="flex gap-3 mt-6">
                                                <button
                                                    disabled={loading}
                                                    onClick={() => {
                                                        setSelectedCandidate(null);
                                                        setSelectedBlank(false);
                                                    }}
                                                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-semibold"
                                                >
                                                    Ubah Pilihan
                                                </button>
                                                <button
                                                    disabled={loading}
                                                    onClick={handleConfirmVote}
                                                    className="flex-1 py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] border border-[#D4AF37] font-bold"
                                                >
                                                    {loading ? 'Menyimpan...' : 'Ya, Sah & Kirim'}
                                                </button>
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
                                className="max-w-lg mx-auto bg-white border-2 border-[#D4AF37] rounded-2xl p-10 text-center shadow-xl"
                            >
                                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-3xl font-bold mb-4">
                                    ✓
                                </div>
                                <h2 className="font-serif text-3xl font-bold text-[#0F172A]">
                                    Suara Anda Telah Tercatat
                                </h2>
                                <p className="text-slate-600 mt-2 text-sm">
                                    Terima kasih telah berpartisipasi dalam PEMIRA Presiden KM POLMAN 2026–2027.
                                    Identitas dan pilihan Anda dipisahkan secara anonim.
                                </p>
                                <div className="mt-6 inline-block px-4 py-2 rounded-full bg-[#F8F6F0] border border-[#D4AF37] text-xs font-semibold">
                                    Layar otomatis kembali siaga dalam {countdown} detik...
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                )}
            </main>
        </div>
    );
}
