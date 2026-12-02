"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";
import { formatRupiah } from "@/lib/format";
import { formatWibTime, formatWibDateFull } from "@/lib/time";
import { playOrderAlertSound } from "@/lib/audio";
import {
  Clock,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  QrCode,
  Banknote,
  ChefHat,
  Flame,
  Volume2,
  VolumeX,
  MessageCircle,
  Navigation,
  Loader2,
  Eye,
  X,
  Check,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";

interface OrderItem {
  id: string;
  nameSnap: string;
  priceSnap: number;
  qty: number;
  note: string | null;
}

interface OrderEvent {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  actor: string;
  note: string | null;
  createdAt: string;
}

interface AdminOrder {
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
  paymentProofUrl: string | null;
  paidClaimedAt: string | null;
  readyAt: string | null;
  onTheWayAt: string | null;
  completedAt: string | null;
  createdAt: string;
  items: OrderItem[];
  events: OrderEvent[];
}

type TabKey = "validation" | "queued" | "preparing" | "ready" | "completed";

export default function AdminDashboardPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("validation");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [tabCounts, setTabCounts] = useState({
    validation: 0,
    queued: 0,
    preparing: 0,
    ready: 0,
    completed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [pickupToleranceMinutes, setPickupToleranceMinutes] = useState(30);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  const prevCountsRef = useRef(tabCounts);

  // Fetch orders and counts
  const fetchOrders = async (isInitial = false) => {
    try {
      const [authRes, ordRes] = await Promise.all([
        fetch("/api/admin/auth/me"),
        fetch("/api/admin/orders"),
      ]);

      const authData = await authRes.json();
      if (!authData.isLoggedIn) {
        router.push("/admin/login");
        return;
      }

      if (ordRes.ok) {
        const data = await ordRes.json();
        setOrders(data.orders || []);
        if (typeof data.pickupToleranceMinutes === "number") {
          setPickupToleranceMinutes(data.pickupToleranceMinutes);
        }
        const newCounts = data.tabCounts || tabCounts;

        // Play chime sound if new orders need validation or are in queue
        if (soundEnabled && !isInitial) {
          if (
            newCounts.validation > prevCountsRef.current.validation ||
            newCounts.queued > prevCountsRef.current.queued
          ) {
            playOrderAlertSound();
          }
        }

        prevCountsRef.current = newCounts;
        setTabCounts(newCounts);
      }
    } catch (e) {
      console.error("Failed to load admin orders:", e);
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders(true);
    const interval = setInterval(() => fetchOrders(false), 5000);
    return () => clearInterval(interval);
  }, [soundEnabled]);

  // Status Action Handlers
  const handleValidatePayment = async (orderId: string) => {
    if (!confirm("Konfirmasi bahwa uang transfer QRIS sudah masuk ke mutasi rekening toko?")) return;
    setActionLoadingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/validate-payment`, {
        method: "POST",
      });
      if (res.ok) {
        fetchOrders();
      } else {
        const err = await res.json();
        alert(err.error?.message || "Gagal memvalidasi");
      }
    } catch {
      alert("Terjadi gangguan koneksi.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePaymentNotReceived = async (orderId: string) => {
    if (!confirm("Tandai bahwa uang transfer QRIS BELUM masuk ke rekening? Pembeli akan diberi notifikasi.")) return;
    setActionLoadingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/payment-not-received`, {
        method: "POST",
      });
      if (res.ok) {
        fetchOrders();
      } else {
        const err = await res.json();
        alert(err.error?.message || "Gagal memperbarui");
      }
    } catch {
      alert("Terjadi gangguan koneksi.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleStartPrep = async (orderId: string) => {
    setActionLoadingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/start`, { method: "POST" });
      if (res.ok) {
        fetchOrders();
      } else {
        const err = await res.json();
        alert(err.error?.message || "Gagal memulai");
      }
    } catch {
      alert("Terjadi gangguan koneksi.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReady = async (orderId: string) => {
    setActionLoadingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/ready`, { method: "POST" });
      if (res.ok) {
        fetchOrders();
      } else {
        const err = await res.json();
        alert(err.error?.message || "Gagal menandai siap");
      }
    } catch {
      alert("Terjadi gangguan koneksi.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleComplete = async (orderId: string, isCash: boolean, amount: number) => {
    const confirmMsg = isCash
      ? `Terima uang tunai ${formatRupiah(amount)} dari pembeli dan serahkan pesanan?`
      : "Serahkan pesanan kepada pembeli?";
    if (!confirm(confirmMsg)) return;

    setActionLoadingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/complete`, { method: "POST" });
      if (res.ok) {
        fetchOrders();
      } else {
        const err = await res.json();
        alert(err.error?.message || "Gagal menyelesaikan");
      }
    } catch {
      alert("Terjadi gangguan koneksi.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleNoShow = async (orderId: string, isLate: boolean) => {
    const confirmMsg = isLate
      ? "Tandai pesanan ini Tidak Diambil (No-Show)? Slot akan dilepas dan pelanggan tunai akan dicatat."
      : `Peringatan: Pesanan belum melewati batas toleransi pengambilan (${pickupToleranceMinutes} menit). Tetap tandai Tidak Diambil sekarang?`;
    if (!confirm(confirmMsg)) return;

    setActionLoadingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/no-show${!isLate ? "?force=true" : ""}`, {
        method: "POST",
      });
      if (res.ok) {
        fetchOrders();
      } else {
        const err = await res.json();
        alert(err.error?.message || "Gagal menandai");
      }
    } catch {
      alert("Terjadi gangguan koneksi.");
    } finally {
      setActionLoadingId(null);
    }
  };

  // Filter orders by active tab
  const filteredOrders = orders.filter((o) => {
    switch (activeTab) {
      case "validation":
        return (
          o.status === "PENDING_VALIDATION" ||
          o.status === "PENDING_PAYMENT" ||
          o.status === "PAYMENT_NOT_RECEIVED"
        );
      case "queued":
        return o.status === "PAID" || o.status === "ORDERED";
      case "preparing":
        return o.status === "PREPARING";
      case "ready":
        return o.status === "READY";
      case "completed":
        return o.status === "COMPLETED" || o.status === "NO_SHOW" || o.status === "EXPIRED";
      default:
        return true;
    }
  });

  const now = new Date();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <AdminNav />

      <main className="max-w-4xl mx-auto px-4 py-4 space-y-4">
        {/* Top Control Bar: Date & Audio Toggle */}
        <div className="flex items-center justify-between gap-2 bg-white rounded-2xl p-3 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700">Pesanan Hari Ini</span>
            <span className="text-[11px] text-slate-400 font-medium">
              ({formatWibDateFull(new Date())})
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Audio Toggle */}
            <button
              onClick={() => {
                if (!soundEnabled) {
                  playOrderAlertSound(); // test chime and grant audio permission
                  setSoundEnabled(true);
                } else {
                  setSoundEnabled(false);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                soundEnabled
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Suara Bel: Nyala</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Suara Bel: Bisu</span>
                </>
              )}
            </button>

            <button
              onClick={() => fetchOrders(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 transition"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Status Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { key: "validation" as TabKey, label: "Perlu Divalidasi", count: tabCounts.validation, badgeColor: "bg-rose-600 text-white" },
            { key: "queued" as TabKey, label: "Antre / Baru", count: tabCounts.queued, badgeColor: "bg-orange-600 text-white" },
            { key: "preparing" as TabKey, label: "Diproses", count: tabCounts.preparing, badgeColor: "bg-amber-600 text-white" },
            { key: "ready" as TabKey, label: "Siap Diambil", count: tabCounts.ready, badgeColor: "bg-emerald-600 text-white" },
            { key: "completed" as TabKey, label: "Selesai", count: tabCounts.completed, badgeColor: "bg-slate-500 text-white" },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold transition whitespace-nowrap border ${
                  isActive
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${tab.badgeColor}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Orders List */}
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-600 mb-2" />
            <p className="text-xs">Memuat daftar pesanan...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400 space-y-2">
            <ShoppingBag className="w-10 h-10 mx-auto text-slate-300" />
            <p className="text-sm font-semibold text-slate-600">Tidak ada pesanan pada tab ini</p>
            <p className="text-xs text-slate-400">Pesanan baru akan muncul secara otomatis</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((ord) => {
              const isQris = ord.paymentMethod === "QRIS";
              const isActionLoading = actionLoadingId === ord.id;

              // Check if late (more than pickupToleranceMinutes after max(readyAt, pickupSlot))
              const readyMs = ord.readyAt ? new Date(ord.readyAt).getTime() : 0;
              const slotMs = new Date(ord.pickupSlot).getTime();
              const baseTime = Math.max(readyMs, slotMs);
              const lateToleranceTime = new Date(baseTime + pickupToleranceMinutes * 60 * 1000);
              const isLatePickup = ord.status === "READY" && now.getTime() > lateToleranceTime.getTime();

              // Check wait duration for validation tab
              let waitMinutes = 0;
              if (ord.paidClaimedAt) {
                waitMinutes = Math.floor((now.getTime() - new Date(ord.paidClaimedAt).getTime()) / 60000);
              }

              const waUrl = `https://wa.me/${ord.customerPhone}?text=Halo%20${encodeURIComponent(
                ord.customerName
              )},%20kami%20dari%20Sego%20Bebek%20Cak%20Dul%20mengenai%20pesanan%20${ord.code}:`;

              const waReadyUrl = `https://wa.me/${ord.customerPhone}?text=Halo%20${encodeURIComponent(
                ord.customerName
              )},%20pesanan%20Anda%20*${ord.code}*%20di%20*Sego%20Bebek%20Cak%20Dul*%20sudah%20*SIAP%20DIAMBIL*!%20Silakan%20menuju%20outlet.%20Terima%20kasih!`;

              return (
                <div
                  key={ord.id}
                  className={`bg-white rounded-3xl p-4 border transition shadow-sm space-y-3 ${
                    isLatePickup
                      ? "border-rose-400 bg-rose-50/20"
                      : ord.onTheWayAt && ord.status === "READY"
                      ? "border-emerald-400 bg-emerald-50/20"
                      : "border-slate-200"
                  }`}
                >
                  {/* Card Header: Code, Badges, Time */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xl font-black text-slate-900 font-mono tracking-tight">
                          {ord.code}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            isQris ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isQris ? "QRIS" : "TUNAI"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-600 mt-1">
                        <span className="font-bold text-slate-900">{ord.customerName}</span>
                        <span className="text-slate-400">•</span>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 font-semibold hover:underline flex items-center gap-0.5"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>{ord.customerPhone}</span>
                        </a>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-extrabold text-orange-600 block">
                        Slot: {formatWibTime(ord.pickupSlot)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Total: {formatRupiah(ord.totalAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Highlights & Alerts */}
                  {ord.onTheWayAt && ord.status === "READY" && (
                    <div className="p-2.5 bg-emerald-100 border border-emerald-300 rounded-2xl flex items-center gap-2 text-xs text-emerald-900 font-bold animate-pulse">
                      <Navigation className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                      <span>Pelanggan memberi sinyal sedang dalam perjalanan ke outlet!</span>
                    </div>
                  )}

                  {isLatePickup && (
                    <div className="p-2.5 bg-rose-100 border border-rose-300 rounded-2xl flex items-center gap-2 text-xs text-rose-900 font-bold">
                      <AlertTriangle className="w-4 h-4 text-rose-700 flex-shrink-0" />
                      <span>Lewat Batas Ambil (&gt; {pickupToleranceMinutes} menit). Kasir dapat menandai Tidak Diambil jika perlu.</span>
                    </div>
                  )}

                  {activeTab === "validation" && (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[11px] text-blue-700 font-medium block">
                          Nominal Wajib Cocok di Mutasi:
                        </span>
                        <span className="text-base font-black text-blue-950 font-mono">
                          {formatRupiah(ord.totalAmount)}
                        </span>
                        {ord.uniqueCode > 0 && (
                          <span className="text-[10px] text-blue-600 block">
                            (Termasuk kode unik: Rp {ord.uniqueCode})
                          </span>
                        )}
                      </div>

                      <div className="text-right">
                        {ord.paidClaimedAt && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-lg block ${
                              waitMinutes >= 5 ? "bg-rose-100 text-rose-800 font-black animate-pulse" : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            Menunggu: {waitMinutes} menit
                          </span>
                        )}
                        {ord.paymentProofUrl && (
                          <button
                            onClick={() => setPreviewProofUrl(ord.paymentProofUrl)}
                            className="mt-1 text-[11px] text-blue-700 hover:underline font-bold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Lihat Bukti Struk</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Order Items List */}
                  <div className="bg-slate-50/70 rounded-2xl p-3 border border-slate-100 space-y-1.5 text-xs">
                    {ord.items.map((i) => (
                      <div key={i.id} className="flex justify-between items-start">
                        <div>
                          <span className="font-extrabold text-slate-900">
                            {i.qty}x {i.nameSnap}
                          </span>
                          {i.note && (
                            <span className="text-[11px] text-orange-700 block italic font-medium">
                              "{i.note}"
                            </span>
                          )}
                        </div>
                        <span className="text-slate-600 font-medium">
                          {formatRupiah(i.priceSnap * i.qty)}
                        </span>
                      </div>
                    ))}
                    {ord.note && (
                      <div className="pt-1.5 border-t border-slate-200/60 text-[11px] text-slate-600">
                        <span className="font-bold text-slate-700">Catatan Umum: </span>
                        <span>{ord.note}</span>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons Per Tab */}
                  <div className="pt-1 flex items-center justify-end gap-2">
                    {/* Tab 1: Perlu Divalidasi */}
                    {activeTab === "validation" && (
                      <>
                        <button
                          onClick={() => handlePaymentNotReceived(ord.id)}
                          disabled={isActionLoading || ord.status === "PAYMENT_NOT_RECEIVED"}
                          className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl transition disabled:opacity-40"
                        >
                          Uang Belum Masuk
                        </button>
                        <button
                          onClick={() => handleValidatePayment(ord.id)}
                          disabled={isActionLoading}
                          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm transition flex items-center gap-1.5"
                        >
                          {isActionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <Check className="w-4 h-4" />
                          <span>Konfirmasi Pembayaran</span>
                        </button>
                      </>
                    )}

                    {/* Tab 2: Antre / Baru */}
                    {activeTab === "queued" && (
                      <button
                        onClick={() => handleStartPrep(ord.id)}
                        disabled={isActionLoading}
                        className="w-full sm:w-auto px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-2"
                      >
                        {isActionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <ChefHat className="w-4 h-4" />
                        <span>Mulai Proses Dapur</span>
                      </button>
                    )}

                    {/* Tab 3: Diproses */}
                    {activeTab === "preparing" && (
                      <button
                        onClick={() => handleReady(ord.id)}
                        disabled={isActionLoading}
                        className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-2"
                      >
                        {isActionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <Flame className="w-4 h-4" />
                        <span>Pesanan Siap Diambil</span>
                      </button>
                    )}

                    {/* Tab 4: Siap Diambil */}
                    {activeTab === "ready" && (
                      <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
                        <a
                          href={waReadyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-xl transition flex items-center gap-1.5"
                          title="Kirim pesan WhatsApp bahwa pesanan siap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Kirim WA: Siap</span>
                        </a>

                        <button
                          onClick={() => handleNoShow(ord.id, isLatePickup)}
                          disabled={isActionLoading}
                          className="px-3.5 py-2.5 bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 font-bold text-xs rounded-xl transition"
                          title="Tandai tidak diambil"
                        >
                          Tidak Diambil
                        </button>

                        <button
                          onClick={() => handleComplete(ord.id, !isQris, ord.totalAmount)}
                          disabled={isActionLoading}
                          className={`flex-1 sm:flex-initial px-5 py-2.5 font-extrabold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-2 text-white ${
                            isQris
                              ? "bg-blue-600 hover:bg-blue-700"
                              : "bg-amber-600 hover:bg-amber-700"
                          }`}
                        >
                          {isActionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <CheckCircle className="w-4 h-4" />
                          <span>
                            {isQris ? "Serahkan Pesanan" : `Terima Tunai (${formatRupiah(ord.totalAmount)}) & Serahkan`}
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Tab 5: Selesai */}
                    {activeTab === "completed" && (
                      <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-xl">
                        Status: {ord.status}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Modal Preview Bukti Bayar */}
      {previewProofUrl && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900">Bukti Transfer Pembeli</span>
              <button
                onClick={() => setPreviewProofUrl(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden bg-slate-100 max-h-96 flex items-center justify-center border border-slate-200">
              <img
                src={previewProofUrl}
                alt="Bukti Transfer"
                className="w-full h-full object-contain"
              />
            </div>
            <button
              onClick={() => setPreviewProofUrl(null)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
