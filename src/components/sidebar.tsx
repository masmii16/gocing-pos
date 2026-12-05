
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/logout-button";

const menus = [
  { name: "Dashboard", href: "/dashboard", icon: "▦" },
  { name: "Kasir", href: "/cashier", icon: "▣" },
  { name: "Produk", href: "/products", icon: "▤" },
  { name: "Kategori", href: "/categories", icon: "▧" },
  { name: "Persediaan", href: "/inventory", icon: "⇄" },
    { name: "Manajemen Kas", href: "/cash", icon: "💰" },
  { name: "Transaksi", href: "/transactions", icon: "▥" },
  { name: "Laporan", href: "/reports", icon: "▨" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex min-h-screen w-64 shrink-0 flex-col bg-[#123D2B] text-white">
      <div className="border-b border-white/10 px-6 py-7">
        <h1 className="text-2xl font-bold tracking-wide">
          GOCING
        </h1>
        <p className="mt-1 text-xs tracking-[0.2em] text-green-200">
          POINT OF SALE
        </p>
      </div>

      <nav className="flex-1 space-y-2 px-4 py-6">
        <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-green-300">
          Menu Utama
        </p>

        {menus.map((menu) => {
          const active = pathname === menu.href;

          return (
            <Link
              key={menu.href}
              href={menu.href}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm transition ${
                active
                  ? "bg-green-600 font-semibold text-white"
                  : "text-green-100 hover:bg-white/10"
              }`}
            >
              <span className="text-lg">{menu.icon}</span>
              {menu.name}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <p className="mb-3 px-3 text-xs text-green-200">
          Owner Account
        </p>
        <LogoutButton />
      </div>
    </aside>
  );
}
