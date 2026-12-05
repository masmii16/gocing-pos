
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  sku: string | null;
  name: string;
  price: number;
  stock: number;
  track_stock: boolean;
  is_available: boolean;
  category_id: string | null;
};

type Category = {
  id: string;
  name: string;
};

type CartItem = {
  product: Product;
  quantity: number;
};

type OrderType = "dine_in" | "takeaway";
type PaymentMethod = "cash" | "qris" | "transfer";

type Receipt = {
  invoice_number: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
  amount_received: number;
  change: number;
  payment_method: PaymentMethod;
  order_type: OrderType;
  customer_name: string;
  created_at: string;
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100";

const selectClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100";

export default function CashierPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const [orderType, setOrderType] =
    useState<OrderType>("takeaway");

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("cash");

  const [customerName, setCustomerName] = useState("");
  const [discount, setDiscount] = useState("0");
  const [amountReceived, setAmountReceived] = useState("");

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    const [productResult, categoryResult] = await Promise.all([
      supabase
        .from("products")
        .select(
          "id, sku, name, price, stock, track_stock, is_available, category_id"
        )
        .eq("is_available", true)
        .order("name"),

      supabase
        .from("categories")
        .select("id, name")
        .order("name"),
    ]);

    if (productResult.error) {
      setErrorMessage(productResult.error.message);
      setLoading(false);
      return;
    }

    if (categoryResult.error) {
      setErrorMessage(categoryResult.error.message);
      setLoading(false);
      return;
    }

    setProducts((productResult.data ?? []) as Product[]);
    setCategories((categoryResult.data ?? []) as Category[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredProducts = products.filter((product) => {
    const keyword = search.trim().toLowerCase();

    const matchesSearch =
      !keyword ||
      product.name.toLowerCase().includes(keyword) ||
      (product.sku ?? "").toLowerCase().includes(keyword);

    const matchesCategory =
      selectedCategory === "all" ||
      product.category_id === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const subtotal = cart.reduce(
    (sum, item) =>
      sum + Number(item.product.price) * item.quantity,
    0
  );

  const discountValue = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - discountValue);
  const received = Math.max(0, Number(amountReceived) || 0);

  const change =
    paymentMethod === "cash" ? received - total : 0;

  const addToCart = (product: Product) => {
    setErrorMessage("");
    setSuccessMessage("");
    setReceipt(null);

    if (product.track_stock && product.stock <= 0) {
      setErrorMessage(`Stok ${product.name} sedang habis.`);
      return;
    }

    setCart((current) => {
      const existing = current.find(
        (item) => item.product.id === product.id
      );

      if (existing) {
        if (
          product.track_stock &&
          existing.quantity >= product.stock
        ) {
          setErrorMessage(
            `Stok ${product.name} tidak mencukupi.`
          );
          return current;
        }

        return current.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { product, quantity: 1 }];
    });
  };

  const updateQuantity = (
    productId: string,
    quantity: number
  ) => {
    if (quantity <= 0) {
      setCart((current) =>
        current.filter(
          (item) => item.product.id !== productId
        )
      );
      return;
    }

    const item = cart.find(
      (cartItem) => cartItem.product.id === productId
    );

    if (
      item?.product.track_stock &&
      quantity > item.product.stock
    ) {
      setErrorMessage(
        `Stok ${item.product.name} hanya tersedia ${item.product.stock}.`
      );
      return;
    }

    setErrorMessage("");

    setCart((current) =>
      current.map((cartItem) =>
        cartItem.product.id === productId
          ? { ...cartItem, quantity }
          : cartItem
      )
    );
  };

  const handleCheckout = async () => {
    setErrorMessage("");
    setSuccessMessage("");

    if (cart.length === 0) {
      setErrorMessage("Keranjang masih kosong.");
      return;
    }

    if (discountValue > subtotal) {
      setErrorMessage(
        "Diskon tidak boleh melebihi subtotal."
      );
      return;
    }

    if (
      paymentMethod === "cash" &&
      received < total
    ) {
      setErrorMessage(
        "Uang yang diterima belum mencukupi."
      );
      return;
    }

    if (
      cart.some(
        (item) =>
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0
      )
    ) {
      setErrorMessage(
        "Jumlah produk dalam keranjang tidak valid."
      );
      return;
    }

    setProcessing(true);

    try {
      const receiptItems = [...cart];

      const { data, error } = await supabase.rpc(
        "checkout_sale",
        {
          p_items: receiptItems.map((item) => ({
            product_id: item.product.id,
            quantity: item.quantity,
          })),
          p_order_type: orderType,
          p_payment_method: paymentMethod,
          p_amount_received:
            paymentMethod === "cash" ? received : null,
          p_discount_amount: discountValue,
          p_customer_name: customerName.trim() || null,
        }
      );

      if (error) {
        throw error;
      }

      const result = data as {
        success?: boolean;
        invoice_number?: string;
        subtotal?: number;
        discount?: number;
        total?: number;
        amount_received?: number;
        change?: number;
      };

      if (!result?.success || !result.invoice_number) {
        throw new Error(
          "Respons checkout tidak valid."
        );
      }

      setReceipt({
        invoice_number: result.invoice_number,
        items: receiptItems,
        subtotal: Number(result.subtotal ?? subtotal),
        discount: Number(result.discount ?? discountValue),
        total: Number(result.total ?? total),
        amount_received: Number(
          result.amount_received ?? received
        ),
        change: Number(result.change ?? change),
        payment_method: paymentMethod,
        order_type: orderType,
        customer_name: customerName.trim(),
        created_at: new Date().toLocaleString("id-ID", {
          timeZone: "Asia/Jakarta",
        }),
      });

      setCart([]);
      setCustomerName("");
      setDiscount("0");
      setAmountReceived("");

      setSuccessMessage(
        "Transaksi berhasil disimpan."
      );

      await loadData();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memproses transaksi.";

      setErrorMessage(message);
    } finally {
      setProcessing(false);
    }
  };

  const clearCart = () => {
    setCart([]);
    setErrorMessage("");
    setSuccessMessage("");
  };

  return (
    <main className="space-y-6 pb-10">
      <style jsx global>{`
        /* Memastikan teks input selalu terlihat */
        main input,
        main select {
          background-color: #ffffff !important;
          color: #111827 !important;
          -webkit-text-fill-color: #111827 !important;
          caret-color: #111827 !important;
          opacity: 1 !important;
          color-scheme: light;
        }

        main input::placeholder {
          color: #9ca3af !important;
          -webkit-text-fill-color: #9ca3af !important;
          opacity: 1 !important;
        }

        main select option {
          background-color: #ffffff !important;
          color: #111827 !important;
        }

        main input:focus,
        main select:focus {
          border-color: #16a34a !important;
          outline: none !important;
          box-shadow: 0 0 0 2px rgb(22 163 74 / 12%);
        }

        @media print {
          body * {
            visibility: hidden !important;
          }

          #receipt-print,
          #receipt-print * {
            visibility: visible !important;
          }

          #receipt-print {
            display: block !important;
            position: absolute;
            left: 0;
            top: 0;
            width: 72mm;
            padding: 4mm;
            color: #000 !important;
            background: #fff !important;
            font-family: monospace;
            font-size: 11px;
          }

          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* HEADER */}
      <div className="no-print flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Kasir
          </h1>
          <p className="text-sm text-gray-500">
            Kelola pesanan dan transaksi Angkringan GOCING.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? "Memuat..." : "Muat ulang produk"}
        </button>
      </div>

      {/* ALERT */}
      {errorMessage && (
        <div className="no-print rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="no-print rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      {/* SUCCESS RECEIPT */}
      {receipt && (
        <section className="no-print rounded-xl border border-green-200 bg-green-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-green-800">
                Transaksi berhasil
              </h2>
              <p className="text-sm text-green-700">
                Invoice: {receipt.invoice_number}
              </p>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
            >
              Cetak struk
            </button>
          </div>
        </section>
      )}

      {/* MAIN CONTENT */}
      <div className="no-print grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">

        {/* PRODUCT AREA */}
        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Cari produk
            </label>

            <input
              type="text"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Cari nama produk atau SKU..."
              className={inputClass}
            />
          </div>

          {/* CATEGORIES */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${
                selectedCategory === "all"
                  ? "bg-green-700 text-white"
                  : "border border-gray-200 bg-white text-gray-600"
              }`}
            >
              Semua produk
            </button>

            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() =>
                  setSelectedCategory(category.id)
                }
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${
                  selectedCategory === category.id
                    ? "bg-green-700 text-white"
                    : "border border-gray-200 bg-white text-gray-600"
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>

          {/* PRODUCTS */}
          {loading ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
              Memuat produk...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
              Produk tidak ditemukan.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {filteredProducts.map((product) => {
                const unavailable =
                  product.track_stock &&
                  product.stock <= 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={unavailable}
                    onClick={() => addToCart(product)}
                    className="rounded-xl border border-gray-200 bg-white p-4 text-left transition hover:border-green-500 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="mb-3 flex h-20 items-center justify-center rounded-lg bg-green-50 text-3xl">
                      ☕
                    </div>

                    <p className="line-clamp-2 min-h-10 text-sm font-semibold text-gray-900">
                      {product.name}
                    </p>

                    <p className="mt-1 text-sm font-bold text-green-700">
                      {formatRupiah(Number(product.price))}
                    </p>

                    <p className="mt-2 text-xs text-gray-500">
                      {product.track_stock
                        ? unavailable
                          ? "Stok habis"
                          : `Stok: ${product.stock}`
                        : "Stok tidak dilacak"}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* CART AREA */}
        <aside className="h-fit space-y-4 rounded-xl border border-gray-200 bg-white p-4 xl:sticky xl:top-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">
              Keranjang
            </h2>

            <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
              {cart.reduce(
                (sum, item) => sum + item.quantity,
                0
              )}{" "}
              item
            </span>
          </div>

          {/* CART ITEMS */}
          {cart.length === 0 ? (
            <div className="rounded-lg bg-gray-50 p-6 text-center text-sm text-gray-500">
              Keranjang masih kosong. Pilih produk untuk memulai transaksi.
            </div>
          ) : (
            <div className="max-h-64 space-y-3 overflow-y-auto">
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  className="border-b border-gray-100 pb-3"
                >
                  <div className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {item.product.name}
                      </p>

                      <p className="text-xs text-gray-500">
                        {formatRupiah(
                          Number(item.product.price)
                        )}
                      </p>
                    </div>

                    <p className="shrink-0 text-sm font-semibold text-gray-900">
                      {formatRupiah(
                        Number(item.product.price) *
                          item.quantity
                      )}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(
                          item.product.id,
                          item.quantity - 1
                        )
                      }
                      className="h-8 w-8 rounded-md border border-gray-300 bg-white text-gray-800"
                    >
                      −
                    </button>

                    <span className="min-w-6 text-center text-sm font-semibold text-gray-900">
                      {item.quantity}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(
                          item.product.id,
                          item.quantity + 1
                        )
                      }
                      className="h-8 w-8 rounded-md border border-gray-300 bg-white text-gray-800"
                    >
                      +
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.product.id, 0)
                      }
                      className="ml-auto text-xs font-medium text-red-600"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* CUSTOMER */}
          <div className="space-y-3 border-t border-gray-200 pt-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Nama pelanggan (opsional)
              </label>

              <input
                type="text"
                value={customerName}
                onChange={(event) =>
                  setCustomerName(event.target.value)
                }
                placeholder="Nama pelanggan"
                className={inputClass}
              />
            </div>

            {/* ORDER TYPE */}
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Jenis pesanan
              </label>

              <select
                value={orderType}
                onChange={(event) =>
                  setOrderType(
                    event.target.value as OrderType
                  )
                }
                className={selectClass}
              >
                <option value="takeaway">Takeaway</option>
                <option value="dine_in">Dine In</option>
              </select>
            </div>

            {/* DISCOUNT */}
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Diskon (Rp)
              </label>

              <input
                type="number"
                min="0"
                step="1"
                value={discount}
                onChange={(event) =>
                  setDiscount(event.target.value)
                }
                placeholder="Masukkan diskon"
                className={inputClass}
              />
            </div>

            {/* PAYMENT METHOD */}
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Metode pembayaran
              </label>

              <select
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(
                    event.target.value as PaymentMethod
                  )
                }
                className={selectClass}
              >
                <option value="cash">Tunai</option>
                <option value="qris">QRIS</option>
                <option value="transfer">Transfer</option>
              </select>
            </div>

            {/* AMOUNT RECEIVED */}
            {paymentMethod === "cash" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">
                  Uang diterima (Rp)
                </label>

                <input
                  type="number"
                  min="0"
                  step="1"
                  value={amountReceived}
                  onChange={(event) =>
                    setAmountReceived(event.target.value)
                  }
                  placeholder="Masukkan jumlah uang"
                  className={inputClass}
                />
              </div>
            )}

            {/* TOTAL */}
            <div className="space-y-2 border-t border-dashed border-gray-300 pt-3 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>{formatRupiah(subtotal)}</span>
              </div>

              <div className="flex justify-between text-gray-600">
                <span>Diskon</span>
                <span>{formatRupiah(discountValue)}</span>
              </div>

              <div className="flex justify-between text-lg font-bold text-gray-900">
                <span>Total</span>
                <span className="text-green-700">
                  {formatRupiah(total)}
                </span>
              </div>

              {paymentMethod === "cash" && (
                <div className="flex justify-between text-gray-600">
                  <span>Kembalian</span>
                  <span className="font-semibold text-gray-900">
                    {formatRupiah(Math.max(0, change))}
                  </span>
                </div>
              )}
            </div>

            {/* CHECKOUT */}
            <button
              type="button"
              onClick={() => void handleCheckout()}
              disabled={
                processing ||
                cart.length === 0 ||
                (paymentMethod === "cash" &&
                  received < total) ||
                discountValue > subtotal
              }
              className="w-full rounded-lg bg-green-700 px-4 py-3 text-sm font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processing
                ? "Memproses transaksi..."
                : "Proses Pembayaran"}
            </button>

            <button
              type="button"
              onClick={clearCart}
              disabled={
                processing || cart.length === 0
              }
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Kosongkan keranjang
            </button>
          </div>
        </aside>
      </div>

      {/* PRINT RECEIPT */}
      {receipt && (
        <section id="receipt-print" className="hidden">
          <div className="text-center">
            <h2 className="text-base font-bold">
              ANGKRINGAN GOCING
            </h2>
            <p>GOCING POS</p>
            <p>{receipt.created_at}</p>
          </div>

          <hr className="my-2 border-dashed border-black" />

          <p>Invoice: {receipt.invoice_number}</p>

          <p>
            Pesanan:{" "}
            {receipt.order_type === "dine_in"
              ? "Dine In"
              : "Takeaway"}
          </p>

          {receipt.customer_name && (
            <p>Pelanggan: {receipt.customer_name}</p>
          )}

          <hr className="my-2 border-dashed border-black" />

          {receipt.items.map((item) => (
            <div
              key={item.product.id}
              className="mb-2"
            >
              <p>{item.product.name}</p>

              <div className="flex justify-between">
                <span>
                  {item.quantity} x{" "}
                  {formatRupiah(
                    Number(item.product.price)
                  )}
                </span>

                <span>
                  {formatRupiah(
                    item.quantity *
                      Number(item.product.price)
                  )}
                </span>
              </div>
            </div>
          ))}

          <hr className="my-2 border-dashed border-black" />

          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>
              {formatRupiah(receipt.subtotal)}
            </span>
          </div>

          <div className="flex justify-between">
            <span>Diskon</span>
            <span>
              {formatRupiah(receipt.discount)}
            </span>
          </div>

          <div className="flex justify-between font-bold">
            <span>Total</span>
            <span>
              {formatRupiah(receipt.total)}
            </span>
          </div>

          <div className="flex justify-between">
            <span>Metode</span>
            <span>
              {receipt.payment_method.toUpperCase()}
            </span>
          </div>

          {receipt.payment_method === "cash" && (
            <>
              <div className="flex justify-between">
                <span>Diterima</span>
                <span>
                  {formatRupiah(
                    receipt.amount_received
                  )}
                </span>
              </div>

              <div className="flex justify-between">
                <span>Kembalian</span>
                <span>
                  {formatRupiah(receipt.change)}
                </span>
              </div>
            </>
          )}

          <hr className="my-2 border-dashed border-black" />

          <p className="text-center">
            Terima kasih telah berkunjung!
          </p>
        </section>
      )}
    </main>
  );
}
