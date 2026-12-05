
"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  sku: string;
  name: string;
  stock: number;
  min_stock: number;
  track_stock: boolean;
};

type Movement = {
  id: string;
  product_id: string;
  movement_type: "in" | "out" | "adjustment";
  quantity: number;
  stock_before: number;
  stock_after: number;
  note: string | null;
  created_at: string | null;
};

type MovementMode = "in" | "adjustment";

export default function InventoryPage() {
  const supabase = createClient();

  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [mode, setMode] = useState<MovementMode>("in");

  const [form, setForm] = useState({
    product_id: "",
    quantity: "",
    note: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const [productResult, movementResult] = await Promise.all([
      supabase
        .from("products")
        .select("id, sku, name, stock, min_stock, track_stock")
        .eq("track_stock", true)
        .order("name"),

      supabase
        .from("stock_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (productResult.error) {
      setError(productResult.error.message);
      setProducts([]);
    } else {
      setProducts(productResult.data ?? []);
    }

    if (movementResult.error) {
      setError((current) =>
        current
          ? current + " | " + movementResult.error.message
          : movementResult.error.message
      );
      setMovements([]);
    } else {
      setMovements((movementResult.data ?? []) as Movement[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedProduct = products.find(
    (product) => product.id === form.product_id
  );

  const totalStock = products.reduce(
    (total, product) => total + product.stock,
    0
  );

  const lowStock = products.filter(
    (product) =>
      product.stock > 0 && product.stock <= product.min_stock
  ).length;

  const outOfStock = products.filter(
    (product) => product.stock <= 0
  ).length;

  const formatDate = (value: string | null) => {
    if (!value) return "-";

    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  };

  const formatNumber = (value: number) =>
    new Intl.NumberFormat("id-ID").format(value);

  function openForm(nextMode: MovementMode) {
    setMode(nextMode);
    setForm({
      product_id: "",
      quantity: "",
      note: "",
    });
    setError("");
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const quantity = Number(form.quantity);

    if (!form.product_id) {
      setError("Silakan pilih produk.");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 0) {
      setError("Jumlah stok harus berupa bilangan bulat tidak negatif.");
      return;
    }

    if (mode === "in" && quantity <= 0) {
      setError("Jumlah stok masuk harus lebih dari 0.");
      return;
    }

    if (!selectedProduct) {
      setError("Produk tidak ditemukan.");
      return;
    }

    if (
      mode === "adjustment" &&
      quantity === selectedProduct.stock
    ) {
      setError("Jumlah stok baru sama dengan stok saat ini.");
      return;
    }

    setSaving(true);

    const result =
      mode === "in"
        ? await supabase.rpc("receive_product_stock", {
            p_product_id: form.product_id,
            p_quantity: quantity,
            p_note: form.note.trim() || null,
          })
        : await supabase.rpc("adjust_product_stock", {
            p_product_id: form.product_id,
            p_new_stock: quantity,
            p_note: form.note.trim() || null,
          });

    setSaving(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setShowForm(false);
    setForm({
      product_id: "",
      quantity: "",
      note: "",
    });

    await loadData();

    alert(
      mode === "in"
        ? "Stok berhasil ditambahkan!"
        : "Stok berhasil disesuaikan!"
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Manajemen Stok
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola persediaan dan pantau pergerakan stok GOCING.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {/* Statistik */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Total Stok</p>
          <p className="mt-2 text-2xl font-bold text-slate-800">
            {formatNumber(totalStock)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Seluruh produk yang dilacak
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Stok Menipis</p>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {lowStock}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Produk perlu diperhatikan
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Stok Habis</p>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {outOfStock}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Produk tanpa persediaan
          </p>
        </div>
      </div>

      {/* Tombol Aksi */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <button
          onClick={() => openForm("in")}
          className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left transition hover:border-green-300 hover:shadow-sm"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-100 text-2xl text-green-700">
            +
          </span>
          <span>
            <span className="block font-semibold text-slate-800">
              Stok Masuk
            </span>
            <span className="mt-1 block text-sm text-slate-500">
              Tambahkan persediaan produk.
            </span>
          </span>
        </button>

        <button
          onClick={() => openForm("adjustment")}
          className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left transition hover:border-orange-300 hover:shadow-sm"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-2xl text-orange-700">
            ↔
          </span>
          <span>
            <span className="block font-semibold text-slate-800">
              Penyesuaian Stok
            </span>
            <span className="mt-1 block text-sm text-slate-500">
              Sesuaikan dengan jumlah stok aktual.
            </span>
          </span>
        </button>
      </div>

      {/* Daftar Produk */}
      <section className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-5">
          <h2 className="font-semibold text-slate-800">
            Persediaan Produk
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-4">SKU</th>
                <th className="px-5 py-4">Nama Produk</th>
                <th className="px-5 py-4">Stok</th>
                <th className="px-5 py-4">Minimum Stok</th>
                <th className="px-5 py-4">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center">
                    Memuat persediaan...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center">
                    Belum ada produk yang dilacak stoknya.
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 text-slate-500">
                      {product.sku}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-800">
                      {product.name}
                    </td>
                    <td className="px-5 py-4 font-semibold">
                      {formatNumber(product.stock)}
                    </td>
                    <td className="px-5 py-4">
                      {formatNumber(product.min_stock)}
                    </td>
                    <td className="px-5 py-4">
                      {product.stock <= 0 ? (
                        <span className="rounded-full bg-red-100 px-3 py-1 text-xs text-red-700">
                          Habis
                        </span>
                      ) : product.stock <= product.min_stock ? (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs text-amber-700">
                          Menipis
                        </span>
                      ) : (
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs text-green-700">
                          Aman
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Riwayat Stok */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-5">
          <h2 className="font-semibold text-slate-800">
            Riwayat Pergerakan Stok
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Menampilkan maksimal 100 aktivitas terbaru.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-4">Tanggal</th>
                <th className="px-5 py-4">Produk</th>
                <th className="px-5 py-4">Jenis</th>
                <th className="px-5 py-4">Jumlah</th>
                <th className="px-5 py-4">Stok Sebelum</th>
                <th className="px-5 py-4">Stok Sesudah</th>
                <th className="px-5 py-4">Catatan</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center">
                    Memuat riwayat...
                  </td>
                </tr>
              ) : movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    Belum ada riwayat pergerakan stok.
                  </td>
                </tr>
              ) : (
                movements.map((movement) => {
                  const product = products.find(
                    (item) => item.id === movement.product_id
                  );

                  return (
                    <tr key={movement.id}>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        {formatDate(movement.created_at)}
                      </td>
                      <td className="px-5 py-4 font-medium">
                        {product?.name ?? "Produk tidak ditemukan"}
                      </td>
                      <td className="px-5 py-4">
                        {movement.movement_type === "in"
                          ? "Stok Masuk"
                          : movement.movement_type === "out"
                            ? "Stok Keluar"
                            : "Penyesuaian"}
                      </td>
                      <td className="px-5 py-4 font-semibold">
                        {movement.movement_type === "in" ? "+" : ""}
                        {formatNumber(movement.quantity)}
                      </td>
                      <td className="px-5 py-4">
                        {formatNumber(movement.stock_before)}
                      </td>
                      <td className="px-5 py-4">
                        {formatNumber(movement.stock_after)}
                      </td>
                      <td className="px-5 py-4 text-slate-500">
                        {movement.note || "-"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Stok */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-6">
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  {mode === "in" ? "Stok Masuk" : "Penyesuaian Stok"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {mode === "in"
                    ? "Tambahkan jumlah persediaan produk."
                    : "Masukkan jumlah stok aktual produk."}
                </p>
              </div>

              <button
                onClick={() => setShowForm(false)}
                disabled={saving}
                className="text-2xl text-slate-400 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Pilih Produk *
                </label>

                <select
                  required
                  value={form.product_id}
                  onChange={(e) =>
                    setForm({ ...form, product_id: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500"
                >
                  <option value="">Pilih produk...</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — Stok: {product.stock}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProduct && (
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">
                    Stok saat ini
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-800">
                    {formatNumber(selectedProduct.stock)}
                  </p>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  {mode === "in" ? "Jumlah Stok Masuk *" : "Stok Aktual Baru *"}
                </label>

                <input
                  required
                  type="number"
                  min={mode === "in" ? "1" : "0"}
                  step="1"
                  value={form.quantity}
                  onChange={(e) =>
                    setForm({ ...form, quantity: e.target.value })
                  }
                  placeholder={
                    mode === "in" ? "Contoh: 10" : "Contoh: 25"
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500"
                />

                {mode === "adjustment" && selectedProduct && (
                  <p className="mt-2 text-xs text-slate-500">
                    Masukkan stok akhir setelah pengecekan fisik, bukan
                    jumlah selisihnya.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Catatan
                </label>

                <textarea
                  rows={3}
                  value={form.note}
                  onChange={(e) =>
                    setForm({ ...form, note: e.target.value })
                  }
                  placeholder="Contoh: Pembelian persediaan dari supplier..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={saving || products.length === 0}
                  className="rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {saving
                    ? "Menyimpan..."
                    : mode === "in"
                      ? "Simpan Stok Masuk"
                      : "Simpan Penyesuaian"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
