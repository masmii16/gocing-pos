
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Category = {
  id: string;
  name: string;
  description: string | null;
  created_at: string | null;
};

export default function CategoriesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<Category | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // AMBIL DATA KATEGORI
  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("categories")
      .select("id, name, description, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      setError("Gagal mengambil kategori: " + error.message);
      setCategories([]);
    } else {
      setCategories((data ?? []) as Category[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // BUKA FORM TAMBAH
  function openAddModal() {
    setEditingCategory(null);
    setName("");
    setDescription("");
    setMessage("");
    setError("");
    setShowModal(true);
  }

  // BUKA FORM EDIT
  function openEditModal(category: Category) {
    setEditingCategory(category);
    setName(category.name);
    setDescription(category.description ?? "");
    setMessage("");
    setError("");
    setShowModal(true);
  }

  // SIMPAN KATEGORI
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!name.trim()) {
      setError("Nama kategori wajib diisi.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    const payload = {
      name: name.trim(),
      description: description.trim() || null,
    };

    if (editingCategory) {
      const { error } = await supabase
        .from("categories")
        .update(payload)
        .eq("id", editingCategory.id);

      if (error) {
        setError("Gagal memperbarui kategori: " + error.message);
        setSaving(false);
        return;
      }

      setMessage("Kategori berhasil diperbarui.");
    } else {
      const { error } = await supabase
        .from("categories")
        .insert(payload);

      if (error) {
        setError("Gagal menambahkan kategori: " + error.message);
        setSaving(false);
        return;
      }

      setMessage("Kategori berhasil ditambahkan.");
    }

    setSaving(false);
    setShowModal(false);
    setName("");
    setDescription("");
    setEditingCategory(null);

    await loadCategories();
  }

  // HAPUS KATEGORI
  async function handleDelete(category: Category) {
    const confirmed = window.confirm(
      `Apakah kamu yakin ingin menghapus kategori "${category.name}"?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    // PERIKSA APAKAH KATEGORI MASIH DIGUNAKAN PRODUK
    const { count, error: checkError } = await supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("category_id", category.id);

    if (checkError) {
      setError("Gagal memeriksa penggunaan kategori: " + checkError.message);
      return;
    }

    if ((count ?? 0) > 0) {
      setError(
        `Kategori "${category.name}" tidak dapat dihapus karena masih digunakan oleh ${count} produk.`
      );
      return;
    }

    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", category.id);

    if (error) {
      setError("Gagal menghapus kategori: " + error.message);
      return;
    }

    setMessage(`Kategori "${category.name}" berhasil dihapus.`);
    await loadCategories();
  }

  // PENCARIAN
  const filteredCategories = categories.filter((category) =>
    category.name.toLowerCase().includes(search.toLowerCase()) ||
    (category.description ?? "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  // FORMAT TANGGAL
  function formatDate(date: string | null) {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  return (
    <main className="space-y-6">

      {/* HEADER */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Manajemen Kategori
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola kategori produk Angkringan Gocing.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          + Tambah Kategori
        </button>
      </section>

      {/* NOTIFIKASI */}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      {/* SUMMARY */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">
              Total Kategori
            </p>
            <span className="text-2xl">🏷️</span>
          </div>

          <p className="mt-4 text-3xl font-bold text-slate-900">
            {categories.length}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Kategori produk terdaftar
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">
              Status Database
            </p>
            <span className="text-2xl">🗄️</span>
          </div>

          <p className="mt-4 text-xl font-bold text-emerald-700">
            {loading ? "Memuat..." : error ? "Periksa koneksi" : "Terhubung"}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Koneksi data kategori Supabase
          </p>
        </div>
      </section>

      {/* DAFTAR KATEGORI */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Daftar Kategori
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Kelola seluruh kategori produk yang tersimpan.
            </p>
          </div>

          <div className="w-full sm:w-72">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kategori..."
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead className="bg-slate-50">
              <tr className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-6 py-4">No.</th>
                <th className="px-6 py-4">Nama Kategori</th>
                <th className="px-6 py-4">Deskripsi</th>
                <th className="px-6 py-4">Tanggal Dibuat</th>
                <th className="px-6 py-4">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-500">
                    Memuat data kategori...
                  </td>
                </tr>
              ) : filteredCategories.length > 0 ? (
                filteredCategories.map((category, index) => (
                  <tr
                    key={category.id}
                    className="transition hover:bg-slate-50"
                  >
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {index + 1}
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-lg">
                          🏷️
                        </div>

                        <span className="text-sm font-semibold text-slate-900">
                          {category.name}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-600">
                      {category.description || "-"}
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-600">
                      {formatDate(category.created_at)}
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <button
                          onClick={() => openEditModal(category)}
                          className="text-sm font-semibold text-emerald-700 hover:text-emerald-900"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => handleDelete(category)}
                          className="text-sm font-semibold text-red-600 hover:text-red-800"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-6 py-14 text-center">
                    <div className="text-4xl">🏷️</div>
                    <p className="mt-3 font-semibold text-slate-900">
                      {search ? "Kategori tidak ditemukan" : "Belum ada kategori"}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {search
                        ? "Coba gunakan kata pencarian lain."
                        : "Tambahkan kategori produk pertama kamu."}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-200 px-6 py-4">
          <p className="text-xs text-slate-500">
            Menampilkan {filteredCategories.length} dari {categories.length} kategori
          </p>
        </div>
      </section>

      {/* MODAL TAMBAH / EDIT */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">

            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingCategory ? "Edit Kategori" : "Tambah Kategori"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Isi informasi kategori produk.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg px-3 py-2 text-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Tutup"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Nama Kategori <span className="text-red-500">*</span>
                </label>

                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Makanan"
                  required
                  maxLength={100}
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Deskripsi
                </label>

                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Masukkan deskripsi kategori..."
                  rows={4}
                  className="w-full resize-none rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:bg-slate-100"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-400"
                >
                  {saving
                    ? "Menyimpan..."
                    : editingCategory
                      ? "Simpan Perubahan"
                      : "Simpan Kategori"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
