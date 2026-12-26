import React, { useState } from 'react';
import { router, Link } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { CandidatePhoto } from '../../components/CandidatePhoto';
import { csrfHeaders, csrfHeadersForUpload } from '../../lib/csrf';

interface CandidateItem {
    id: number;
    candidate_number: number;
    president_name: string;
    vice_president_name: string;
    vision: string;
    mission: string;
    photo_path: string;
}

interface Props {
    candidates: CandidateItem[];
}

export default function AdminCandidates({ candidates }: Props) {
    const [items, setItems] = useState<CandidateItem[]>(candidates);
    const [notice, setNotice] = useState<string | null>(null);
    const [uploadingId, setUploadingId] = useState<number | null>(null);

    const handleChange = (id: number, field: keyof CandidateItem, value: string) => {
        setItems((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
    };

    const handleSave = async (candidate: CandidateItem) => {
        const res = await fetch(`/api/kpr/candidates/${candidate.id}`, {
            method: 'PATCH',
            headers: csrfHeaders(),
            body: JSON.stringify({
                president_name: candidate.president_name,
                vice_president_name: candidate.vice_president_name,
                vision: candidate.vision,
                mission: candidate.mission,
            }),
        });
        const data = await res.json().catch(() => ({ ok: false, message: 'Respons tidak valid.' }));
        setNotice(
            res.ok && data.ok
                ? `Paslon 0${candidate.candidate_number} disimpan.`
                : `Gagal: ${data.message || res.status}`,
        );
        if (res.ok && data.ok) router.reload();
    };

    const handlePhoto = async (candidate: CandidateItem, file: File | null) => {
        if (!file) return;
        setUploadingId(candidate.id);
        const body = new FormData();
        body.append('photo', file);
        try {
            const res = await fetch(`/api/kpr/candidates/${candidate.id}/photo`, {
                method: 'POST',
                headers: csrfHeadersForUpload(),
                body,
            });
            const data = await res.json().catch(() => ({ ok: false, message: 'Respons tidak valid.' }));
            setNotice(
                res.ok && data.ok
                    ? `Foto paslon 0${candidate.candidate_number} diperbarui.`
                    : `Gagal unggah: ${data.message || res.status}`,
            );
            if (res.ok && data.ok) router.reload();
        } finally {
            setUploadingId(null);
        }
    };

    const handleLogout = async () => {
        await fetch('/api/kpr/logout', { method: 'POST', headers: csrfHeaders() });
        window.location.href = '/kpr/login';
    };

    return (
        <div className="min-h-screen bg-[#F8F6F0] text-[#0F172A]">
            <GreekHeader subtitle="MANAJEMEN PASANGAN CALON" />

            <main className="max-w-6xl mx-auto p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-3 text-sm font-semibold">
                        <Link href="/kpr/dashboard" className="underline underline-offset-2">
                            Dashboard
                        </Link>
                        <Link href="/kpr/voters" className="underline underline-offset-2">
                            DPT
                        </Link>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                    >
                        Keluar (Logout)
                    </button>
                </div>

                {notice && (
                    <div className="bg-amber-50 border border-[#D4AF37] text-slate-900 px-4 py-3 rounded-xl text-sm font-medium">
                        {notice}
                    </div>
                )}

                {items.map((candidate) => (
                    <section
                        key={candidate.id}
                        className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4"
                    >
                        <h2 className="font-serif text-xl font-bold">Paslon 0{candidate.candidate_number}</h2>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <div className="aspect-[4/3] w-full rounded-xl bg-slate-100 overflow-hidden border border-slate-200">
                                    <CandidatePhoto
                                        number={candidate.candidate_number}
                                        name={candidate.president_name}
                                        photoPath={candidate.photo_path}
                                    />
                                </div>
                                <label className="block text-xs font-bold uppercase">Unggah foto baru</label>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={(e) => handlePhoto(candidate, e.target.files?.[0] ?? null)}
                                    disabled={uploadingId === candidate.id}
                                    className="w-full text-xs"
                                />
                                {uploadingId === candidate.id && (
                                    <p className="text-xs text-slate-500">Mengunggah...</p>
                                )}
                            </div>

                            <div className="md:col-span-2 space-y-3 text-sm">
                                <div>
                                    <label className="block text-xs font-bold uppercase mb-1">Nama Presiden</label>
                                    <input
                                        type="text"
                                        value={candidate.president_name}
                                        onChange={(e) => handleChange(candidate.id, 'president_name', e.target.value)}
                                        className="w-full border rounded-xl px-3 py-2"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase mb-1">Nama Wakil</label>
                                    <input
                                        type="text"
                                        value={candidate.vice_president_name}
                                        onChange={(e) =>
                                            handleChange(candidate.id, 'vice_president_name', e.target.value)
                                        }
                                        className="w-full border rounded-xl px-3 py-2"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase mb-1">Visi</label>
                                    <textarea
                                        value={candidate.vision}
                                        onChange={(e) => handleChange(candidate.id, 'vision', e.target.value)}
                                        className="w-full border rounded-xl px-3 py-2"
                                        rows={3}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase mb-1">Misi</label>
                                    <textarea
                                        value={candidate.mission}
                                        onChange={(e) => handleChange(candidate.id, 'mission', e.target.value)}
                                        className="w-full border rounded-xl px-3 py-2"
                                        rows={4}
                                    />
                                </div>
                                <button
                                    onClick={() => handleSave(candidate)}
                                    className="w-full py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold border border-[#D4AF37]"
                                >
                                    Simpan Paslon 0{candidate.candidate_number}
                                </button>
                            </div>
                        </div>
                    </section>
                ))}
            </main>
        </div>
    );
}
