"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Clock,
  CheckCircle,
  MapPin,
  ExternalLink,
  MessageCircle,
  Navigation,
  Loader2,
  AlertCircle,
  XCircle,
  Flame,
  ChefHat,
  ShoppingBag,
  Info,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { formatWibDateTime, formatWibTime } from "@/lib/time";

interface OrderItem {
  id: string;
  nameSnap: string;
  priceSnap: number;
  qty: number;
  note: string | null;
}

interface OrderData {
  id: string;
  code: string;
  token: string;
  customerName: string;
  customerPhone: string;
  note: string | null;
  paymentMethod: "QRIS" | "CASH";
  status: string;
  subtotal: number;
  uniqueCode: number;
  totalAmount: number;
  pickupSlot: string;
  expiresAt: string | null;
  readyAt: string | null;
  onTheWayAt: string | null;
  completedAt: string | null;
  createdAt: string;
  items: OrderItem[];
}

interface StoreData {
  storeName: string;
  address: string | null;
  mapsUrl: string | null;
  contactWhatsapp: string | null;
  pickupToleranceMinutes: number;
}

const STATUS_STEPS = [
  { key: "ORDERED", label: "Pesanan Diterima", icon: ShoppingBag },
  { key: "PAID", label: "Tervalidasi", icon: CheckCircle },
  { key: "PREPARING", label: "Sedang Dimasak", icon: ChefHat },
  { key: "READY", label: "Siap Diambil", icon: Flame },
  { key: "COMPLETED", label: "Selesai", icon: CheckCircle },
];

