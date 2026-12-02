"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Trash2,
  Plus,
  Minus,
  Utensils,
  ShoppingBag,
  FileText,
  AlertCircle,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/format";

export default function CartPage() {
  const router = useRouter();
  const {
    items,
    updateQty,
    removeItem,
    updateNote,
    clearCart,
    totalItems,
    subtotal,
    isLoaded,
  } = useCart();

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500 font-medium">Memuat keranjang...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-32">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-slate-600 hover:text-orange-600 font-medium text-sm transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Menu</span>
          </Link>
          <h1 className="text-base font-bold text-slate-900">Keranjang Belanja</h1>
          {items.length > 0 && (
            <button
              onClick={clearCart}
              className="text-xs text-rose-600 hover:text-rose-700 font-medium"
            >
              Kosongkan
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {items.length === 0 ? (
          <div className="py-20 text-center bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="w-16 h-16 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-slate-800">Keranjang Masih Kosong</h2>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Yuk pilih aneka menu bebek dan ayam Cak Dul yang lezat sekarang!
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold rounded-xl shadow-sm transition"
            >
              <Utensils className="w-4 h-4" />
              <span>Pilih Menu Sekarang</span>
            </Link>
          </div>
        ) : (
          <>
            {/* List of Ordered Items */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
              <div className="p-3.5 bg-slate-50/70 text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center justify-between">
                <span>Daftar Pesanan ({totalItems} item)</span>
                <span className="text-slate-400 font-normal">Harga Satuan</span>
              </div>

              {items.map((item) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 leading-snug">
                        {item.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 font-medium">
                        {formatRupiah(item.price)}
                      </p>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span className="font-bold text-sm text-slate-900 block">
                        {formatRupiah(item.price * item.qty)}
                      </span>
                    </div>
                  </div>

                  {/* Quantity & Delete Controls */}
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                      <button
                        onClick={() => updateQty(item.id, item.qty - 1)}
                        className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-sm flex items-center justify-center hover:bg-slate-100 active:scale-95 transition"
                        aria-label="Kurang"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-bold text-xs text-slate-900 w-6 text-center">
                        {item.qty}
                      </span>
                      <button
                        onClick={() => updateQty(item.id, item.qty + 1)}
                        className="w-7 h-7 rounded-lg bg-orange-600 text-white shadow-sm flex items-center justify-center hover:bg-orange-700 active:scale-95 transition"
                        aria-label="Tambah"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      onClick={() => removeItem(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 transition"
                      aria-label="Hapus item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Note input for this item */}
                  <div className="pt-1">
                    <div className="relative">
                      <input
                        type="text"
                        value={item.note || ""}
                        onChange={(e) => updateNote(item.id, e.target.value)}
                        placeholder="Catatan porsi ini (contoh: sambal pisah, paha)..."
                        className="w-full text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-1 focus:ring-orange-500 focus:border-orange-500 text-slate-700 placeholder:text-slate-400"
                        maxLength={150}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Price Breakdown Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
              <h3 className="font-bold text-sm text-slate-900">Ringkasan Pembayaran</h3>

              <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                <span>Subtotal Menu ({totalItems} item)</span>
                <span className="font-medium text-slate-800">{formatRupiah(subtotal)}</span>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Biaya Layanan & Pengemasan</span>
                <span className="font-medium text-emerald-600">Gratis</span>
              </div>

              <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900">Total Sementara</span>
                <span className="font-extrabold text-base text-orange-600">
                  {formatRupiah(subtotal)}
                </span>
              </div>

              <p className="text-[11px] text-slate-400 leading-normal">
                *Khusus pembayaran QRIS nanti akan ditambahkan kode unik acak 1-99 untuk verifikasi otomatis rekening.
              </p>
            </div>
          </>
        )}
      </main>

      {/* Bottom Sticky Action Bar */}
      {items.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-3 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] text-slate-500 font-medium block">
                Total Pembayaran
              </span>
              <span className="text-base font-extrabold text-orange-600 leading-tight">
                {formatRupiah(subtotal)}
              </span>
            </div>

            <button
              onClick={() => router.push("/checkout")}
              className="py-3 px-6 bg-orange-600 hover:bg-orange-700 active:bg-orange-800 text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center gap-2"
            >
              <span>Lanjut ke Checkout</span>
              <span>→</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
