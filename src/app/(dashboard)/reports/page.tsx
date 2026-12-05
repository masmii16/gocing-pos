
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database.types";

type Sale = Database["public"]["Tables"]["sales"]["Row"];
type ReportPeriod = "daily" | "monthly" | "yearly";

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const formatNumber = (value: number) =>
  new Intl.NumberFormat("id-ID").format(value);

const getLocalDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getInitialMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const getInitialDate = () => getLocalDate(new Date());

const getInitialYear = () => String(new Date().getFullYear());

function getReportRange(
  period: ReportPeriod,
  value: string
): { start: Date; end: Date } | null {
  if (!value) return null;

  if (period === "daily") {
    const [year, month, day] = value.split("-").map(Number);
    const start = new Date(year, month - 1, day);

    if (
      start.getFullYear() !== year ||
      start.getMonth() !== month - 1 ||
      start.getDate() !== day
    ) {
      return null;
    }

    const end = new Date(year, month - 1, day + 1);
    return { start, end };
  }

  if (period === "monthly") {
    const match = /^(\d{4})-(\d{2})$/.exec(value);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);

    if (month < 1 || month > 12) return null;

    return {
      start: new Date(year, month - 1, 1),
      end: new Date(year, month, 1),
    };
  }

  if (!/^\d{4}$/.test(value)) return null;

  const year = Number(value);
  if (year < 2000 || year > 9999) return null;

  return {
    start: new Date(year, 0, 1),
    end: new Date(year + 1, 0, 1),
  };
}

function getPeriodLabel(
  period: ReportPeriod,
  key: string
): string {
  if (period === "daily") {
    return `${key.slice(11, 13)}:00`;
  }

  if (period === "monthly") {
    const date = new Date(`${key}T12:00:00`);
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
    }).format(date);
  }

  const date = new Date(`${key}-01T12:00:00`);
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
  }).format(date);
}

