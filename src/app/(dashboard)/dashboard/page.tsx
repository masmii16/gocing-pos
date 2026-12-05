
import { createClient } from "@/lib/supabase/server";

function getJakartaDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDays(date: string, amount: number) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + amount);
  return result.toISOString().slice(0, 10);
}

function rupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function DashboardPage() {
  const supabase = await createClient();

  const today = getJakartaDate();
  const tomorrow = addDays(today, 1);
  const sevenDaysAgo = addDays(today, -6);

  const startToday = `${today}T00:00:00+07:00`;
  const startTomorrow = `${tomorrow}T00:00:00+07:00`;
  const startSevenDays = `${sevenDaysAgo}T00:00:00+07:00`;

  const [
    productsResult,
    weeklySalesResult,
    recentSalesResult,
  ] = await Promise.all([
    supabase
      .from("products")
      .select("id, sku, name, stock, min_stock, track_stock")
      .order("name"),

    supabase
      .from("sales")
      .select(
        "id, invoice_number, total, created_at, payment_method, status"
      )
      .eq("status", "completed")
      .gte("created_at", startSevenDays)
      .lt("created_at", startTomorrow)
      .order("created_at", { ascending: true }),

    supabase
      .from("sales")
      .select(
        "id, invoice_number, total, created_at, payment_method, status"
      )
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const products = productsResult.data ?? [];
  const weeklySales = weeklySalesResult.data ?? [];
  const recentSales = recentSalesResult.data ?? [];

  const todaySales = weeklySales.filter((sale) => {
    return getJakartaDate(new Date(sale.created_at)) === today;
  });

  const totalRevenue = todaySales.reduce(
    (sum, sale) => sum + Number(sale.total),
    0
  );

  const totalTransactions = todaySales.length;

  const averageTransaction =
    totalTransactions > 0
      ? totalRevenue / totalTransactions
      : 0;

  const trackedProducts = products.filter(
    (product) => product.track_stock
  );

  const lowStockProducts = trackedProducts.filter(
    (product) =>
      product.stock > 0 &&
      product.stock <= product.min_stock
  );

  const outOfStockProducts = trackedProducts.filter(
    (product) => product.stock <= 0
  );

  const todayPayment = {
    cash: 0,
    qris: 0,
    transfer: 0,
  };

  todaySales.forEach((sale) => {
    const method = sale.payment_method as keyof typeof todayPayment;

    if (method in todayPayment) {
      todayPayment[method] += Number(sale.total);
    }
  });

  const weeklyRevenue = weeklySales.reduce(
    (sum, sale) => sum + Number(sale.total),
    0
  );

  const saleIds = weeklySales.map((sale) => sale.id);

  const { data: saleItems } =
    saleIds.length > 0
      ? await supabase
          .from("sale_items")
          .select("sale_id, product_name, quantity, subtotal")
          .in("sale_id", saleIds)
      : { data: [] };

  const productSales: Record<
    string,
    { name: string; quantity: number; revenue: number }
  > = {};

  (saleItems ?? []).forEach((item) => {
    const name = item.product_name;

    if (!productSales[name]) {
      productSales[name] = {
        name,
        quantity: 0,
        revenue: 0,
      };
    }

    productSales[name].quantity += Number(item.quantity);
    productSales[name].revenue += Number(item.subtotal);
  });

  const bestSellingProducts = Object.values(productSales)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const maxProductQuantity = Math.max(
    ...bestSellingProducts.map((item) => item.quantity),
    1
  );

  const chartData = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(sevenDaysAgo, index);

    const revenue = weeklySales
      .filter(
        (sale) =>
          getJakartaDate(new Date(sale.created_at)) === date
      )
      .reduce((sum, sale) => sum + Number(sale.total), 0);

    return {
      date,
      label: new Date(`${date}T12:00:00+07:00`).toLocaleDateString(
        "id-ID",
        {
          timeZone: "Asia/Jakarta",
          weekday: "short",
        }
      ),
      revenue,
    };
  });

  const maxRevenue = Math.max(
    ...chartData.map((item) => item.revenue),
    1
  );

  const stats = [
    {
      title: "Omzet Hari Ini",
      value: rupiah(totalRevenue),
      description: "Total penjualan selesai hari ini",
      icon: "💰",
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      title: "Transaksi Hari Ini",
      value: totalTransactions.toString(),
      description: "Transaksi berhasil",
      icon: "🧾",
      color: "bg-blue-50 text-blue-700",
    },
    {
      title: "Rata-rata Transaksi",
      value: rupiah(averageTransaction),
      description: "Rata-rata nilai transaksi",
      icon: "📊",
      color: "bg-violet-50 text-violet-700",
    },
    {
      title: "Total Produk",
      value: products.length.toString(),
      description: `${trackedProducts.length} produk menggunakan stok`,
      icon: "📦",
      color: "bg-amber-50 text-amber-700",
    },
  ];

  return (
    <div className="space-y-8">
      {/* HEADER */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ringkasan aktivitas Angkringan Gocing.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700">
          📅{" "}
          {new Date(`${today}T12:00:00+07:00`).toLocaleDateString(
            "id-ID",
            {
              timeZone: "Asia/Jakarta",
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            }
          )}
        </div>
      </section>

      {/* STATISTIK */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.title}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-600">
                {stat.title}
              </p>

              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${stat.color}`}
              >
                {stat.icon}
              </div>
            </div>

            <p className="mt-4 text-xl font-bold text-slate-900">
              {stat.value}
            </p>

            <p className="mt-2 text-xs text-slate-500">
              {stat.description}
            </p>
          </div>
        ))}
      </section>

      {/* GRAFIK DAN PEMBAYARAN */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Grafik Penjualan
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Performa omzet selama 7 hari terakhir
              </p>
            </div>

            <span className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
              7 Hari Terakhir
            </span>
          </div>

          <div className="mt-6">
            <p className="text-sm text-slate-500">
              Total omzet 7 hari
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {rupiah(weeklyRevenue)}
            </p>
          </div>

          <div className="mt-8 flex h-48 items-end justify-between gap-2 border-b border-slate-200 px-1">
            {chartData.map((item) => {
              const height =
                item.revenue > 0
                  ? Math.max((item.revenue / maxRevenue) * 100, 5)
                  : 2;

              return (
                <div
                  key={item.date}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                >
                  <div className="flex h-full w-full items-end justify-center">
                    <div
                      title={`${item.label}: ${rupiah(item.revenue)}`}
                      className="w-full max-w-10 rounded-t-md bg-emerald-500 transition-all hover:bg-emerald-600"
                      style={{ height: `${height}%` }}
                    />
                  </div>

                  <span className="pb-2 text-xs font-medium text-slate-600">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="mt-4 text-xs text-slate-500">
            Grafik menggunakan transaksi berstatus completed.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold text-slate-900">
            Metode Pembayaran
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Ringkasan pembayaran hari ini
          </p>

          <div className="mt-6 space-y-5">
            {[
              {
                name: "Cash",
                value: todayPayment.cash,
                icon: "💵",
              },
              {
                name: "QRIS",
                value: todayPayment.qris,
                icon: "📱",
              },
              {
                name: "Transfer",
                value: todayPayment.transfer,
                icon: "🏦",
              },
            ].map((payment) => (
              <div key={payment.name}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">
                    {payment.icon} {payment.name}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {rupiah(payment.value)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-lg bg-slate-50 p-4">
            <p className="text-xs text-slate-500">
              Total pembayaran hari ini
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {rupiah(totalRevenue)}
            </p>
          </div>
        </div>
      </section>

      {/* PRODUK TERLARIS */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Produk Terlaris
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Berdasarkan jumlah terjual selama 7 hari terakhir
            </p>
          </div>

          <div className="mt-6 space-y-5">
            {bestSellingProducts.length > 0 ? (
              bestSellingProducts.map((product, index) => (
                <div key={product.name}>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-bold text-emerald-700">
                        {index + 1}
                      </span>

                      <span className="truncate text-sm font-semibold text-slate-800">
                        {product.name}
                      </span>
                    </div>

                    <span className="shrink-0 text-sm font-semibold text-slate-700">
                      {product.quantity} terjual
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${(product.quantity / maxProductQuantity) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-sm text-slate-500">
                Belum ada data penjualan produk.
              </p>
            )}
          </div>
        </div>

        {/* MONITORING STOK */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold text-slate-900">
            Monitoring Persediaan
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Kondisi stok produk yang menggunakan pelacakan stok
          </p>

          <div className="mt-5 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-sm font-medium text-amber-700">
                Stok Menipis
              </p>
              <p className="mt-2 text-3xl font-bold text-amber-800">
                {lowStockProducts.length}
              </p>
            </div>

            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-sm font-medium text-red-700">
                Stok Habis
              </p>
              <p className="mt-2 text-3xl font-bold text-red-800">
                {outOfStockProducts.length}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">
              Perlu Perhatian
            </h3>

            {[
              ...outOfStockProducts,
              ...lowStockProducts,
            ].slice(0, 5).length > 0 ? (
              <div className="space-y-3">
                {[
                  ...outOfStockProducts,
                  ...lowStockProducts,
                ]
                  .slice(0, 5)
                  .map((product) => {
                    const isOut = product.stock <= 0;

                    return (
                      <div
                        key={product.id}
                        className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {product.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            SKU: {product.sku || "-"}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                            isOut
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {isOut
                            ? "Habis"
                            : `${product.stock} tersisa`}
                        </span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">
                Semua stok produk dalam kondisi aman.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* TRANSAKSI TERBARU */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Transaksi Terbaru
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Aktivitas transaksi terakhir
            </p>
          </div>

          <a
            href="/transactions"
            className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Lihat Semua →
          </a>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left">
            <thead className="bg-slate-50">
              <tr className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-6 py-4">Invoice</th>
                <th className="px-6 py-4">Tanggal</th>
                <th className="px-6 py-4">Pembayaran</th>
                <th className="px-6 py-4">Total</th>
                <th className="px-6 py-4">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {recentSales.length > 0 ? (
                recentSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 text-sm font-semibold text-slate-800">
                      {sale.invoice_number}
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-600">
                      {formatDate(sale.created_at)}
                    </td>

                    <td className="px-6 py-4 text-sm capitalize text-slate-700">
                      {sale.payment_method}
                    </td>

                    <td className="px-6 py-4 text-sm font-semibold text-slate-900">
                      {rupiah(Number(sale.total))}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          sale.status === "completed"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {sale.status === "completed"
                          ? "Selesai"
                          : "Void"}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    Belum ada transaksi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
