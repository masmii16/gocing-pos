"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ProductForm from "@/components/products/product-form";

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
  created_at: string;
  updated_at: string;
};

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selectedProduct, setSelectedProduct] =
  useState<Product | null>(null);

  const supabase = createClient();

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("name", { ascending: true });

    if (error) {
      console.error(error);
      setError(error.message);
      setProducts([]);
    } else {
      setProducts((data ?? []) as Product[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const formatRupiah = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value);

  const filteredProducts = products.filter((product) =>
    `${product.name} ${product.sku}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const lowStock = products.filter(
    (p) => p.track_stock && p.stock > 0 && p.stock <= p.min_stock
  ).length;

  const outOfStock = products.filter(
    (p) => p.track_stock && p.stock <= 0
  ).length;

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Manajemen Produk
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola menu, harga jual, dan persediaan GOCING.
          </p>
        </div>

        <button
        onClick={() => {
            setSelectedProduct(null);
            setShowForm(true);
        }}
        className="rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700"
        >
        + Tambah Produk
        </button>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Total Produk</p>
          <p className="mt-2 text-2xl font-bold text-slate-800">
            {products.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Stok Menipis</p>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {lowStock}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Stok Habis</p>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {outOfStock}
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-slate-800">
            Daftar Produk
          </h2>

          <div className="flex gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau SKU..."
              className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm outline-none focus:border-orange-500 sm:w-72"
            />

            <button
              onClick={loadProducts}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="m-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            Gagal memuat produk: {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-4">SKU</th>
                <th className="px-5 py-4">Nama Produk</th>
                <th className="px-5 py-4">Harga</th>
                <th className="px-5 py-4">Stok</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    Memuat produk...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    Produk belum tersedia.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 text-slate-500">
                      {product.sku}
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-800">
                        {product.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {product.description || "Tidak ada deskripsi"}
                      </p>
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">
                        {formatRupiah(Number(product.price))}
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">
                        {product.track_stock ? product.stock : "Tidak dilacak"}
                    </td>

                    <td className="px-5 py-4">
                      {!product.is_available ? (
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                          Tidak tersedia
                        </span>
                      ) : !product.track_stock ? (
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs text-green-700">
                          Tersedia
                        </span>
                      ) : product.stock <= 0 ? (
                        <span className="rounded-full bg-red-100 px-3 py-1 text-xs text-red-700">
                          Habis
                        </span>
                      ) : product.stock <= product.min_stock ? (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs text-amber-700">
                          Menipis
                        </span>
                      ) : (
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs text-green-700">
                          Tersedia
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4">
                    <button
                    onClick={() => {
                        setSelectedProduct(product);
                        setShowForm(true);
                    }}
                    className="font-medium text-orange-600 hover:underline"
                    >
                    Edit
                    </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

        {/* Modal Tambah dan Edit Produk */}
        {showForm && (
        <ProductForm
            initialProduct={selectedProduct}
            onClose={() => {
            setShowForm(false);
            setSelectedProduct(null);
            }}
            onSuccess={() => {
            void loadProducts();

            alert(
                selectedProduct
                ? "Produk berhasil diperbarui!"
                : "Produk berhasil ditambahkan!"
            );
            }}
        />
        )}
    </main>
  );
}
