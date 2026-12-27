import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
import { Badge, Button, Card, CardHeader, Notice } from '../../components/ui';
import { csrfHeaders } from '../../lib/csrf';
import { ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';

interface AdminItem {
    id: number;
    username: string;
    role: string;
}

interface Props {
    admins: AdminItem[];
}

const emptyForm = { username: '', password: '', role: 'OPERATOR' };

export default function AdminAdmins({ admins }: Props) {
    const [form, setForm] = useState(emptyForm);
    const [notice, setNotice] = useState<string | null>(null);
    const [editing, setEditing] = useState<(AdminItem & { password: string }) | null>(null);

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
        if (await post('/api/kpr/admins', 'POST', form)) {
            setForm(emptyForm);
            setNotice(`Akun ${form.username} ditambahkan.`);
            router.reload();
        }
    };

    const handleSaveEdit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!editing) return;
        const ok = await post(`/api/kpr/admins/${editing.id}`, 'PATCH', {
            username: editing.username,
            role: editing.role,
            password: editing.password || null,
        });
        if (ok) {
            setNotice(`Akun ${editing.username} diperbarui.`);
            setEditing(null);
            router.reload();
        }
    };

    const handleDelete = async (admin: AdminItem) => {
        if (!confirm(`Hapus akun panitia ${admin.username}?`)) return;
        if (await post(`/api/kpr/admins/${admin.id}`, 'DELETE', {})) {
            setNotice(`Akun ${admin.username} dihapus.`);
            router.reload();
        }
    };

    const handleLogout = async () => {
        await fetch('/api/kpr/logout', { method: 'POST', headers: csrfHeaders() });
        window.location.href = '/kpr/login';
    };

    return (
        <div className="min-h-screen bg-cream">
            <GreekHeader subtitle="Manajemen Akun Panitia" />

            <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
                <AdminNav active="/kpr/admins" onLogout={handleLogout} />

                {notice && <Notice tone="info">{notice}</Notice>}

                <Card className="p-5 sm:p-6">
                    <CardHeader
                        title="Tambah Akun Panitia"
                        description="Minimal 8 karakter. Role SUPER_ADMIN dapat mengelola akun panitia lain."
                    />
                    <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                            <label htmlFor="admin-username" className="label">
                                Username
                            </label>
                            <input
                                id="admin-username"
                                type="text"
                                value={form.username}
                                onChange={(e) => setForm({ ...form, username: e.target.value })}
                                className="field"
                                autoComplete="off"
                                required
                            />
                        </div>
                        <div className="lg:col-span-2">
                            <label htmlFor="admin-password" className="label">
                                Password
                            </label>
                            <input
                                id="admin-password"
                                type="password"
                                value={form.password}
                                onChange={(e) => setForm({ ...form, password: e.target.value })}
                                className="field"
                                minLength={8}
                                autoComplete="new-password"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="admin-role" className="label">
                                Role
                            </label>
                            <select
                                id="admin-role"
                                value={form.role}
                                onChange={(e) => setForm({ ...form, role: e.target.value })}
                                className="field cursor-pointer"
                            >
                                <option value="OPERATOR">OPERATOR</option>
                                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                            </select>
                        </div>
                        <Button
                            type="submit"
                            className="sm:col-span-2 lg:col-span-4"
                            icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                        >
                            Tambah Akun
                        </Button>
                    </form>
                </Card>

                <Card className="p-5 sm:p-6">
                    <CardHeader
                        title={`Daftar Akun Panitia (${admins.length})`}
                        actions={<ShieldCheck className="h-5 w-5 text-muted" aria-hidden="true" />}
                    />
                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-line text-left text-[11px] font-bold tracking-widest uppercase text-muted">
                                    <th scope="col" className="py-2 pr-4">
                                        ID
                                    </th>
                                    <th scope="col" className="py-2 pr-4">
                                        Username
                                    </th>
                                    <th scope="col" className="py-2 pr-4">
                                        Role
                                    </th>
                                    <th scope="col" className="py-2 text-right">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {admins.map((a) => (
                                    <tr key={a.id} className="border-b border-line/70 last:border-0">
                                        <td className="py-2.5 pr-4 font-mono text-ink-soft">{a.id}</td>
                                        <td className="py-2.5 pr-4 font-semibold text-ink">{a.username}</td>
                                        <td className="py-2.5 pr-4">
                                            <Badge tone={a.role === 'SUPER_ADMIN' ? 'warning' : 'neutral'}>
                                                {a.role}
                                            </Badge>
                                        </td>
                                        <td className="py-2.5">
                                            <div className="flex justify-end gap-2">
                                                <Button
                                                    tone="secondary"
                                                    onClick={() => setEditing({ ...a, password: '' })}
                                                    className="min-h-9 px-3 text-xs"
                                                >
                                                    Ubah
                                                </Button>
                                                <Button
                                                    tone="danger"
                                                    onClick={() => handleDelete(a)}
                                                    className="min-h-9 px-3 text-xs"
                                                    icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                                                >
                                                    Hapus
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </main>

            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
                    <form
                        onSubmit={handleSaveEdit}
                        aria-labelledby="edit-admin-title"
                        className="w-full max-w-md space-y-3 rounded-2xl border border-line bg-paper p-6"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <h3 id="edit-admin-title" className="font-display text-lg font-semibold text-ink">
                                Ubah Akun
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
                            <label htmlFor="edit-admin-username" className="label">
                                Username
                            </label>
                            <input
                                id="edit-admin-username"
                                type="text"
                                value={editing.username}
                                onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                                className="field"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="edit-admin-role" className="label">
                                Role
                            </label>
                            <select
                                id="edit-admin-role"
                                value={editing.role}
                                onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                                className="field cursor-pointer"
                            >
                                <option value="OPERATOR">OPERATOR</option>
                                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="edit-admin-password" className="label">
                                Password baru (opsional)
                            </label>
                            <input
                                id="edit-admin-password"
                                type="password"
                                value={editing.password}
                                onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                                className="field"
                                autoComplete="new-password"
                                placeholder="Kosongkan bila tidak diubah"
                            />
                        </div>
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
