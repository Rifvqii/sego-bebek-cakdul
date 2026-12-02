"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  QrCode,
  Banknote,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  User,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah, normalizePhone } from "@/lib/format";

interface TimeSlot {
  slotStartIso: string;
  label: string;
  timeString: string;
  isPast: boolean;
  isFull: boolean;
  isCashFull: boolean;
  availableForQris: boolean;
  availableForCash: boolean;
}

interface SlotsResponse {
  todayDate: string;
  isOpen: boolean;
  slots: TimeSlot[];
  pickupToleranceMinutes: number;
}

interface StoreSettingsData {
  cashEnabled: boolean;
  cashMaxAmount: number;
  requireOtpForCash: boolean;
  termsText: string | null;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, totalItems, subtotal, clearCart, isLoaded } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"QRIS" | "CASH">("QRIS");
  const [selectedSlotIso, setSelectedSlotIso] = useState<string>("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const [slotsData, setSlotsData] = useState<SlotsResponse | null>(null);
  const [storeSettings, setStoreSettings] = useState<StoreSettingsData | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const orderSubmittedRef = useRef(false);

  // OTP Verification state for Cash orders
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  // OTP Countdown timer
  useEffect(() => {
    if (otpCooldown > 0) {
      const timer = setTimeout(() => setOtpCooldown(otpCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [otpCooldown]);

  // Reset OTP status if phone changes
  const handlePhoneChange = (newPhone: string) => {
    setCustomerPhone(newPhone);
    setOtpVerified(false);
    setOtpSent(false);
    setOtpInput("");
    setOtpNotice(null);
  };

  const handleSendOtp = async () => {
    const cleanPhone = normalizePhone(customerPhone);
    if (!cleanPhone) {
      setErrorMessage("Silakan masukkan nomor WhatsApp yang valid terlebih dahulu");
      return;
    }
    setOtpSending(true);
    setErrorMessage(null);
    setOtpNotice(null);

    try {
      const res = await fetch("/api/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, customerName: customerName.trim() || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        setOtpSent(true);
        setOtpCooldown(60);
        setOtpNotice(data.message || "Kode OTP berhasil dikirimkan!");
      } else {
        setErrorMessage(data.error?.message || "Gagal mengirimkan kode OTP");
      }
    } catch {
      setErrorMessage("Gangguan koneksi saat mengirim kode OTP");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanPhone = normalizePhone(customerPhone);
    if (!cleanPhone || !otpInput.trim()) {
      setErrorMessage("Masukkan kode OTP 6 digit yang dikirimkan ke WhatsApp Anda");
      return;
    }
    setOtpVerifying(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, code: otpInput.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setOtpVerified(true);
        setOtpNotice("Nomor WhatsApp berhasil diverifikasi!");
      } else {
        setErrorMessage(data.error?.message || "Kode OTP salah atau kedaluwarsa");
      }
    } catch {
      setErrorMessage("Gangguan koneksi saat verifikasi kode OTP");
    } finally {
      setOtpVerifying(false);
    }
  };

  // Load slots and store settings
  useEffect(() => {
    async function loadData() {
      try {
        const [slotsRes, storeRes] = await Promise.all([
          fetch("/api/slots"),
          fetch("/api/store"),
        ]);

        if (slotsRes.ok) {
          const sData: SlotsResponse = await slotsRes.json();
          setSlotsData(sData);

          // Select first available slot by default
          const firstAvailable = sData.slots.find((s) => s.availableForQris);
          if (firstAvailable) {
            setSelectedSlotIso(firstAvailable.slotStartIso);
          }
        }

        if (storeRes.ok) {
          const stData = await storeRes.json();
          setStoreSettings({
            cashEnabled: stData.cashEnabled ?? true,
            cashMaxAmount: stData.cashMaxAmount ?? 100000,
            requireOtpForCash: stData.requireOtpForCash ?? false,
            termsText: stData.termsText,
          });
        }
      } catch (e) {
        console.error("Failed to load checkout options:", e);
      } finally {
        setLoadingSlots(false);
      }
    }

    loadData();
  }, []);

  // Redirect if cart empty after loaded (skip when navigating after successful checkout)
  useEffect(() => {
    if (isLoaded && items.length === 0 && !orderSubmittedRef.current) {
      router.push("/keranjang");
    }
  }, [isLoaded, items, router]);

  // Keep selected slot compatible when switching between QRIS and CASH
  useEffect(() => {
    if (!slotsData || !selectedSlotIso) return;
    const current = slotsData.slots.find((s) => s.slotStartIso === selectedSlotIso);
    const isStillValid =
      current && (paymentMethod === "QRIS" ? current.availableForQris : current.availableForCash);
    if (!isStillValid) {
      const nextValid = slotsData.slots.find((s) =>
        paymentMethod === "QRIS" ? s.availableForQris : s.availableForCash
      );
      setSelectedSlotIso(nextValid ? nextValid.slotStartIso : "");
    }
  }, [paymentMethod, slotsData, selectedSlotIso]);

  const cashMaxAmount = storeSettings?.cashMaxAmount || 100000;
  const isCashAmountExceeded = subtotal > cashMaxAmount;
  const isCashDisabled = storeSettings ? !storeSettings.cashEnabled : false;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!customerName.trim() || customerName.trim().length < 2) {
      setErrorMessage("Nama pembeli minimal 2 karakter");
      return;
    }

    const phoneClean = normalizePhone(customerPhone);
    if (!phoneClean) {
      setErrorMessage("Nomor WhatsApp tidak valid. Masukkan format 08... atau 62...");
      return;
    }

    if (!selectedSlotIso) {
      setErrorMessage("Silakan pilih slot waktu pengambilan pesanan Anda");
      return;
    }

    if (paymentMethod === "CASH" && storeSettings?.requireOtpForCash && !otpVerified) {
      setErrorMessage("Nomor WhatsApp Anda belum diverifikasi dengan OTP. Silakan lakukan verifikasi OTP terlebih dahulu.");
      return;
    }

    if (!agreedToTerms) {
      setErrorMessage("Anda wajib mencentang persetujuan syarat & ketentuan");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: phoneClean,
        note: orderNote.trim() || undefined,
        paymentMethod,
        pickupSlotIso: selectedSlotIso,
        items: items.map((i) => ({
          menuItemId: i.id,
          qty: i.qty,
          note: i.note || undefined,
        })),
        agreedToTerms: true,
      };

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMessage(data.error?.message || "Gagal membuat pesanan. Silakan coba lagi.");
        setSubmitting(false);
        return;
      }

      // Success: prevent empty-cart redirect race, clear cart, and navigate
      orderSubmittedRef.current = true;
      clearCart();
      if (data.order.paymentMethod === "QRIS") {
        router.push(`/bayar/${data.order.token}`);
      } else {
        router.push(`/pesanan/${data.order.token}`);
      }
    } catch {
      setErrorMessage("Terjadi gangguan koneksi saat mengirim pesanan.");
      setSubmitting(false);
    }
  };

  if (!isLoaded || items.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
      </div>
    );
  }

  const selectedSlot = slotsData?.slots.find((s) => s.slotStartIso === selectedSlotIso);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-36">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <Link
            href="/keranjang"
            className="flex items-center gap-1.5 text-slate-600 hover:text-orange-600 font-medium text-sm transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Keranjang</span>
          </Link>
          <h1 className="text-base font-bold text-slate-900">Checkout Pesanan</h1>
          <div className="w-8" />
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {errorMessage && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmitOrder} className="space-y-4">
          {/* 1. Identitas Pembeli */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
              <User className="w-4 h-4 text-orange-600" />
              <span>Identitas Pemesan</span>
            </h2>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nomor WhatsApp Aktif *
              </label>
              <div className="relative">
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="081234567890"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Nomor WhatsApp digunakan untuk konfirmasi status pesanan dan pelacakan.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Catatan Umum Pesanan (Opsional)
              </label>
              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Contoh: Tolong siapkan sebelum jam 12 ya cak..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                maxLength={200}
              />
            </div>
          </div>

          {/* 2. Pemilihan Slot Waktu Pengambilan (Hari Ini) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-600" />
                <span>Pilih Waktu Ambil (Hari Ini)</span>
              </h2>
              <span className="text-xs font-semibold text-orange-600 bg-orange-50 px-2.5 py-0.5 rounded-full">
                Sistem Takeaway
              </span>
            </div>

            {loadingSlots ? (
              <div className="py-6 text-center text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-orange-600" />
                <span className="text-xs">Memuat slot waktu hari ini...</span>
              </div>
            ) : !slotsData || slotsData.slots.length === 0 ? (
              <p className="text-xs text-rose-600">Tidak ada slot waktu yang tersedia hari ini.</p>
            ) : (
              <div>
                <p className="text-xs text-slate-500 mb-2">
                  Pilih jam kapan Anda akan datang ke outlet mengambil pesanan:
                </p>

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto p-1 border border-slate-100 rounded-xl bg-slate-50/50">
                  {slotsData.slots.map((slot) => {
                    const isAvailable =
                      paymentMethod === "QRIS"
                        ? slot.availableForQris
                        : slot.availableForCash;

                    const isSelected = selectedSlotIso === slot.slotStartIso;

                    return (
                      <button
                        key={slot.slotStartIso}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => setSelectedSlotIso(slot.slotStartIso)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center border ${
                          isSelected
                            ? "bg-orange-600 text-white border-orange-600 shadow-sm"
                            : isAvailable
                            ? "bg-white text-slate-800 border-slate-200 hover:border-orange-300"
                            : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through opacity-60"
                        }`}
                      >
                        <span>{slot.timeString}</span>
                        <span className="text-[9px] font-normal">
                          {slot.isPast ? "Lewat" : slot.isFull ? "Penuh" : "Tersedia"}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {selectedSlot && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-2 rounded-xl mt-2 flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    <span>
                      Waktu ambil terpilih: <b>{selectedSlot.label}</b> (Toleransi keterlambatan {slotsData.pickupToleranceMinutes} menit).
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 3. Metode Pembayaran */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
              <QrCode className="w-4 h-4 text-orange-600" />
              <span>Metode Pembayaran</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Opsi QRIS */}
              <div
                onClick={() => setPaymentMethod("QRIS")}
                className={`p-3.5 rounded-2xl border-2 cursor-pointer transition flex items-start gap-3 ${
                  paymentMethod === "QRIS"
                    ? "border-blue-600 bg-blue-50/40"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    paymentMethod === "QRIS"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <QrCode className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900">QRIS (Online)</span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded">
                      Rekomendasi
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                    Bayar di muka dengan QRIS semua bank/e-wallet. Pesanan langsung tervalidasi dan dimasak.
                  </p>
                </div>
              </div>

              {/* Opsi Tunai (Bayar Saat Ambil) */}
              <div
                onClick={() => {
                  if (!isCashDisabled && !isCashAmountExceeded) {
                    setPaymentMethod("CASH");
                  }
                }}
                className={`p-3.5 rounded-2xl border-2 transition flex items-start gap-3 ${
                  isCashDisabled || isCashAmountExceeded
                    ? "border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed"
                    : paymentMethod === "CASH"
                    ? "border-amber-600 bg-amber-50/40 cursor-pointer"
                    : "border-slate-200 hover:border-slate-300 cursor-pointer"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    paymentMethod === "CASH"
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <Banknote className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <span className="font-bold text-xs text-slate-900 block">
                    Tunai (Bayar Saat Ambil)
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                    Bayar uang tunai langsung ke kasir outlet saat mengambil pesanan.
                  </p>
                  {isCashAmountExceeded && (
                    <span className="text-[10px] text-rose-600 font-bold block mt-1">
                      *Maksimal nominal tunai {formatRupiah(cashMaxAmount)}.
                    </span>
                  )}
                  {isCashDisabled && (
                    <span className="text-[10px] text-rose-600 font-bold block mt-1">
                      *Pembayaran tunai sedang dinonaktifkan toko.
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* OTP Verification Card for Cash orders if requireOtpForCash is enabled */}
            {paymentMethod === "CASH" && storeSettings?.requireOtpForCash && (
              <div className="mt-3 p-3.5 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                    <span>Verifikasi WhatsApp (Wajib untuk Pesanan Tunai)</span>
                  </span>
                  {otpVerified && (
                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Terverifikasi</span>
                    </span>
                  )}
                </div>

                {!otpVerified ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-amber-800 leading-snug">
                      Demi kepastian pesanan tunai, masukkan kode 6-digit yang dikirimkan ke nomor WhatsApp Anda:
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={otpSending || otpCooldown > 0 || !customerPhone.trim()}
                        className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition whitespace-nowrap flex items-center gap-1.5 shadow-sm"
                      >
                        {otpSending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>
                          {otpCooldown > 0 ? `Kirim Ulang (${otpCooldown}s)` : "Kirim Kode OTP"}
                        </span>
                      </button>

                      {otpSent && (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={6}
                            value={otpInput}
                            onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                            placeholder="6 digit OTP"
                            className="w-28 px-3 py-2 text-center font-mono font-bold text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyOtp}
                            disabled={otpVerifying || otpInput.trim().length !== 6}
                            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition"
                          >
                            {otpVerifying ? "Cek..." : "Verifikasi"}
                          </button>
                        </div>
                      )}
                    </div>

                    {otpNotice && (
                      <p className="text-[11px] text-emerald-700 font-medium">{otpNotice}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-emerald-800 font-medium flex items-center gap-1">
                    <span>Nomor WhatsApp Anda telah tervalidasi untuk pemesanan tunai.</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 4. Ringkasan Pesanan & Subtotal */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Ringkasan Pembayaran ({totalItems} item)
            </h3>

            <div className="space-y-1.5 pt-1">
              {items.map((i) => (
                <div key={i.id} className="flex justify-between text-xs text-slate-600">
                  <span className="line-clamp-1">
                    {i.qty}x {i.name}
                  </span>
                  <span className="font-medium text-slate-800 flex-shrink-0 ml-2">
                    {formatRupiah(i.price * i.qty)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-100 pt-2 flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900">Total Pembayaran</span>
              <span className="font-extrabold text-base text-orange-600">
                {formatRupiah(subtotal)}
              </span>
            </div>

            {paymentMethod === "QRIS" && (
              <p className="text-[11px] text-blue-700 bg-blue-50 p-2 rounded-xl">
                *Pada halaman berikutnya, sistem akan menambahkan kode unik acak 1-99 rupiah ke total QRIS agar verifikasi rekening instan.
              </p>
            )}
          </div>

          {/* 5. Persetujuan Syarat & Ketentuan Wajib */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
                className="mt-0.5 rounded text-orange-600 focus:ring-orange-500 w-4 h-4"
              />
              <span className="text-xs font-bold text-slate-900 leading-snug">
                Saya menyetujui syarat & ketentuan pemesanan di Sego Bebek Cak Dul *
              </span>
            </label>

            <div className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1 leading-relaxed">
              <p className="font-semibold text-slate-700">Ketentuan Penting:</p>
              <p>• QRIS: Pesanan yang sudah dibayar tidak dapat dibatalkan atau direfund.</p>
              <p>• Tunai: Pelanggan wajib datang dan membayar tunai di lokasi sesuai slot waktu.</p>
              <p>• Batas toleransi keterlambatan ambil {slotsData?.pickupToleranceMinutes || 30} menit.</p>
            </div>
          </div>

          {/* Sticky Bottom Bar with Submit Button */}
          <div className="fixed bottom-0 inset-x-0 z-30 p-3 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg">
            <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-slate-500 font-medium block">
                  Metode: {paymentMethod === "QRIS" ? "QRIS Online" : "Tunai di Outlet"}
                </span>
                <span className="text-base font-extrabold text-orange-600 leading-tight">
                  {formatRupiah(subtotal)}
                </span>
              </div>

              <button
                type="submit"
                disabled={
                  submitting ||
                  (paymentMethod === "CASH" &&
                    !!storeSettings?.requireOtpForCash &&
                    !otpVerified)
                }
                className="py-3 px-6 bg-orange-600 hover:bg-orange-700 active:bg-orange-800 text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses Pesanan...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Pesan Sekarang</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
