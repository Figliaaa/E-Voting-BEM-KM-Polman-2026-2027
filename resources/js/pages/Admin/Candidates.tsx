import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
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
    const [newForm, setNewForm] = useState({ president_name: '', vice_president_name: '' });
    const [adding, setAdding] = useState(false);

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        setAdding(true);
        try {
            const res = await fetch('/api/kpr/candidates', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify(newForm),
            });
            const data = await res.json().catch(() => ({ ok: false, message: 'Respons tidak valid.' }));
            if (!res.ok || !data.ok) {
                setNotice(`Gagal: ${data.message || res.status}`);
                return;
            }
            setNotice(`Paslon nomor urut 0${data.candidate_number} ditambahkan.`);
            setNewForm({ president_name: '', vice_president_name: '' });
            router.reload();
        } finally {
            setAdding(false);
        }
    };

    const handleDelete = async (candidate: CandidateItem) => {
        if (!confirm(`Hapus Paslon 0${candidate.candidate_number} (${candidate.president_name})?`)) return;
        const res = await fetch(`/api/kpr/candidates/${candidate.id}`, {
            method: 'DELETE',
            headers: csrfHeaders(),
            body: JSON.stringify({}),
        });
        const data = await res.json().catch(() => ({ ok: false, message: 'Respons tidak valid.' }));
        if (!res.ok || !data.ok) {
            setNotice(`Gagal: ${data.message || res.status}`);
            return;
        }
        setNotice(`Paslon 0${candidate.candidate_number} dihapus.`);
        router.reload();
    };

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
                <AdminNav active="/kpr/candidates" onLogout={handleLogout} />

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
                        <div className="flex items-center justify-between gap-3">
                            <h2 className="font-serif text-xl font-bold">Paslon 0{candidate.candidate_number}</h2>
                            <button
                                onClick={() => handleDelete(candidate)}
                                className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold"
                            >
                                Hapus Paslon
                            </button>
                        </div>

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

                <section className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                    <div>
                        <h2 className="font-serif text-xl font-bold">Tambah Pasangan Calon</h2>
                        <p className="text-xs text-slate-500 mt-1">
                            Nomor urut otomatis mengikuti nomor tertinggi + 1. Minimal harus ada 1 paslon; bila hanya 1
                            paslon, pemilih otomatis melawan <strong>KOTAK KOSONG</strong>.
                        </p>
                    </div>
                    <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                        <input
                            type="text"
                            placeholder="Nama calon presiden"
                            value={newForm.president_name}
                            onChange={(e) => setNewForm({ ...newForm, president_name: e.target.value })}
                            className="border rounded-xl px-3 py-2"
                            required
                        />
                        <input
                            type="text"
                            placeholder="Nama calon wakil presiden"
                            value={newForm.vice_president_name}
                            onChange={(e) => setNewForm({ ...newForm, vice_president_name: e.target.value })}
                            className="border rounded-xl px-3 py-2"
                            required
                        />
                        <button
                            type="submit"
                            disabled={adding}
                            className="py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold border border-[#D4AF37] disabled:opacity-60"
                        >
                            {adding ? 'Menambahkan...' : 'Tambah Paslon'}
                        </button>
                    </form>
                </section>
            </main>
        </div>
    );
}