function getGroupKey(
  period: ReportPeriod,
  createdAt: string
): string {
  const date = new Date(createdAt);

  if (period === "daily") {
    return `${getLocalDate(date)} ${String(date.getHours()).padStart(2, "0")}:00`;
  }

  if (period === "monthly") {
    return getLocalDate(date);
  }

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export default function ReportsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [period, setPeriod] = useState<ReportPeriod>("monthly");
  const [dateValue, setDateValue] = useState(getInitialMonth);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [paymentFilter, setPaymentFilter] = useState("all");

  const range = useMemo(
    () => getReportRange(period, dateValue),
    [period, dateValue]
  );

  const loadReport = useCallback(async () => {
    if (!range) {
      setSales([]);
      setError("Periode laporan tidak valid.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data, error: queryError } = await supabase
        .from("sales")
        .select("*")
        .gte("created_at", range.start.toISOString())
        .lt("created_at", range.end.toISOString())
        .order("created_at", { ascending: true });

      if (queryError) throw queryError;

      setSales(data ?? []);
    } catch (err) {
      console.error("Gagal mengambil laporan:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil data laporan."
      );
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, [supabase, range]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const filteredSales = useMemo(() => {
    return sales.filter(
      (sale) =>
        paymentFilter === "all" ||
        sale.payment_method === paymentFilter
    );
  }, [sales, paymentFilter]);

  const completedSales = filteredSales.filter(
    (sale) => sale.status === "completed"
  );

  const voidSales = filteredSales.filter(
    (sale) => sale.status === "void"
  );

  const totalRevenue = completedSales.reduce(
    (sum, sale) => sum + Number(sale.total),
    0
  );

  const totalSubtotal = completedSales.reduce(
    (sum, sale) => sum + Number(sale.subtotal),
    0
  );

  const totalDiscount = completedSales.reduce(
    (sum, sale) => sum + Number(sale.discount_amount),
    0
  );

  const averageTransaction =
    completedSales.length > 0
      ? totalRevenue / completedSales.length
      : 0;

  const cashRevenue = completedSales
    .filter((sale) => sale.payment_method === "cash")
    .reduce((sum, sale) => sum + Number(sale.total), 0);

  const qrisRevenue = completedSales
    .filter((sale) => sale.payment_method === "qris")
    .reduce((sum, sale) => sum + Number(sale.total), 0);

  const transferRevenue = completedSales
    .filter((sale) => sale.payment_method === "transfer")
    .reduce((sum, sale) => sum + Number(sale.total), 0);

  const chartData = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; revenue: number; transactions: number }
    >();

    completedSales.forEach((sale) => {
      const key = getGroupKey(period, sale.created_at);
      const current = groups.get(key) ?? {
        key,
        revenue: 0,
        transactions: 0,
      };

      current.revenue += Number(sale.total);
      current.transactions += 1;

      groups.set(key, current);
    });

    return Array.from(groups.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );
  }, [completedSales, period]);

  const maxRevenue = Math.max(
    ...chartData.map((item) => item.revenue),
    1
  );

  const reportTitle =
    period === "daily"
      ? "Laporan Penjualan Harian"
      : period === "monthly"
        ? "Laporan Penjualan Bulanan"
        : "Laporan Penjualan Tahunan";

  const periodDescription = useMemo(() => {
    if (!range) return "";

    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: period === "daily" ? "full" : "long",
    }).format(range.start);
  }, [range, period]);

  const exportCSV = () => {
    if (filteredSales.length === 0) {
      alert("Tidak ada data transaksi untuk diekspor.");
      return;
    }

    const headers = [
      "Invoice",
      "Tanggal",
      "Tipe Pesanan",
      "Metode Pembayaran",
      "Subtotal",
      "Diskon",
      "Total",
      "Jumlah Dibayar",
      "Kembalian",
      "Status",
    ];

    const rows = filteredSales.map((sale) => [
      sale.invoice_number,
      sale.created_at,
      sale.order_type,
      sale.payment_method,
      sale.subtotal,
      sale.discount_amount,
      sale.total,
      sale.amount_received,
      sale.change_amount,
      sale.status,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            return `"${text.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `laporan-gocing-${period}-${dateValue}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    const printWindow = window.open("", "_blank", "width=900,height=700");

    if (!printWindow) {
      alert("Izinkan pop-up browser untuk mencetak laporan.");
      return;
    }

    const rows = filteredSales
      .map(
        (sale) => `
          <tr>
            <td>${sale.invoice_number}</td>
            <td>${new Date(sale.created_at).toLocaleString("id-ID")}</td>
            <td>${sale.payment_method.toUpperCase()}</td>
            <td>${sale.status === "completed" ? "Selesai" : "Void"}</td>
            <td class="number">${formatRupiah(Number(sale.total))}</td>
          </tr>
        `
      )
      .join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>${reportTitle}</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            color: #111827;
            padding: 24px;
          }
          h1 { margin-bottom: 5px; }
          .muted { color: #64748b; }
          .summary {
            display: flex;
            gap: 32px;
            margin: 24px 0;
          }
          .summary div { flex: 1; }
          .summary strong { display: block; margin-top: 6px; }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
          }
          th, td {
            border: 1px solid #e2e8f0;
            padding: 10px;
            font-size: 12px;
            text-align: left;
          }
          th { background: #f1f5f9; }
          .number { text-align: right; }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <h1>GOCING POS</h1>
        <div>${reportTitle}</div>
        <p class="muted">${periodDescription}</p>

        <div class="summary">
          <div>
            Total Penjualan
            <strong>${formatRupiah(totalRevenue)}</strong>
          </div>
          <div>
            Transaksi Selesai
            <strong>${completedSales.length}</strong>
          </div>
          <div>
            Transaksi Void
            <strong>${voidSales.length}</strong>
          </div>
        </div>

        <h3>Rincian Transaksi</h3>
        <table>
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Tanggal</th>
              <th>Pembayaran</th>
              <th>Status</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <script>
          window.onload = () => window.print();
        </script>
      </body>
      </html>
    `);

    printWindow.document.close();
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Laporan Penjualan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Analisis penjualan Angkringan Gocing berdasarkan periode.
          </p>
        </div>

        <button
          onClick={() => void loadReport()}
          disabled={loading}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 opacity-100 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
        >
          {loading ? "Memuat..." : "↻ Refresh"}
        </button>
      </div>

      {/* Period selector */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">
          Periode Laporan
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Jenis Laporan
            </label>

            <select
              value={period}
              onChange={(event) => {
                const nextPeriod = event.target.value as ReportPeriod;
                setPeriod(nextPeriod);

                if (nextPeriod === "daily") {
                  setDateValue(getInitialDate());
                } else if (nextPeriod === "monthly") {
                  setDateValue(getInitialMonth());
                } else {
                  setDateValue(getInitialYear());
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 opacity-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="daily">Harian</option>
              <option value="monthly">Bulanan</option>
              <option value="yearly">Tahunan</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              {period === "daily"
                ? "Pilih Tanggal"
                : period === "monthly"
                  ? "Pilih Bulan"
                  : "Pilih Tahun"}
            </label>

            <input
              type={
                period === "daily"
                  ? "date"
                  : period === "monthly"
                    ? "month"
                    : "number"
              }
              min={period === "yearly" ? "2000" : undefined}
              max={period === "yearly" ? "9999" : undefined}
              value={dateValue}
              onChange={(event) => setDateValue(event.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 opacity-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Periode: <span className="font-semibold text-slate-900">{periodDescription || "-"}</span>
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={exportCSV}
              disabled={loading || filteredSales.length === 0}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-500"
            >
              ↓ Export CSV
            </button>

            <button
              onClick={printReport}
              disabled={loading || filteredSales.length === 0}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              Cetak Laporan
            </button>
          </div>
        </div>
      </section>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Summary */}
      <section>
        <div className="mb-4">
          <h2 className="font-semibold text-slate-900">
            Ringkasan Penjualan
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Data berdasarkan periode dan filter pembayaran yang dipilih.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-600">
              Total Penjualan
            </p>
            <p className="mt-2 text-xl font-bold text-emerald-700">
              {formatRupiah(totalRevenue)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Transaksi completed
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-600">
              Transaksi Selesai
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatNumber(completedSales.length)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Penjualan berhasil
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-600">
              Rata-rata Transaksi
            </p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {formatRupiah(averageTransaction)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Rata-rata per transaksi selesai
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-600">
              Transaksi Void
            </p>
            <p className="mt-2 text-2xl font-bold text-red-600">
              {formatNumber(voidSales.length)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Tidak dihitung sebagai pendapatan
            </p>
          </div>
        </div>
      </section>

      {/* Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">
              Grafik Penjualan
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {period === "daily"
                ? "Penjualan berdasarkan jam"
                : period === "monthly"
                  ? "Penjualan berdasarkan tanggal"
                  : "Penjualan berdasarkan bulan"}
            </p>
          </div>
          <span className="text-sm font-semibold text-emerald-700">
            {formatRupiah(totalRevenue)}
          </span>
        </div>

        {loading ? (
          <div className="flex h-56 items-center justify-center text-sm text-slate-500">
            Memuat grafik...
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex h-56 items-center justify-center text-sm text-slate-500">
            Belum ada penjualan pada periode ini.
          </div>
        ) : (
          <div className="mt-6">
            <div className="flex h-56 items-end gap-2 overflow-x-auto border-b border-slate-200 pb-2">
              {chartData.map((item) => {
                const height = Math.max(
                  (item.revenue / maxRevenue) * 100,
                  3
                );

                return (
                  <div
                    key={item.key}
                    className="group flex h-full min-w-[28px] flex-1 flex-col items-center justify-end"
                    title={`${getPeriodLabel(period, item.key)}: ${formatRupiah(item.revenue)} (${item.transactions} transaksi)`}
                  >
                    <div className="mb-2 hidden text-center text-[10px] font-medium text-slate-700 group-hover:block">
                      {formatRupiah(item.revenue)}
                    </div>
                    <div
                      className="w-full max-w-12 rounded-t-md bg-emerald-500 transition hover:bg-emerald-700"
                      style={{ height: `${height}%` }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex gap-2 overflow-x-auto">
              {chartData.map((item) => (
                <div
                  key={item.key}
                  className="min-w-[28px] flex-1 text-center text-[10px] text-slate-600"
                >
                  {getPeriodLabel(period, item.key)}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Payment summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">
          Ringkasan Metode Pembayaran
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { label: "Cash", value: cashRevenue },
            { label: "QRIS", value: qrisRevenue },
            { label: "Transfer", value: transferRevenue },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl bg-slate-50 p-4"
            >
              <p className="text-sm font-medium text-slate-600">
                {item.label}
              </p>
              <p className="mt-2 text-lg font-bold text-slate-900">
                {formatRupiah(item.value)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Additional summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">
          Rincian Pendapatan
        </h2>

        <div className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-slate-600">Subtotal penjualan</span>
            <span className="font-semibold text-slate-900">
              {formatRupiah(totalSubtotal)}
            </span>
          </div>

          <div className="flex justify-between gap-3">
            <span className="text-slate-600">Total diskon</span>
            <span className="font-semibold text-slate-900">
              {formatRupiah(totalDiscount)}
            </span>
          </div>

          <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
            <span className="font-semibold text-slate-900">
              Pendapatan bersih penjualan
            </span>
            <span className="font-bold text-emerald-700">
              {formatRupiah(totalRevenue)}
            </span>
          </div>
        </div>
      </section>

      {/* Payment filter and transaction table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">
              Detail Transaksi
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Daftar transaksi pada periode terpilih.
            </p>
          </div>

          <select
            value={paymentFilter}
            onChange={(event) => setPaymentFilter(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 opacity-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          >
            <option value="all">Semua Pembayaran</option>
            <option value="cash">Cash</option>
            <option value="qris">QRIS</option>
            <option value="transfer">Transfer</option>
          </select>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Memuat transaksi...
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada transaksi pada periode ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-5 py-4">Invoice</th>
                  <th className="px-5 py-4">Tanggal</th>
                  <th className="px-5 py-4">Pembayaran</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Total</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      {sale.invoice_number}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                      {new Date(sale.created_at).toLocaleString("id-ID")}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-700">
                      {sale.payment_method.toUpperCase()}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          sale.status === "completed"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {sale.status === "completed" ? "Selesai" : "Void"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-slate-900">
                      {formatRupiah(Number(sale.total))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
