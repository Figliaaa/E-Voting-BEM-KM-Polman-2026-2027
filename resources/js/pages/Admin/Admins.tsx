import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { GreekHeader } from '../../components/GreekDecorations';
import { AdminNav } from '../../components/AdminNav';
import { csrfHeaders } from '../../lib/csrf';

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

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (await post('/api/kpr/admins', 'POST', form)) {
            setForm(emptyForm);
            setNotice(`Akun ${form.username} ditambahkan.`);
            router.reload();
        }
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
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
        <div className="min-h-screen bg-[#F8F6F0] text-[#0F172A]">
            <GreekHeader subtitle="MANAJEMEN AKUN PANITIA KPR" />

            <main className="max-w-4xl mx-auto p-6 space-y-6">
                <AdminNav active="/kpr/admins" onLogout={handleLogout} />

                {notice && (
                    <div className="bg-amber-50 border border-[#D4AF37] text-slate-900 px-4 py-3 rounded-xl text-sm font-medium">
                        {notice}
                    </div>
                )}

                <section className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                    <h2 className="font-serif text-xl font-bold">Tambah Akun Panitia</h2>
                    <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
                        <input
                            type="text"
                            placeholder="Username"
                            value={form.username}
                            onChange={(e) => setForm({ ...form, username: e.target.value })}
                            className="border rounded-xl px-3 py-2"
                            required
                        />
                        <input
                            type="password"
                            placeholder="Password (min 8 karakter)"
                            value={form.password}
                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                            className="border rounded-xl px-3 py-2 md:col-span-2"
                            minLength={8}
                            required
                        />
                        <select
                            value={form.role}
                            onChange={(e) => setForm({ ...form, role: e.target.value })}
                            className="border rounded-xl px-3 py-2"
                        >
                            <option value="OPERATOR">OPERATOR</option>
                            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        </select>
                        <button
                            type="submit"
                            className="md:col-span-4 py-2.5 rounded-xl bg-[#0F172A] text-[#D4AF37] font-bold border border-[#D4AF37]"
                        >
                            Tambah Akun
                        </button>
                    </form>
                </section>

                <section className="bg-white p-6 rounded-2xl border border-[#D4AF37]/60 shadow-sm space-y-4">
                    <h2 className="font-serif text-xl font-bold">Daftar Akun Panitia ({admins.length})</h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-xs uppercase text-slate-500 border-b">
                                    <th className="py-2 pr-4">ID</th>
                                    <th className="py-2 pr-4">Username</th>
                                    <th className="py-2 pr-4">Role</th>
                                    <th className="py-2">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {admins.map((a) => (
                                    <tr key={a.id} className="border-b last:border-0">
                                        <td className="py-2 pr-4 font-mono">{a.id}</td>
                                        <td className="py-2 pr-4 font-semibold">{a.username}</td>
                                        <td className="py-2 pr-4">{a.role}</td>
                                        <td className="py-2">
                                            <div className="flex gap-2">
                                                <button
                                                    onClick={() => setEditing({ ...a, password: '' })}
                                                    className="px-3 py-1 rounded-lg bg-slate-800 text-white text-xs font-semibold"
                                                >
                                                    Ubah
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(a)}
                                                    className="px-3 py-1 rounded-lg bg-red-700 text-white text-xs font-semibold"
                                                >
                                                    Hapus
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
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
                        <h3 className="font-serif text-xl font-bold">Ubah Akun</h3>
                        <input
                            type="text"
                            value={editing.username}
                            onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                            className="w-full border rounded-xl px-3 py-2"
                            placeholder="Username"
                            required
                        />
                        <select
                            value={editing.role}
                            onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                            className="w-full border rounded-xl px-3 py-2"
                        >
                            <option value="OPERATOR">OPERATOR</option>
                            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        </select>
                        <input
                            type="password"
                            value={editing.password}
                            onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                            className="w-full border rounded-xl px-3 py-2"
                            placeholder="Password baru (kosongkan bila tidak diubah)"
                        />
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
