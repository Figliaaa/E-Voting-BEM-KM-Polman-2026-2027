import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
import { csrfHeaders } from '../../lib/csrf';

interface VoterItem {
    nim: string;
    name: string;
    major: string;
    class_group: string;
    is_remote_allowed: boolean;
    has_voted: boolean;
    voted_via: string | null;
}

interface Props {
    voters: VoterItem[];
}

const emptyForm = { nim: '', name: '', major: '', class_group: '', is_remote_allowed: false };

export default function AdminVoters({ voters }: Props) {
    const [form, setForm] = useState(emptyForm);
    const [notice, setNotice] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<VoterItem | null>(null);
    const [csvText, setCsvText] = useState('');
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState<{
        imported: number;
        skipped: number;
        errors: { line: number; message: string }[];
    } | null>(null);

    const post = async (url: string, method: string, body: unknown) => {
        const res = await fetch(url, {
            method,
            headers: csrfHeaders(),
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({ ok: false, message: 'Respons tidak valid.' }));
        if (!res.ok || !data.ok) {
            setNotice(`Gagal: ${data.message || res.status}`);
            return false;
        }
        return true;
    };

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (await post('/api/kpr/voters', 'POST', form)) {
            setForm(emptyForm);
            setNotice('Pemilih ditambahkan ke DPT.');
            router.reload();
        }
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        const ok = await post(`/api/kpr/voters/${editing.nim}`, 'PATCH', {
            name: editing.name,
            major: editing.major,
            class_group: editing.class_group,
            is_remote_allowed: editing.is_remote_allowed,
        });
        if (ok) {
            setEditing(null);
            setNotice(`Data ${editing.nim} diperbarui.`);
            router.reload();
        }
    };

    const handleDelete = async (voter: VoterItem) => {
        if (!confirm(`Hapus ${voter.nim} (${voter.name}) dari DPT?`)) return;
        if (await post(`/api/kpr/voters/${voter.nim}`, 'DELETE', {})) {
            setNotice(`${voter.nim} dihapus dari DPT.`);
            router.reload();
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        setCsvText(text);
        e.target.value = '';
    };

    const handleImport = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!csvText.trim()) return;
        setImporting(true);
        setImportResult(null);
        try {
            const res = await fetch('/api/kpr/voters/import', {
                method: 'POST',
                headers: csrfHeaders(),
                body: JSON.stringify({ csv: csvText }),
            });
            const data = await res.json().catch(() => ({ ok: false, message: 'Respons tidak valid.' }));
            if (!res.ok || !data.ok) {
                setNotice(`Gagal impor: ${data.message || res.status}`);
                return;
            }
            setImportResult({ imported: data.imported, skipped: data.skipped, errors: data.errors || [] });
            setNotice(`Impor selesai: ${data.imported} ditambahkan, ${data.skipped} dilewati.`);
            setCsvText('');
            router.reload();
        } finally {
            setImporting(false);
        }
    };

    const handleLogout = async () => {
        await fetch('/api/kpr/logout', { method: 'POST', headers: csrfHeaders() });
        window.location.href = '/kpr/login';
    };

    const filtered = voters.filter((v) => {
        const q = search.toLowerCase();
        return !q || v.nim.includes(q) || v.name.toLowerCase().includes(q) || v.class_group.toLowerCase().includes(q);
    });

    return (
        <div className="min-h-screen bg-[#F8F6F0] text-[#0F172A]">
            <GreekHeader subtitle="MANAJEMEN DAFTAR PEMILIH TETAP (DPT)" />

            <main className="max-w-6xl mx-auto p-6 space-y-6">
                <AdminNav active="/kpr/voters" onLogout={handleLogout} />

                {notice && (
                    <div className="bg-amber-50 border border-[#D4AF37] text-slate-900 px-4 py-3 rounded-xl text-sm font-medium">
                        {notice}
                    </div>
                )}

                <section className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                    <h2 className="font-serif text-xl font-bold">Tambah Pemilih</h2>
                    <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-6 gap-3 text-sm">
                        <input
                            type="text"
                            placeholder="NIM (9 digit)"
                            value={form.nim}
                            onChange={(e) => setForm({ ...form, nim: e.target.value })}
                            className="border rounded-xl px-3 py-2 font-mono"
                            maxLength={9}
                            required
                        />
                        <input
                            type="text"
                            placeholder="Nama lengkap"
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            className="border rounded-xl px-3 py-2 md:col-span-2"
                            required
                        />
                        <input
                            type="text"
                            placeholder="Jurusan"
                            value={form.major}
                            onChange={(e) => setForm({ ...form, major: e.target.value })}
                            className="border rounded-xl px-3 py-2"
                            required
                        />
                        <input
                            type="text"
                            placeholder="Kelas"
                            value={form.class_group}
                            onChange={(e) => setForm({ ...form, class_group: e.target.value })}
                            className="border rounded-xl px-3 py-2"
                            required
                        />
                        <div className="flex items-center gap-2 text-xs font-semibold">
                            <input
                                type="checkbox"
                                id="remote-allowed"
                                checked={form.is_remote_allowed}
                                onChange={(e) => setForm({ ...form, is_remote_allowed: e.target.checked })}
                            />
                            <label htmlFor="remote-allowed">Remote</label>
                        </div>
                        <button
                            type="submit"
                            className="md:col-span-6 py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold border border-[#D4AF37]"
                        >
                            Tambah ke DPT
                        </button>
                    </form>
                </section>

                <section className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                    <div>
                        <h2 className="font-serif text-xl font-bold">Impor DPT Massal (CSV)</h2>
                        <p className="text-xs text-slate-500 mt-1">
                            Format tiap baris: <code className="font-mono">nim,nama,jurusan,kelas,remote</code> —{' '}
                            <code className="font-mono">remote</code> opsional (1/0, ya/tidak). Baris header tabel
                            otomatis dilewati. Cocok untuk impor ±4000 mahasiswa sekaligus.
                        </p>
                    </div>
                    <form onSubmit={handleImport} className="space-y-3 text-sm">
                        <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="text-xs" />
                        <textarea
                            value={csvText}
                            onChange={(e) => setCsvText(e.target.value)}
                            placeholder={
                                'nim,nama,jurusan,kelas,remote\n225443001,Abdul Majid,TOM,2AEB-1,0\n225443002,Ujang Kedu,TM,2MEB-1,0'
                            }
                            className="w-full border rounded-xl px-3 py-2 font-mono text-xs"
                            rows={8}
                            required
                        />
                        <button
                            type="submit"
                            disabled={importing}
                            className="w-full py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold border border-[#D4AF37] disabled:opacity-60"
                        >
                            {importing ? 'Mengimpor...' : 'Impor ke DPT'}
                        </button>
                    </form>

                    {importResult && (
                        <div className="text-xs space-y-1">
                            <p className="font-semibold text-emerald-700">
                                {importResult.imported} pemilih ditambahkan, {importResult.skipped} dilewati.
                            </p>
                            {importResult.errors.length > 0 && (
                                <ul className="max-h-40 overflow-y-auto space-y-1 text-red-700">
                                    {importResult.errors.map((err, idx) => (
                                        <li key={idx}>
                                            Baris {err.line}: {err.message}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </section>

                <section className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="font-serif text-xl font-bold">Daftar Pemilih ({voters.length})</h2>
                        <input
                            type="text"
                            placeholder="Cari NIM, nama, atau kelas"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="border rounded-xl px-3 py-2 text-sm"
                        />
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-xs uppercase text-slate-500 border-b">
                                    <th className="py-2 pr-4">NIM</th>
                                    <th className="py-2 pr-4">Nama</th>
                                    <th className="py-2 pr-4">Jurusan</th>
                                    <th className="py-2 pr-4">Kelas</th>
                                    <th className="py-2 pr-4">Remote</th>
                                    <th className="py-2 pr-4">Status</th>
                                    <th className="py-2">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((v) => (
                                    <tr key={v.nim} className="border-b last:border-0">
                                        <td className="py-2 pr-4 font-mono">{v.nim}</td>
                                        <td className="py-2 pr-4">{v.name}</td>
                                        <td className="py-2 pr-4">{v.major}</td>
                                        <td className="py-2 pr-4 font-mono">{v.class_group}</td>
                                        <td className="py-2 pr-4">{v.is_remote_allowed ? 'Ya' : '-'}</td>
                                        <td className="py-2 pr-4">
                                            {v.has_voted ? (
                                                <span className="text-emerald-700 font-semibold">
                                                    Sudah memilih{v.voted_via ? ` (${v.voted_via})` : ''}
                                                </span>
                                            ) : (
                                                <span className="text-slate-500">Belum</span>
                                            )}
                                        </td>
                                        <td className="py-2">
                                            <div className="flex gap-2">
                                                <button
                                                    onClick={() => setEditing({ ...v })}
                                                    className="px-3 py-1 rounded-lg bg-slate-800 text-white text-xs font-semibold"
                                                >
                                                    Ubah
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(v)}
                                                    disabled={v.has_voted}
                                                    className="px-3 py-1 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-40"
                                                >
                                                    Hapus
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {filtered.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="py-4 text-center text-slate-500">
                                            Tidak ada pemilih yang cocok.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </main>

            {editing && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
                    <form
                        onSubmit={handleSaveEdit}
                        className="bg-white border-2 border-[#D4AF37] rounded-2xl max-w-md w-full p-6 space-y-3 text-sm"
                    >
                        <h3 className="font-serif text-xl font-bold">Ubah {editing.nim}</h3>
                        <input
                            type="text"
                            value={editing.name}
                            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                            className="w-full border rounded-xl px-3 py-2"
                            placeholder="Nama"
                            required
                        />
                        <input
                            type="text"
                            value={editing.major}
                            onChange={(e) => setEditing({ ...editing, major: e.target.value })}
                            className="w-full border rounded-xl px-3 py-2"
                            placeholder="Jurusan"
                            required
                        />
                        <input
                            type="text"
                            value={editing.class_group}
                            onChange={(e) => setEditing({ ...editing, class_group: e.target.value })}
                            className="w-full border rounded-xl px-3 py-2"
                            placeholder="Kelas"
                            required
                        />
                        <div className="flex items-center gap-2 text-xs font-semibold">
                            <input
                                type="checkbox"
                                id="edit-remote"
                                checked={editing.is_remote_allowed}
                                onChange={(e) => setEditing({ ...editing, is_remote_allowed: e.target.checked })}
                            />
                            <label htmlFor="edit-remote">Remote allowed</label>
                        </div>
                        <div className="flex gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setEditing(null)}
                                className="flex-1 py-2.5 rounded-xl border border-slate-300 font-semibold"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                className="flex-1 py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold border border-[#D4AF37]"
                            >
                                Simpan
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