export default function OrderTrackingPage() {
  const params = useParams();
  const token = params.token as string;

  const [order, setOrder] = useState<OrderData | null>(null);
  const [store, setStore] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingOnTheWay, setSendingOnTheWay] = useState(false);
  const [onTheWaySuccess, setOnTheWaySuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Poll order every 5 seconds
  const fetchOrder = async () => {
    try {
      const res = await fetch(`/api/orders/${token}`);
      const data = await res.json();

      if (!res.ok) {
        setError(data.error?.message || "Pesanan tidak ditemukan");
        setLoading(false);
        return;
      }

      setOrder(data.order);
      setStore(data.store);
      setError(null);
    } catch {
      // Keep existing data on transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();
    const interval = setInterval(fetchOrder, 5000);
    return () => clearInterval(interval);
  }, [token]);

  const handleOnTheWay = async () => {
    setSendingOnTheWay(true);
    try {
      const res = await fetch(`/api/orders/${token}/on-the-way`, {
        method: "POST",
      });
      if (res.ok) {
        setOnTheWaySuccess(true);
        fetchOrder();
      } else {
        const err = await res.json();
        alert(err.error?.message || "Gagal mengirim sinyal");
      }
    } catch {
      alert("Terjadi kesalahan jaringan.");
    } finally {
      setSendingOnTheWay(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-600 mb-2" />
          <p className="text-sm text-slate-600 font-medium">Memuat status pesanan...</p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-6 max-w-sm w-full text-center border border-slate-200 shadow-sm space-y-3">
          <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-800">Pesanan Tidak Ditemukan</h1>
          <p className="text-xs text-slate-500">
            Tautan pesanan mungkin tidak valid atau sudah kedaluwarsa.
          </p>
          <Link
            href="/"
            className="inline-block mt-2 px-5 py-2.5 bg-orange-600 text-white font-bold text-xs rounded-xl shadow-sm"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  // Get active step index for progress bar
  const getStepProgress = (status: string, method: string) => {
    if (status === "EXPIRED" || status === "NO_SHOW") return -1;
    if (status === "COMPLETED") return 4;
    if (status === "READY") return 3;
    if (status === "PREPARING") return 2;
    if (status === "PAID" || (method === "CASH" && status === "ORDERED")) return 1;
    return 0;
  };

  const currentStepIndex = getStepProgress(order.status, order.paymentMethod);

  // Status Badge Info
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "PENDING_PAYMENT":
        return { label: "Menunggu Pembayaran QRIS", color: "bg-blue-100 text-blue-800" };
      case "PENDING_VALIDATION":
        return { label: "Menunggu Validasi Kasir", color: "bg-amber-100 text-amber-800" };
      case "PAYMENT_NOT_RECEIVED":
        return { label: "Uang Belum Masuk Rekening", color: "bg-rose-100 text-rose-800" };
      case "PAID":
        return { label: "Pembayaran Tervalidasi", color: "bg-emerald-100 text-emerald-800" };
      case "ORDERED":
        return { label: "Pesanan Masuk (Tunai)", color: "bg-amber-100 text-amber-800" };
      case "PREPARING":
        return { label: "Sedang Dimasak di Dapur", color: "bg-orange-100 text-orange-800" };
      case "READY":
        return { label: "Siap Diambil di Outlet!", color: "bg-emerald-600 text-white animate-pulse" };
      case "COMPLETED":
        return { label: "Pesanan Selesai Diserahkan", color: "bg-slate-100 text-slate-800" };
      case "EXPIRED":
        return { label: "Pesanan Kedaluwarsa", color: "bg-rose-100 text-rose-800" };
      case "NO_SHOW":
        return { label: "Tidak Diambil (No Show)", color: "bg-rose-100 text-rose-800" };
      default:
        return { label: status, color: "bg-slate-100 text-slate-800" };
    }
  };

  const statusBadge = getStatusBadge(order.status);
  const waContactUrl = store?.contactWhatsapp
    ? `https://wa.me/${store.contactWhatsapp}?text=Halo%20Cak%20Dul,%20saya%20ingin%20menanyakan%20pesanan%20dengan%20kode%20${order.code}`
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <Link
            href="/"
            className="text-xs font-bold text-orange-600 hover:underline"
          >
            ← Menu Utama
          </Link>
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Pelacakan Pesanan
          </span>
          <div className="w-12 text-right">
            <span className="text-[10px] text-slate-400">Live 5s</span>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {/* Main Hero Card: Kode Pesanan & Status */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm text-center space-y-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
              Kode Pesanan Ambil
            </span>
            <div className="text-4xl sm:text-5xl font-black text-orange-600 tracking-tight mt-1 font-mono">
              {order.code}
            </div>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              Sebutkan kode ini ke kasir saat mengambil pesanan
            </p>
          </div>

          <div className="inline-block">
            <span
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold ${statusBadge.color}`}
            >
              {statusBadge.label}
            </span>
          </div>

          {/* Alert if EXPIRED */}
          {order.status === "EXPIRED" && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 text-left space-y-1">
              <p className="font-bold">Pesanan ini telah kedaluwarsa.</p>
              <p>
                Batas waktu pembayaran QRIS terlampaui. Kuota slot dan stok telah dikembalikan ke sistem. Silakan buat pesanan baru jika ingin memesan kembali.
              </p>
            </div>
          )}

          {/* Alert if NO_SHOW */}
          {order.status === "NO_SHOW" && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 text-left space-y-1">
              <p className="font-bold">Pesanan ditandai Tidak Diambil.</p>
              <p>
                Batas toleransi pengambilan telah lewat. Pesanan tunai yang tidak diambil dapat membatasi pemesanan tunai berikutnya.
              </p>
            </div>
          )}

          {/* Progress Timeline Bar */}
          {currentStepIndex >= 0 && (
            <div className="pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between relative">
                {/* Horizontal line background */}
                <div className="absolute top-4 left-6 right-6 h-0.5 bg-slate-200 -z-0" />
                <div
                  className="absolute top-4 left-6 h-0.5 bg-orange-600 transition-all duration-500 -z-0"
                  style={{
                    width: `${Math.min(100, (currentStepIndex / 3) * 100)}%`,
                  }}
                />

                {/* Steps */}
                {[
                  { label: "Dipesan", icon: ShoppingBag, idx: 0 },
                  { label: "Dimasak", icon: ChefHat, idx: 2 },
                  { label: "Siap Ambil", icon: Flame, idx: 3 },
                  { label: "Selesai", icon: CheckCircle, idx: 4 },
                ].map((step) => {
                  const Icon = step.icon;
                  const isDone = currentStepIndex >= step.idx;
                  const isCurrent =
                    (step.idx === 0 && currentStepIndex <= 1) ||
                    (step.idx === 2 && currentStepIndex === 2) ||
                    (step.idx === 3 && currentStepIndex === 3) ||
                    (step.idx === 4 && currentStepIndex === 4);

                  return (
                    <div
                      key={step.label}
                      className="flex flex-col items-center relative z-10"
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
                          isDone
                            ? "bg-orange-600 text-white shadow-sm"
                            : "bg-white border-2 border-slate-300 text-slate-400"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span
                        className={`text-[10px] font-bold mt-1.5 ${
                          isCurrent ? "text-orange-600" : "text-slate-400"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Button: "Saya sedang dalam perjalanan" (available when READY) */}
          {order.status === "READY" && (
            <div className="pt-2">
              {order.onTheWayAt || onTheWaySuccess ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 font-bold flex items-center justify-center gap-2">
                  <Navigation className="w-4 h-4 text-emerald-600" />
                  <span>Penjual sudah mengetahui Anda dalam perjalanan!</span>
                </div>
              ) : (
                <button
                  onClick={handleOnTheWay}
                  disabled={sendingOnTheWay}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs rounded-2xl shadow-md transition flex items-center justify-center gap-2"
                >
                  {sendingOnTheWay ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Navigation className="w-4 h-4" />
                  )}
                  <span>Saya Sedang Dalam Perjalanan ke Outlet</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Info Pengambilan & Slot Waktu */}
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
            <Clock className="w-4 h-4 text-orange-600" />
            <span>Waktu & Lokasi Pengambilan</span>
          </h2>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 font-medium block">Waktu Ambil (Slot)</span>
              <span className="font-extrabold text-slate-900 text-sm mt-0.5 block">
                {formatWibTime(order.pickupSlot)}
              </span>
              <span className="text-[10px] text-slate-500">
                Toleransi: {store?.pickupToleranceMinutes || 30} menit
              </span>
            </div>

            <div>
              <span className="text-slate-400 font-medium block">Metode Pembayaran</span>
              <span className="font-bold text-slate-900 text-xs mt-0.5 block">
                {order.paymentMethod === "QRIS" ? "QRIS Statis Toko" : "Tunai Saat Ambil"}
              </span>
              <span className="text-[10px] text-slate-500">
                {order.paymentMethod === "QRIS" ? "Non-refundable" : "Wajib bayar di kasir"}
              </span>
            </div>
          </div>

          {/* Store Address & Google Maps */}
          {store?.address && (
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 text-xs text-slate-600">
                  <MapPin className="w-4 h-4 text-orange-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800 block">{store.storeName}</span>
                    <span className="text-slate-500 text-[11px] leading-relaxed block">
                      {store.address}
                    </span>
                  </div>
                </div>

                {store.mapsUrl && (
                  <a
                    href={store.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-shrink-0 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1 transition"
                  >
                    <span>Buka Peta</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Rincian Menu Pesanan */}
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
            <ShoppingBag className="w-4 h-4 text-orange-600" />
            <span>Rincian Menu ({order.items.reduce((s, i) => s + i.qty, 0)} item)</span>
          </h2>

          <div className="divide-y divide-slate-100">
            {order.items.map((item) => (
              <div key={item.id} className="py-2.5 flex justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-slate-900">
                    {item.qty}x {item.nameSnap}
                  </span>
                  {item.note && (
                    <span className="text-[10px] text-slate-400 block italic">
                      Catatan: "{item.note}"
                    </span>
                  )}
                </div>
                <span className="font-semibold text-slate-800 flex-shrink-0">
                  {formatRupiah(item.priceSnap * item.qty)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal Menu</span>
              <span>{formatRupiah(order.subtotal)}</span>
            </div>

            {order.uniqueCode > 0 && (
              <div className="flex justify-between text-blue-600 font-medium">
                <span>Kode Unik QRIS</span>
                <span>+{formatRupiah(order.uniqueCode)}</span>
              </div>
            )}

            <div className="flex justify-between font-extrabold text-sm text-slate-900 pt-1 border-t border-slate-100">
              <span>Total Pembayaran</span>
              <span className="text-orange-600">{formatRupiah(order.totalAmount)}</span>
            </div>
          </div>
        </div>

        {/* WhatsApp Contact Seller Button */}
        {waContactUrl && (
          <div className="text-center pt-2">
            <a
              href={waContactUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-2xl shadow-sm transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Hubungi Cak Dul via WhatsApp</span>
            </a>
          </div>
        )}
      </main>
    </div>
  );
}
