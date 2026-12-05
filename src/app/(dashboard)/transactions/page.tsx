
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database.types";

type Sale = Database["public"]["Tables"]["sales"]["Row"];
type SaleItem = Database["public"]["Tables"]["sale_items"]["Row"];

type PaymentFilter = "all" | "cash" | "qris" | "transfer";
type StatusFilter = "all" | "completed" | "void";
type PaperSize = "58mm" | "80mm";

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const getLocalDate = (value: string) => {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
  });

export default function TransactionsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [paymentFilter, setPaymentFilter] =
    useState<PaymentFilter>("all");
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("all");

  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [paperSize, setPaperSize] = useState<PaperSize>("80mm");
  const [cancelReason, setCancelReason] = useState("");
const [cancelLoading, setCancelLoading] = useState(false);
const [cancelError, setCancelError] = useState("");

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data: salesData, error: salesError } = await supabase
        .from("sales")
        .select("*")
        .order("created_at", { ascending: false });

      if (salesError) throw salesError;

      const loadedSales = salesData ?? [];
      setSales(loadedSales);

      if (loadedSales.length === 0) {
        setSaleItems([]);
        return;
      }

      const saleIds = loadedSales.map((sale) => sale.id);

      const { data: itemsData, error: itemsError } = await supabase
        .from("sale_items")
        .select("*")
        .in("sale_id", saleIds);

      if (itemsError) throw itemsError;

      setSaleItems(itemsData ?? []);
    } catch (err) {
      console.error("Gagal memuat transaksi:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil data transaksi."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  const handleCancelSale = async () => {
  if (!selectedSale) return;

  const reason = cancelReason.trim();

  if (!reason) {
    setCancelError("Alasan pembatalan wajib diisi.");
    return;
  }

  const confirmed = window.confirm(
    `Apakah kamu yakin ingin membatalkan transaksi ${selectedSale.invoice_number}?\n\n` +
    `Metode pembayaran: ${selectedSale.payment_method.toUpperCase()}\n` +
    `Total refund: ${formatRupiah(Number(selectedSale.total))}\n\n` +
    `Pastikan pengembalian uang sudah dilakukan kepada pelanggan.`
  );

  if (!confirmed) return;

  setCancelLoading(true);
  setCancelError("");

  try {
    const { data, error: rpcError } = await (supabase as any).rpc(
      "cancel_sale",
      {
        p_sale_id: selectedSale.id,
        p_reason: reason,
      }
    );

    if (rpcError) throw rpcError;

    if (!data?.success) {
      throw new Error(
        data?.message || "Pembatalan transaksi gagal."
      );
    }

    // Perbarui tampilan transaksi
    setSelectedSale({
      ...selectedSale,
      status: "void",
      void_reason: reason,
      voided_at: new Date().toISOString(),
    } as Sale);

    setCancelReason("");

    await loadTransactions();

    alert(
      `Transaksi ${selectedSale.invoice_number} berhasil dibatalkan.`
    );


  } catch (err: unknown) {
    console.error("CANCEL SALE ERROR RAW:", err);

    let errorMessage =
      "Terjadi kesalahan saat membatalkan transaksi.";

    if (err && typeof err === "object") {
      const error = err as {
        message?: string;
        details?: string;
        hint?: string;
        code?: string;
      };

      console.error("CANCEL SALE ERROR DETAILS:", {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code,
      });

      errorMessage = [
        error.message,
        error.details,
        error.hint,
        error.code ? `Kode: ${error.code}` : "",
      ]
        .filter(Boolean)
        .join(" | ") || errorMessage;
    } else if (err instanceof Error) {
      errorMessage = err.message;
    }

    setCancelError(errorMessage);

  } finally {
    setCancelLoading(false);
  }
};

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      const matchesSearch = sale.invoice_number
        .toLowerCase()
        .includes(search.trim().toLowerCase());

      const matchesDate =
        !dateFilter || getLocalDate(sale.created_at) === dateFilter;

      const matchesPayment =
        paymentFilter === "all" ||
        sale.payment_method === paymentFilter;

      const matchesStatus =
        statusFilter === "all" || sale.status === statusFilter;

      return (
        matchesSearch &&
        matchesDate &&
        matchesPayment &&
        matchesStatus
      );
    });
  }, [sales, search, dateFilter, paymentFilter, statusFilter]);

  const totalTransactions = filteredSales.length;

  const totalRevenue = filteredSales.reduce((total, sale) => {
    return total + (sale.status === "completed" ? Number(sale.total) : 0);
  }, 0);

  const completedTransactions = filteredSales.filter(
    (sale) => sale.status === "completed"
  ).length;

  const selectedItems = selectedSale
    ? saleItems.filter((item) => item.sale_id === selectedSale.id)
    : [];

  const handlePrint = () => {
    if (!selectedSale) return;

    const receiptWindow = window.open("", "_blank", "width=450,height=700");

    if (!receiptWindow) {
      alert("Browser memblokir jendela cetak. Izinkan pop-up untuk situs ini.");
      return;
    }

    const itemsHtml = selectedItems
      .map(
        (item) => `
          <div class="item">
            <div class="item-name">
              ${escapeHtml(item.product_name)} × ${item.quantity}
            </div>
            <div class="item-total">
              ${formatRupiah(Number(item.subtotal))}
            </div>
          </div>
        `
      )
      .join("");

    const receiptHtml = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8" />
        <title>Struk ${escapeHtml(selectedSale.invoice_number)}</title>
        <style>
          @page {
            size: ${paperSize} auto;
            margin: 2mm;
          }

          * {
            box-sizing: border-box;
          }

          body {
            width: ${paperSize === "58mm" ? "54mm" : "72mm"};
            margin: 0 auto;
            padding: 3mm 0;
            font-family: Arial, sans-serif;
            color: #111;
            font-size: 11px;
          }

          .center { text-align: center; }
          .store-name {
            font-size: 20px;
            font-weight: bold;
            margin-bottom: 4px;
          }
          .muted { color: #555; }
          .line {
            border-top: 1px dashed #333;
            margin: 9px 0;
          }
          .row, .item {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            margin: 5px 0;
          }
          .item-name {
            flex: 1;
            overflow-wrap: anywhere;
          }
          .item-total {
            text-align: right;
            white-space: nowrap;
          }
          .total {
            font-weight: bold;
            font-size: 14px;
          }
          .footer {
            margin-top: 16px;
            text-align: center;
          }
        </style>
      </head>
      <body>
        <div class="center">
          <div class="store-name">GOCING</div>
          <div>Angkringan Gocing</div>
          <div class="muted">Struk Pembayaran</div>
        </div>

        <div class="line"></div>

        <div>Invoice: ${escapeHtml(selectedSale.invoice_number)}</div>
        <div>Tanggal: ${escapeHtml(formatDate(selectedSale.created_at))}</div>
        <div>Tipe: ${
          selectedSale.order_type === "dine_in" ? "Dine In" : "Takeaway"
        }</div>
        ${
          selectedSale.customer_name
            ? `<div>Pelanggan: ${escapeHtml(selectedSale.customer_name)}</div>`
            : ""
        }

        <div class="line"></div>

        ${itemsHtml}

        <div class="line"></div>

        <div class="row">
          <span>Subtotal</span>
          <span>${formatRupiah(Number(selectedSale.subtotal))}</span>
        </div>
        <div class="row">
          <span>Diskon</span>
          <span>${formatRupiah(Number(selectedSale.discount_amount))}</span>
        </div>
        <div class="row total">
          <span>Total</span>
          <span>${formatRupiah(Number(selectedSale.total))}</span>
        </div>
        <div class="row">
          <span>Pembayaran</span>
          <span>${escapeHtml(selectedSale.payment_method.toUpperCase())}</span>
        </div>
        <div class="row">
          <span>Dibayar</span>
          <span>${formatRupiah(Number(selectedSale.amount_received))}</span>
        </div>
        <div class="row">
          <span>Kembalian</span>
          <span>${formatRupiah(Number(selectedSale.change_amount))}</span>
        </div>

        <div class="line"></div>

        <div class="footer">
          <div>Terima kasih telah berkunjung!</div>
          <div>Selamat menikmati pesanan Anda.</div>
        </div>

        <script>
          window.onload = function () {
            window.print();
          };
        </script>
      </body>
      </html>
    `;

    receiptWindow.document.open();
    receiptWindow.document.write(receiptHtml);
    receiptWindow.document.close();
  };

  const resetFilters = () => {
    setSearch("");
    setDateFilter("");
    setPaymentFilter("all");
    setStatusFilter("all");
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Riwayat Transaksi
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Pantau transaksi dan cetak ulang struk penjualan.
          </p>
        </div>

        <button
          onClick={() => void loadTransactions()}
          disabled={loading}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? "Memuat..." : "↻ Refresh Data"}
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-500">
            Total Transaksi
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {totalTransactions}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Sesuai filter yang dipilih
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-500">
            Transaksi Selesai
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {completedTransactions}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Status completed
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 lg:col-span-1">
          <p className="text-sm font-medium text-slate-500">
            Total Penjualan
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatRupiah(totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Tidak termasuk transaksi void
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="font-semibold text-slate-900">
            Filter Transaksi
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Cari dan saring transaksi berdasarkan informasi penjualan.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nomor invoice..."
            className="min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />

          <input
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            className="min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />

          <select
            value={paymentFilter}
            onChange={(event) =>
              setPaymentFilter(event.target.value as PaymentFilter)
            }
            className="min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          >
            <option value="all">Semua Pembayaran</option>
            <option value="cash">Cash</option>
            <option value="qris">QRIS</option>
            <option value="transfer">Transfer</option>
          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            className="min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          >
            <option value="all">Semua Status</option>
            <option value="completed">Selesai</option>
            <option value="void">Void</option>
          </select>
        </div>

        <div className="mt-3 flex justify-end">
          <button
            onClick={resetFilters}
            className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Reset Filter
          </button>
        </div>
      </div>

      {/* Transaction table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">
              Daftar Transaksi
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {filteredSales.length} transaksi ditemukan
            </p>
          </div>
        </div>

        {error && (
          <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Gagal memuat transaksi: {error}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Memuat data transaksi...
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-3xl">🧾</div>
            <p className="mt-3 font-semibold text-slate-800">
              Tidak ada transaksi ditemukan
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Coba ubah kata pencarian atau filter transaksi.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Invoice</th>
                  <th className="px-5 py-4 font-semibold">Tanggal</th>
                  <th className="px-5 py-4 font-semibold">Tipe Pesanan</th>
                  <th className="px-5 py-4 font-semibold">Pembayaran</th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Total
                  </th>
                  <th className="px-5 py-4 text-center font-semibold">
                    Status
                  </th>
                  <th className="px-5 py-4 text-center font-semibold">
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredSales.map((sale) => (
                  <tr
                    key={sale.id}
                    className="transition hover:bg-slate-50/80"
                  >
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      {sale.invoice_number}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {formatDate(sale.created_at)}
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {sale.order_type === "dine_in"
                        ? "Dine In"
                        : "Takeaway"}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-700">
                      {sale.payment_method.toUpperCase()}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-slate-900">
                      {formatRupiah(Number(sale.total))}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          sale.status === "completed"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {sale.status === "completed" ? "Selesai" : "Void"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-center">
                      <button
  onClick={() => {
    setSelectedSale(sale);
    setCancelReason("");
    setCancelError("");
  }}
  className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
>
  Detail
</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail modal */}
      {selectedSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setSelectedSale(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Detail Transaksi
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedSale.invoice_number}
                </p>
              </div>
              <button
                onClick={() => setSelectedSale(null)}
                className="rounded-lg p-2 text-xl text-slate-500 hover:bg-slate-100"
                aria-label="Tutup detail"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Tanggal Transaksi</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {formatDate(selectedSale.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedSale.status === "completed" ? "Selesai" : "Void"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tipe Pesanan</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedSale.order_type === "dine_in"
                      ? "Dine In"
                      : "Takeaway"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Nama Pelanggan</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedSale.customer_name || "-"}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="mb-3 font-semibold text-slate-900">
                  Item Pesanan
                </h3>

                {selectedItems.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Tidak ada detail item transaksi.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between gap-4 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-800">
                            {item.product_name}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {item.quantity} × {formatRupiah(Number(item.price))}
                          </p>
                        </div>
                        <p className="whitespace-nowrap font-semibold text-slate-900">
                          {formatRupiah(Number(item.subtotal))}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatRupiah(Number(selectedSale.subtotal))}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Diskon</span>
                  <span>
                    {formatRupiah(Number(selectedSale.discount_amount))}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-3 text-base font-bold text-slate-900">
                  <span>Total</span>
                  <span>{formatRupiah(Number(selectedSale.total))}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Metode Pembayaran</span>
                  <span>{selectedSale.payment_method.toUpperCase()}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Jumlah Dibayar</span>
                  <span>
                    {formatRupiah(Number(selectedSale.amount_received))}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Kembalian</span>
                  <span>
                    {formatRupiah(Number(selectedSale.change_amount))}
                  </span>
                </div>
              </div>

              {/* Cancellation Information */}
{selectedSale.status === "void" ? (
  <div className="rounded-xl border border-red-200 bg-red-50 p-4">
    <h3 className="font-semibold text-red-800">
      Transaksi Dibatalkan
    </h3>

    <div className="mt-3 space-y-2 text-sm">
      <div>
        <p className="text-red-600">Alasan Pembatalan</p>
        <p className="font-medium text-red-900">
          {(selectedSale as any).void_reason || "-"}
        </p>
      </div>

      <div>
        <p className="text-red-600">Waktu Pembatalan</p>
        <p className="font-medium text-red-900">
          {(selectedSale as any).voided_at
            ? formatDate((selectedSale as any).voided_at)
            : "-"}
        </p>
      </div>
    </div>
  </div>
) : (
  <div className="rounded-xl border border-red-200 bg-white p-4">
    <h3 className="font-semibold text-slate-900">
      Pembatalan Transaksi
    </h3>

    <p className="mt-1 text-sm text-slate-500">
      Batalkan transaksi jika pesanan harus dikembalikan.
      Stok dan pencatatan kas akan diperbarui secara otomatis.
    </p>

    {selectedSale.payment_method === "cash" ? (
      <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
        <strong>Perhatian:</strong> Pembatalan transaksi tunai
        membutuhkan sesi kas aktif. Uang harus dikembalikan
        kepada pelanggan dan akan dicatat sebagai kas keluar.
      </div>
    ) : (
      <div className="mt-3 rounded-lg bg-blue-50 p-3 text-xs text-blue-800">
        <strong>Perhatian:</strong> Transaksi ini menggunakan
        {` ${selectedSale.payment_method.toUpperCase()}. `}
        Pengembalian dana harus diproses secara terpisah
        melalui penyedia pembayaran.
      </div>
    )}

    <div className="mt-4">
      <label className="mb-2 block text-sm font-semibold text-slate-700">
        Alasan Pembatalan
      </label>

      <textarea
        value={cancelReason}
        onChange={(event) => {
          setCancelReason(event.target.value);
          setCancelError("");
        }}
        placeholder="Contoh: Pesanan dibatalkan oleh pelanggan..."
        rows={3}
        disabled={cancelLoading}
        className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 disabled:bg-slate-100"
      />
    </div>

    {cancelError && (
      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        {cancelError}
      </div>
    )}

    <button
      onClick={handleCancelSale}
      disabled={cancelLoading || !cancelReason.trim()}
      className="mt-4 w-full rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {cancelLoading
        ? "Memproses Pembatalan..."
        : "Batalkan Transaksi"}
    </button>
  </div>
)}

              <div className="border-t border-slate-100 pt-4">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Ukuran Kertas Struk
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setPaperSize("58mm")}
                    className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                      paperSize === "58mm"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Thermal 58mm
                  </button>
                  <button
                    onClick={() => setPaperSize("80mm")}
                    className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                      paperSize === "80mm"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Thermal 80mm
                  </button>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  onClick={() => setSelectedSale(null)}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Tutup
                </button>
                <button
                  onClick={handlePrint}
                  disabled={selectedSale.status !== "completed"}
                  className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cetak Ulang Struk
                </button>
              </div>

              {selectedSale.status === "void" && (
                <p className="text-xs text-red-600">
                  Transaksi berstatus void. Cetak ulang struk dinonaktifkan.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
