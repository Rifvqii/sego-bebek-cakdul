"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardList,
  UtensilsCrossed,
  Settings,
  BarChart3,
  LogOut,
  Flame,
} from "lucide-react";

export default function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    if (confirm("Apakah Anda yakin ingin keluar dari akun admin?")) {
      await fetch("/api/admin/auth/logout", { method: "POST" });
      router.push("/admin/login");
    }
  };

  const navLinks = [
    { href: "/admin", label: "Pesanan", icon: ClipboardList },
    { href: "/admin/menu", label: "Menu & Stok", icon: UtensilsCrossed },
    { href: "/admin/pengaturan", label: "Pengaturan", icon: Settings },
    { href: "/admin/rekap", label: "Rekap", icon: BarChart3 },
  ];

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
      <div className="max-w-4xl mx-auto px-4">
        {/* Top brand & logout */}
        <div className="flex items-center justify-between py-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="p-1 bg-orange-600 text-white rounded-lg inline-flex">
              <Flame className="w-4 h-4" />
            </span>
            <span className="font-extrabold text-sm text-slate-900 tracking-tight">
              Cak Dul Admin
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              target="_blank"
              className="text-xs text-orange-600 hover:underline font-semibold"
            >
              Lihat Web Pembeli ↗
            </Link>
            <button
              onClick={handleLogout}
              className="p-1.5 text-slate-500 hover:text-rose-600 transition"
              title="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Links - Horizontal Scrollable for mobile */}
        <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar py-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href;

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                  isActive
                    ? "bg-orange-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
