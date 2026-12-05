
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Category = {
  id: string;
  name: string;
};

type Product = {
  id: string;
  category_id: string | null;
  sku: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  min_stock: number;
  track_stock: boolean;
  image_url: string | null;
  is_available: boolean;
};

type Props = {
  onClose: () => void;
  onSuccess: () => void;
  initialProduct?: Product | null;
};

export default function ProductForm({
  onClose,
  onSuccess,
  initialProduct = null,
}: Props) {
  const supabase = createClient();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

const [form, setForm] = useState({
  name: initialProduct?.name ?? "",
  sku: initialProduct?.sku ?? "",
  category_id: initialProduct?.category_id ?? "",
  description: initialProduct?.description ?? "",
  price: initialProduct ? String(initialProduct.price) : "",
  stock: initialProduct ? String(initialProduct.stock) : "0",
  min_stock: initialProduct ? String(initialProduct.min_stock) : "5",
  track_stock: initialProduct?.track_stock ?? true,
  is_available: initialProduct?.is_available ?? true,
});

  useEffect(() => {
    async function loadCategories() {
      const { data, error } = await supabase
        .from("categories")
        .select("id, name")
        .order("name");

      if (error) {
        setError("Gagal memuat kategori: " + error.message);
      } else {
        setCategories(data ?? []);
      }

      setLoadingCategories(false);
    }

    void loadCategories();
  }, [supabase]);

  function updateField(field: string, value: string | boolean) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const price = Number(form.price);
    const stock = Number(form.stock);
    const minStock = Number(form.min_stock);

    if (!form.name.trim() || !form.sku.trim()) {
      setError("Nama produk dan SKU wajib diisi.");
      return;
    }

    if (!Number.isFinite(price) || price < 0) {
      setError("Harga tidak valid.");
      return;
    }

    if (
      !Number.isInteger(stock) ||
      stock < 0 ||
      !Number.isInteger(minStock) ||
      minStock < 0
    ) {
      setError("Stok dan minimum stok harus berupa bilangan bulat positif.");
      return;
    }

setSaving(true);

let saveError;

if (initialProduct) {
  // MODE EDIT: stok aktual tidak diubah melalui formulir ini.
  const { error } = await supabase
    .from("products")
    .update({
      category_id: form.category_id || null,
      sku: form.sku.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      price,
      min_stock: minStock,
      track_stock: form.track_stock,
      is_available: form.is_available,
      updated_at: new Date().toISOString(),
    })
    .eq("id", initialProduct.id);

  saveError = error;
} else {
  // MODE TAMBAH PRODUK
  const { error } = await supabase.rpc(
    "create_product_with_initial_stock",
    {
      p_category_id: form.category_id || null,
      p_sku: form.sku.trim(),
      p_name: form.name.trim(),
      p_description: form.description.trim() || null,
      p_price: price,
      p_stock: stock,
      p_min_stock: minStock,
      p_track_stock: form.track_stock,
      p_image_url: null,
      p_is_available: form.is_available,
    }
  );

  saveError = error;
}

setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    onSuccess();
    onClose();
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

  const labelClass =
    "mb-2 block text-sm font-medium text-slate-700";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white text-slate-700 opacity-100 shadow-2xl">

        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white p-6">
          <div>
            <h2 className="text-xl font-bold text-slate-800">
            {initialProduct ? "Edit Produk" : "Tambah Produk"}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
            {initialProduct
                ? "Perbarui informasi produk GOCING."
                : "Masukkan informasi produk baru GOCING."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-2xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup form"
          >
            ×
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 bg-white p-6 text-slate-700 opacity-100"
        >
          {/* Nama dan SKU */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>
                Nama Produk *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="Contoh: Nasi Kucing"
                className={inputClass}
              />

              {initialProduct && (
                <p className="mt-1 text-xs text-slate-500">
                    Ubah stok melalui menu Manajemen Stok.
                </p>
                )}
            </div>

            <div>
              <label className={labelClass}>
                SKU *
              </label>
              <input
                required
                value={form.sku}
                onChange={(e) => updateField("sku", e.target.value)}
                placeholder="Contoh: GOC-001"
                className={inputClass}
              />
            </div>
          </div>

          {/* Kategori */}
          <div>
            <label className={labelClass}>
              Kategori
            </label>

            <select
              value={form.category_id}
              onChange={(e) => updateField("category_id", e.target.value)}
              disabled={loadingCategories}
              className={inputClass}
            >
              <option value="">
                {loadingCategories ? "Memuat kategori..." : "Tanpa kategori"}
              </option>

              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            {categories.length === 0 && !loadingCategories && (
              <p className="mt-2 text-xs text-amber-600">
                Belum ada kategori. Produk dapat disimpan tanpa kategori.
              </p>
            )}
          </div>

          {/* Deskripsi */}
          <div>
            <label className={labelClass}>
              Deskripsi
            </label>

            <textarea
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
              rows={3}
              placeholder="Deskripsi produk..."
              className={inputClass}
            />
          </div>

          {/* Harga dan Stok */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={labelClass}>
                Harga Jual *
              </label>

              <input
                required
                type="number"
                min="0"
                step="1"
                value={form.price}
                onChange={(e) => updateField("price", e.target.value)}
                placeholder="5000"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>
                Stok Awal
              </label>

              <input
                type="number"
                min="0"
                step="1"
                value={form.stock}
                onChange={(e) => updateField("stock", e.target.value)}
                disabled={!form.track_stock}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>
                Minimum Stok
              </label>

              <input
                type="number"
                min="0"
                step="1"
                value={form.min_stock}
                onChange={(e) => updateField("min_stock", e.target.value)}
                disabled={!form.track_stock}
                className={inputClass}
              />
            </div>
          </div>

          {/* Pengaturan */}
          <div className="space-y-3">
            <label className="flex cursor-pointer items-center gap-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.track_stock}
                onChange={(e) =>
                  updateField("track_stock", e.target.checked)
                }
                className="h-4 w-4 accent-orange-600"
              />
              Aktifkan pelacakan stok
            </label>

            <label className="flex cursor-pointer items-center gap-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.is_available}
                onChange={(e) =>
                  updateField("is_available", e.target.checked)
                }
                className="h-4 w-4 accent-orange-600"
              />
              Produk tersedia untuk dijual
            </label>
          </div>

          {/* Error */}
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={saving || loadingCategories}
              className="rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Produk"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
