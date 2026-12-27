import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
import { CandidatePhoto } from '../../components/CandidatePhoto';
import { Button, Card, CardHeader, Notice } from '../../components/ui';
import { csrfHeaders, csrfHeadersForUpload } from '../../lib/csrf';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';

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

    const handleAdd = async (e: React.SyntheticEvent<HTMLFormElement>) => {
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
        <div className="min-h-screen bg-cream">
            <GreekHeader subtitle="Manajemen Pasangan Calon" />

            <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
                <AdminNav active="/kpr/candidates" onLogout={handleLogout} />

                {notice && <Notice tone="info">{notice}</Notice>}

                <Card className="p-5 sm:p-6">
                    <CardHeader
                        title="Tambah Pasangan Calon"
                        description="Nomor urut otomatis mengikuti nomor tertinggi + 1. Minimal 1 paslon; bila hanya 1, pemilih melawan KOTAK KOSONG."
                    />
                    <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <label htmlFor="new-president" className="label">
                                Nama calon presiden
                            </label>
                            <input
                                id="new-president"
                                type="text"
                                value={newForm.president_name}
                                onChange={(e) => setNewForm({ ...newForm, president_name: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="new-vice" className="label">
                                Nama calon wakil
                            </label>
                            <input
                                id="new-vice"
                                type="text"
                                value={newForm.vice_president_name}
                                onChange={(e) => setNewForm({ ...newForm, vice_president_name: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div className="flex items-end">
                            <Button
                                type="submit"
                                disabled={adding}
                                className="w-full"
                                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                            >
                                {adding ? 'Menambahkan…' : 'Tambah Paslon'}
                            </Button>
                        </div>
                    </form>
                </Card>

                {items.map((candidate) => (
                    <Card key={candidate.id} className="space-y-4 p-5 sm:p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="font-display text-lg font-semibold text-ink sm:text-xl">
                                <span className="mr-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink font-display text-sm text-gold">
                                    0{candidate.candidate_number}
                                </span>
                                Paslon 0{candidate.candidate_number}
                            </h2>
                            <Button
                                tone="danger"
                                onClick={() => handleDelete(candidate)}
                                icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                                className="min-h-10 px-3 text-xs"
                            >
                                Hapus Paslon
                            </Button>
                        </div>

                        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                            <div className="space-y-2">
                                <div className="aspect-4/3 w-full overflow-hidden rounded-xl border border-line bg-cream">
                                    <CandidatePhoto
                                        number={candidate.candidate_number}
                                        name={candidate.president_name}
                                        photoPath={candidate.photo_path}
                                    />
                                </div>
                                <label htmlFor={`photo-${candidate.id}`} className="label">
                                    Unggah foto baru
                                </label>
                                <input
                                    id={`photo-${candidate.id}`}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={(e) => handlePhoto(candidate, e.target.files?.[0] ?? null)}
                                    disabled={uploadingId === candidate.id}
                                    className="w-full cursor-pointer rounded-xl border border-line bg-paper px-3 py-2 text-xs file:mr-2 file:cursor-pointer file:rounded-md file:border-0 file:bg-cream file:px-2 file:py-1 file:text-xs file:font-semibold"
                                />
                                {uploadingId === candidate.id && (
                                    <p className="flex items-center gap-2 text-xs text-muted">
                                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" /> Mengunggah…
                                    </p>
                                )}
                            </div>

                            <div className="space-y-3 md:col-span-2">
                                <div>
                                    <label htmlFor={`president-${candidate.id}`} className="label">
                                        Nama Presiden
                                    </label>
                                    <input
                                        id={`president-${candidate.id}`}
                                        type="text"
                                        value={candidate.president_name}
                                        onChange={(e) => handleChange(candidate.id, 'president_name', e.target.value)}
                                        className="field"
                                    />
                                </div>
                                <div>
                                    <label htmlFor={`vice-${candidate.id}`} className="label">
                                        Nama Wakil
                                    </label>
                                    <input
                                        id={`vice-${candidate.id}`}
                                        type="text"
                                        value={candidate.vice_president_name}
                                        onChange={(e) =>
                                            handleChange(candidate.id, 'vice_president_name', e.target.value)
                                        }
                                        className="field"
                                    />
                                </div>
                                <div>
                                    <label htmlFor={`vision-${candidate.id}`} className="label">
                                        Visi
                                    </label>
                                    <textarea
                                        id={`vision-${candidate.id}`}
                                        value={candidate.vision}
                                        onChange={(e) => handleChange(candidate.id, 'vision', e.target.value)}
                                        className="field h-auto min-h-24 py-2"
                                        rows={3}
                                    />
                                </div>
                                <div>
                                    <label htmlFor={`mission-${candidate.id}`} className="label">
                                        Misi
                                    </label>
                                    <textarea
                                        id={`mission-${candidate.id}`}
                                        value={candidate.mission}
                                        onChange={(e) => handleChange(candidate.id, 'mission', e.target.value)}
                                        className="field h-auto min-h-28 py-2"
                                        rows={4}
                                    />
                                </div>
                                <Button onClick={() => handleSave(candidate)} className="w-full">
                                    Simpan Paslon 0{candidate.candidate_number}
                                </Button>
                            </div>
                        </div>
                    </Card>
                ))}
            </main>
        </div>
    );
}
