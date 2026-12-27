import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
import { Badge, Button, Card, CardHeader, Notice } from '../../components/ui';
import { csrfHeaders } from '../../lib/csrf';
import { Search, Upload, UserPlus, X } from 'lucide-react';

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

    const handleAdd = async (e: React.SyntheticEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (await post('/api/kpr/voters', 'POST', form)) {
            setForm(emptyForm);
            setNotice('Pemilih ditambahkan ke DPT.');
            router.reload();
        }
    };

    const handleSaveEdit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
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
        setCsvText(await file.text());
        e.target.value = '';
    };

    const handleImport = async (e: React.SyntheticEvent<HTMLFormElement>) => {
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
        <div className="min-h-screen bg-cream">
            <GreekHeader subtitle="Manajemen Daftar Pemilih Tetap" />

            <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
                <AdminNav active="/kpr/voters" onLogout={handleLogout} />

                {notice && <Notice tone="info">{notice}</Notice>}

                <Card className="p-5 sm:p-6">
                    <CardHeader
                        title="Tambah Pemilih"
                        description="Untuk satu data; gunakan impor CSV di bawah untuk banyak data."
                    />
                    <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                        <div className="lg:col-span-1">
                            <label htmlFor="voter-nim" className="label">
                                NIM
                            </label>
                            <input
                                id="voter-nim"
                                type="text"
                                inputMode="numeric"
                                value={form.nim}
                                onChange={(e) => setForm({ ...form, nim: e.target.value })}
                                className="field font-mono"
                                maxLength={9}
                                placeholder="225443001"
                                required
                            />
                        </div>
                        <div className="lg:col-span-2">
                            <label htmlFor="voter-name" className="label">
                                Nama lengkap
                            </label>
                            <input
                                id="voter-name"
                                type="text"
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div className="lg:col-span-1">
                            <label htmlFor="voter-major" className="label">
                                Jurusan
                            </label>
                            <input
                                id="voter-major"
                                type="text"
                                value={form.major}
                                onChange={(e) => setForm({ ...form, major: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div className="lg:col-span-1">
                            <label htmlFor="voter-class" className="label">
                                Kelas
                            </label>
                            <input
                                id="voter-class"
                                type="text"
                                value={form.class_group}
                                onChange={(e) => setForm({ ...form, class_group: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div className="flex items-end lg:col-span-1">
                            <label
                                htmlFor="remote-allowed"
                                className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-ink-soft hover:bg-cream"
                            >
                                <input
                                    id="remote-allowed"
                                    type="checkbox"
                                    checked={form.is_remote_allowed}
                                    onChange={(e) => setForm({ ...form, is_remote_allowed: e.target.checked })}
                                    className="h-4 w-4 accent-ink"
                                />
                                Remote
                            </label>
                        </div>
                        <Button
                            type="submit"
                            className="sm:col-span-2 lg:col-span-6"
                            icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                        >
                            Tambah ke DPT
                        </Button>
                    </form>
                </Card>

                <Card className="p-5 sm:p-6">
                    <CardHeader
                        title="Impor DPT Massal (CSV)"
                        description="Format per baris: nim,nama,jurusan,kelas,remote — kolom remote opsional (1/0, ya/tidak). Header tabel dilewati otomatis."
                    />
                    <form onSubmit={handleImport} className="mt-4 space-y-3">
                        <div>
                            <label htmlFor="csv-file" className="label">
                                Berkas CSV
                            </label>
                            <input
                                id="csv-file"
                                type="file"
                                accept=".csv,text/csv"
                                onChange={handleFileChange}
                                className="w-full cursor-pointer rounded-xl border border-line bg-paper px-3 py-2.5 text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-cream file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink"
                            />
                        </div>
                        <div>
                            <label htmlFor="csv-text" className="label">
                                Atau tempel data CSV
                            </label>
                            <textarea
                                id="csv-text"
                                value={csvText}
                                onChange={(e) => setCsvText(e.target.value)}
                                placeholder={'nim,nama,jurusan,kelas,remote\n225443001,Abdul Majid,TOM,2AEB-1,0'}
                                className="field h-auto min-h-40 py-2 font-mono text-xs"
                                required
                            />
                        </div>
                        <Button
                            type="submit"
                            disabled={importing}
                            className="w-full"
                            icon={<Upload className="h-4 w-4" aria-hidden="true" />}
                        >
                            {importing ? 'Mengimpor…' : 'Impor ke DPT'}
                        </Button>
                    </form>

                    {importResult && (
                        <div className="mt-4 space-y-2">
                            <Notice tone={importResult.skipped > 0 ? 'info' : 'success'}>
                                {importResult.imported} pemilih ditambahkan, {importResult.skipped} dilewati.
                            </Notice>
                            {importResult.errors.length > 0 && (
                                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-line p-3 text-xs text-danger">
                                    {importResult.errors.map((err, idx) => (
                                        <li key={idx}>
                                            Baris {err.line}: {err.message}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </Card>

                <Card className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <CardHeader
                            title={`Daftar Pemilih (${voters.length})`}
                            description={`${filtered.length} baris ditampilkan.`}
                        />
                        <div className="relative">
                            <label htmlFor="voter-search" className="sr-only">
                                Cari pemilih
                            </label>
                            <Search
                                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                                aria-hidden="true"
                            />
                            <input
                                id="voter-search"
                                type="search"
                                placeholder="Cari NIM, nama, atau kelas"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="field w-full pl-9 sm:w-72"
                            />
                        </div>
                    </div>

                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-line text-left text-[11px] font-bold tracking-widest uppercase text-muted">
                                    <th scope="col" className="py-2 pr-4">
                                        NIM
                                    </th>
                                    <th scope="col" className="py-2 pr-4">
                                        Nama
                                    </th>
                                    <th scope="col" className="py-2 pr-4">
                                        Jurusan
                                    </th>
                                    <th scope="col" className="py-2 pr-4">
                                        Kelas
                                    </th>
                                    <th scope="col" className="py-2 pr-4">
                                        Remote
                                    </th>
                                    <th scope="col" className="py-2 pr-4">
                                        Status
                                    </th>
                                    <th scope="col" className="py-2 text-right">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((v) => (
                                    <tr key={v.nim} className="border-b border-line/70 last:border-0">
                                        <td className="py-2.5 pr-4 font-mono text-ink-soft">{v.nim}</td>
                                        <td className="py-2.5 pr-4 font-medium text-ink">{v.name}</td>
                                        <td className="py-2.5 pr-4 text-ink-soft">{v.major}</td>
                                        <td className="py-2.5 pr-4 font-mono text-ink-soft">{v.class_group}</td>
                                        <td className="py-2.5 pr-4">
                                            {v.is_remote_allowed ? (
                                                <Badge tone="neutral">Ya</Badge>
                                            ) : (
                                                <span className="text-muted">—</span>
                                            )}
                                        </td>
                                        <td className="py-2.5 pr-4">
                                            {v.has_voted ? (
                                                <Badge tone="success">
                                                    Sudah{v.voted_via ? ` · ${v.voted_via}` : ''}
                                                </Badge>
                                            ) : (
                                                <Badge tone="neutral">Belum</Badge>
                                            )}
                                        </td>
                                        <td className="py-2.5">
                                            <div className="flex justify-end gap-2">
                                                <Button
                                                    tone="secondary"
                                                    onClick={() => setEditing({ ...v })}
                                                    className="min-h-9 px-3 text-xs"
                                                >
                                                    Ubah
                                                </Button>
                                                <Button
                                                    tone="danger"
                                                    onClick={() => handleDelete(v)}
                                                    disabled={v.has_voted}
                                                    className="min-h-9 px-3 text-xs"
                                                >
                                                    Hapus
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {filtered.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="py-6 text-center text-muted">
                                            Tidak ada pemilih yang cocok.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </main>

            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
                    <form
                        onSubmit={handleSaveEdit}
                        aria-labelledby="edit-voter-title"
                        className="w-full max-w-md space-y-3 rounded-2xl border border-line bg-paper p-6"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <h3 id="edit-voter-title" className="font-display text-lg font-semibold text-ink">
                                Ubah {editing.nim}
                            </h3>
                            <Button
                                tone="secondary"
                                onClick={() => setEditing(null)}
                                className="min-h-9 px-2"
                                aria-label="Tutup"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        </div>
                        <div>
                            <label htmlFor="edit-voter-name" className="label">
                                Nama
                            </label>
                            <input
                                id="edit-voter-name"
                                type="text"
                                value={editing.name}
                                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="edit-voter-major" className="label">
                                Jurusan
                            </label>
                            <input
                                id="edit-voter-major"
                                type="text"
                                value={editing.major}
                                onChange={(e) => setEditing({ ...editing, major: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="edit-voter-class" className="label">
                                Kelas
                            </label>
                            <input
                                id="edit-voter-class"
                                type="text"
                                value={editing.class_group}
                                onChange={(e) => setEditing({ ...editing, class_group: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <label
                            htmlFor="edit-remote"
                            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-ink-soft hover:bg-cream"
                        >
                            <input
                                id="edit-remote"
                                type="checkbox"
                                checked={editing.is_remote_allowed}
                                onChange={(e) => setEditing({ ...editing, is_remote_allowed: e.target.checked })}
                                className="h-4 w-4 accent-ink"
                            />
                            Remote allowed
                        </label>
                        <div className="flex gap-2 pt-2">
                            <Button tone="secondary" onClick={() => setEditing(null)} className="flex-1">
                                Batal
                            </Button>
                            <Button type="submit" className="flex-1">
                                Simpan
                            </Button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
