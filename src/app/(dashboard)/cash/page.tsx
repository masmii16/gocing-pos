
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type CashSession = {
  id: string;
  opening_cash: number;
  closing_cash: number | null;
  expected_cash: number | null;
  status: "open" | "closed";
  opened_at: string | null;
  closed_at: string | null;
};

type CashMovement = {
  id: string;
  session_id: string;
  movement_type: "in" | "out";
  amount: number;
  description: string | null;
  created_at: string | null;
};

const currency = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const dateTime = (value: string | null) => {
  if (!value) return "-";

  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

const buttonClass =
  "rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

export default function CashPage() {
  const supabase = useMemo(() => createClient(), []);

  const [session, setSession] = useState<CashSession | null>(null);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [history, setHistory] = useState<CashSession[]>([]);

  const [openingCash, setOpeningCash] = useState("");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementDescription, setMovementDescription] = useState("");
  const [movementType, setMovementType] = useState<"in" | "out">("in");
  const [closingCash, setClosingCash] = useState("");

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [sessionResult, historyResult] = await Promise.all([
        supabase
          .from("cash_sessions")
          .select("*")
          .eq("status", "open")
          .maybeSingle(),

        supabase
          .from("cash_sessions")
          .select("*")
          .eq("status", "closed")
          .order("closed_at", { ascending: false })
          .limit(10),
      ]);

      if (sessionResult.error) throw sessionResult.error;
      if (historyResult.error) throw historyResult.error;

      const activeSession = sessionResult.data as CashSession | null;

      setSession(activeSession);
      setHistory((historyResult.data ?? []) as CashSession[]);

      if (activeSession) {
        const movementResult = await supabase
          .from("cash_movements")
          .select("*")
          .eq("session_id", activeSession.id)
          .order("created_at", { ascending: false });

        if (movementResult.error) throw movementResult.error;

        setMovements((movementResult.data ?? []) as CashMovement[]);
      } else {
        setMovements([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil data manajemen kas."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalIn = movements
    .filter((item) => item.movement_type === "in")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalOut = movements
    .filter((item) => item.movement_type === "out")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const expectedCash = session
    ? Number(session.opening_cash) + totalIn - totalOut
    : 0;

  const runAction = async (
    action: () => Promise<{ error: { message: string } | null }>,
    successMessage: string
  ) => {
    setProcessing(true);
    setError("");
    setSuccess("");

    try {
      const result = await action();

      if (result.error) {
        throw new Error(result.error.message);
      }

      setSuccess(successMessage);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Operasi gagal dilakukan."
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleOpenCash = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const amount = Number(openingCash);

    if (!Number.isFinite(amount) || amount < 0) {
      setError("Modal awal tidak valid.");
      return;
    }

    await runAction(
      async () => {
        const { error } = await (supabase as any).rpc(
          "open_cash_session",
          { p_opening_cash: amount }
        );

        return { error };
      },
      "Sesi kas berhasil dibuka."
    );

    setOpeningCash("");
  };

  const handleMovement = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const amount = Number(movementAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Jumlah transaksi harus lebih dari nol.");
      return;
    }

    if (!movementDescription.trim()) {
      setError("Deskripsi transaksi harus diisi.");
      return;
    }

    await runAction(
      async () => {
        const { error } = await (supabase as any).rpc(
          "add_cash_movement",
          {
            p_movement_type: movementType,
            p_amount: amount,
            p_description: movementDescription.trim(),
          }
        );

        return { error };
      },
      "Transaksi kas berhasil dicatat."
    );

    setMovementAmount("");
    setMovementDescription("");
  };

  const handleCloseCash = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const amount = Number(closingCash);

    if (!Number.isFinite(amount) || amount < 0) {
      setError("Jumlah uang aktual tidak valid.");
      return;
    }

    const confirmed = window.confirm(
      "Apakah kamu yakin ingin menutup sesi kas ini?"
    );

    if (!confirmed) return;

    await runAction(
      async () => {
        const { error } = await (supabase as any).rpc(
          "close_cash_session",
          { p_closing_cash: amount }
        );

        return { error };
      },
      "Sesi kas berhasil ditutup."
    );

    setClosingCash("");
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Manajemen Kas
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola modal awal, transaksi kas, dan penutupan kas harian.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading || processing}
          className={`${buttonClass} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
        >
          Muat Ulang
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat data manajemen kas...
        </div>
      ) : (
        <>
          {!session ? (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5">
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                  Kas belum dibuka
                </span>

                <h2 className="mt-3 text-lg font-bold text-slate-900">
                  Buka Sesi Kas
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Masukkan jumlah uang tunai sebagai modal awal kas.
                </p>
              </div>

              <form onSubmit={handleOpenCash} className="max-w-md space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Modal Awal (Rp)
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={openingCash}
                    onChange={(e) => setOpeningCash(e.target.value)}
                    placeholder="Contoh: 100000"
                    className={inputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={processing}
                  className={`${buttonClass} bg-emerald-600 text-white hover:bg-emerald-700`}
                >
                  {processing ? "Memproses..." : "Buka Kas"}
                </button>
              </form>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Sesi kas aktif
                </span>
                <span className="text-xs text-slate-500">
                  Dibuka: {dateTime(session.opened_at)}
                </span>
              </div>

              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                  label="Modal Awal"
                  value={currency(Number(session.opening_cash))}
                />
                <SummaryCard
                  label="Kas Masuk"
                  value={currency(totalIn)}
                  valueClass="text-emerald-600"
                />
                <SummaryCard
                  label="Kas Keluar"
                  value={currency(totalOut)}
                  valueClass="text-red-600"
                />
                <SummaryCard
                  label="Saldo Seharusnya"
                  value={currency(expectedCash)}
                  valueClass="text-emerald-700"
                />
              </section>

              <section className="grid gap-6 xl:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Catat Transaksi Kas
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Catat uang masuk atau uang keluar selain penjualan.
                  </p>

                  <form
                    onSubmit={handleMovement}
                    className="mt-5 space-y-4"
                  >
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Jenis Transaksi
                      </label>

                      <select
                        value={movementType}
                        onChange={(e) =>
                          setMovementType(e.target.value as "in" | "out")
                        }
                        className={inputClass}
                      >
                        <option value="in">Kas Masuk</option>
                        <option value="out">Kas Keluar</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Jumlah (Rp)
                      </label>

                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={movementAmount}
                        onChange={(e) => setMovementAmount(e.target.value)}
                        placeholder="Contoh: 50000"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Keterangan
                      </label>

                      <input
                        type="text"
                        required
                        maxLength={250}
                        value={movementDescription}
                        onChange={(e) =>
                          setMovementDescription(e.target.value)
                        }
                        placeholder="Contoh: Pembelian perlengkapan"
                        className={inputClass}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={processing}
                      className={`${buttonClass} w-full ${
                        movementType === "in"
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "bg-red-600 text-white hover:bg-red-700"
                      }`}
                    >
                      {processing ? "Memproses..." : "Simpan Transaksi"}
                    </button>
                  </form>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Tutup Sesi Kas
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Hitung uang tunai secara fisik, lalu masukkan jumlah
                    aktual untuk membandingkannya dengan saldo sistem.
                  </p>

                  <div className="mt-5 rounded-lg bg-slate-50 p-4">
                    <p className="text-sm text-slate-500">
                      Saldo seharusnya
                    </p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {currency(expectedCash)}
                    </p>
                  </div>

                  <form
                    onSubmit={handleCloseCash}
                    className="mt-5 space-y-4"
                  >
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Uang Aktual (Rp)
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={closingCash}
                        onChange={(e) => setClosingCash(e.target.value)}
                        placeholder="Masukkan hasil penghitungan uang"
                        className={inputClass}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={processing}
                      className={`${buttonClass} w-full bg-slate-900 text-white hover:bg-slate-800`}
                    >
                      {processing ? "Memproses..." : "Tutup Kas"}
                    </button>
                  </form>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 p-5">
                  <h2 className="font-bold text-slate-900">
                    Mutasi Kas Sesi Aktif
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Termasuk penjualan tunai yang tercatat otomatis dari
                    halaman kasir.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Waktu</th>
                        <th className="px-5 py-3 font-semibold">Jenis</th>
                        <th className="px-5 py-3 font-semibold">Keterangan</th>
                        <th className="px-5 py-3 text-right font-semibold">
                          Jumlah
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {movements.map((item) => (
                        <tr key={item.id}>
                          <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                            {dateTime(item.created_at)}
                          </td>

                          <td className="px-5 py-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                item.movement_type === "in"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {item.movement_type === "in"
                                ? "Masuk"
                                : "Keluar"}
                            </span>
                          </td>

                          <td className="px-5 py-3 text-slate-700">
                            {item.description || "-"}
                          </td>

                          <td
                            className={`whitespace-nowrap px-5 py-3 text-right font-semibold ${
                              item.movement_type === "in"
                                ? "text-emerald-600"
                                : "text-red-600"
                            }`}
                          >
                            {item.movement_type === "in" ? "+" : "-"}
                            {currency(Number(item.amount))}
                          </td>
                        </tr>
                      ))}

                      {movements.length === 0 && (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-5 py-10 text-center text-slate-500"
                          >
                            Belum ada mutasi kas pada sesi ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-5">
              <h2 className="font-bold text-slate-900">
                Riwayat Sesi Kas
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Sepuluh sesi kas terakhir yang sudah ditutup.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Dibuka</th>
                    <th className="px-5 py-3 font-semibold">Ditutup</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Modal Awal
                    </th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Seharusnya
                    </th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Aktual
                    </th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Selisih
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => {
                    const difference =
                      Number(item.closing_cash ?? 0) -
                      Number(item.expected_cash ?? 0);

                    return (
                      <tr key={item.id}>
                        <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                          {dateTime(item.opened_at)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                          {dateTime(item.closed_at)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right text-slate-700">
                          {currency(Number(item.opening_cash))}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right text-slate-700">
                          {currency(Number(item.expected_cash ?? 0))}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right text-slate-700">
                          {currency(Number(item.closing_cash ?? 0))}
                        </td>
                        <td
                          className={`whitespace-nowrap px-5 py-3 text-right font-semibold ${
                            difference < 0
                              ? "text-red-600"
                              : difference > 0
                                ? "text-emerald-600"
                                : "text-slate-600"
                          }`}
                        >
                          {difference > 0 ? "+" : ""}
                          {currency(difference)}
                        </td>
                      </tr>
                    );
                  })}

                  {history.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-slate-500"
                      >
                        Belum ada riwayat sesi kas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  valueClass = "text-slate-900",
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-xl font-bold ${valueClass}`}>{value}</p>
    </div>
  );
}
