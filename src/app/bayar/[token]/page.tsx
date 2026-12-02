"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  QrCode,
  Clock,
  Upload,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Loader2,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";

interface OrderItem {
  id: string;
  nameSnap: string;
  priceSnap: number;
  qty: number;
}

interface OrderData {
  id: string;
  code: string;
  token: string;
  paymentMethod: "QRIS" | "CASH";
  status: string;
  subtotal: number;
  uniqueCode: number;
  totalAmount: number;
  expiresAt: string | null;
  paymentProofUrl: string | null;
  paidClaimedAt: string | null;
  items: OrderItem[];
}

interface StoreData {
  storeName: string;
  contactWhatsapp: string | null;
  qrisImageUrl: string | null;
}

export default function QrisPaymentPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [order, setOrder] = useState<OrderData | null>(null);
  const [store, setStore] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Poll order status every 4 seconds
  const fetchOrder = async () => {
    try {
      const res = await fetch(`/api/orders/${token}`);
      const data = await res.json();

      if (!res.ok) {
        setErrorMessage(data.error?.message || "Pesanan tidak ditemukan");
        setLoading(false);
        return;
      }

      const ord = data.order as OrderData;

      // If already paid, automatically redirect to order tracking page
      if (ord.status === "PAID" || ord.status === "PREPARING" || ord.status === "READY" || ord.status === "COMPLETED") {
        router.push(`/pesanan/${token}`);
        return;
      }

      setOrder(ord);
      setStore(data.store);
      setErrorMessage(null);
    } catch {
      // transient network error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();
  }, [token]);

  useEffect(() => {
    if (order?.status === "EXPIRED") {
      return;
    }
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchOrder();
    }, 4000);
    return () => clearInterval(interval);
  }, [token, order?.status]);

  // Countdown timer calculation
  useEffect(() => {
    if (!order?.expiresAt) return;

    const timer = setInterval(() => {
      const diff = Math.floor((new Date(order.expiresAt!).getTime() - Date.now()) / 1000);
      if (diff <= 0) {
        setTimeLeftSeconds(0);
        clearInterval(timer);
        fetchOrder(); // re-check if expired
      } else {
        setTimeLeftSeconds(diff);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [order?.expiresAt]);

  const handleCopyAmount = () => {
    if (!order) return;
    navigator.clipboard.writeText(order.totalAmount.toString());
    setCopiedAmount(true);
    setTimeout(() => setCopiedAmount(false), 2000);
  };

  // Claim paid
  const handleClaimPaid = async () => {
    setClaiming(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/orders/${token}/claim-paid`, {
        method: "POST",
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error?.message || "Gagal mengonfirmasi pembayaran");
      } else {
        await fetchOrder();
      }
    } catch {
      setErrorMessage("Terjadi gangguan koneksi.");
    } finally {
      setClaiming(false);
    }
  };

  // Upload payment proof
  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingProof(true);
    setErrorMessage(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`/api/orders/${token}/proof`, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error?.message || "Gagal mengunggah bukti bayar");
      } else {
        await fetchOrder();
      }
    } catch {
      setErrorMessage("Terjadi gangguan koneksi saat mengunggah bukti.");
    } finally {
      setUploadingProof(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
          <p className="text-sm text-slate-600 font-medium">Memuat rincian pembayaran QRIS...</p>
        </div>
      </div>
    );
  }

  if (errorMessage && !order) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-6 max-w-sm w-full text-center border border-slate-200 shadow-sm space-y-3">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-800">Pesanan Tidak Ditemukan</h1>
          <p className="text-xs text-slate-500">{errorMessage}</p>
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

  if (!order) return null;

  const isExpired = order.status === "EXPIRED" || (timeLeftSeconds !== null && timeLeftSeconds <= 0);
  const isPendingValidation = order.status === "PENDING_VALIDATION";
  const isPaymentNotReceived = order.status === "PAYMENT_NOT_RECEIVED";

  const minutes = timeLeftSeconds !== null ? Math.floor(timeLeftSeconds / 60) : 0;
  const seconds = timeLeftSeconds !== null ? timeLeftSeconds % 60 : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-md mx-auto px-4 py-3.5 flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
              Pembayaran Online
            </span>
            <h1 className="text-sm font-extrabold text-slate-900">
              {store?.storeName || "Sego Bebek Cak Dul"}
            </h1>
          </div>
          <div className="text-right">
            <span className="text-xs font-mono font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-lg border border-orange-200">
              {order.code}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Banner Status Kedaluwarsa */}
        {isExpired && (
          <div className="bg-rose-50 border border-rose-200 rounded-3xl p-5 text-center space-y-2">
            <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
            <h2 className="text-base font-bold text-rose-900">Waktu Pembayaran Habis</h2>
            <p className="text-xs text-rose-700 leading-relaxed">
              Pesanan ini telah kedaluwarsa karena tidak dibayar hingga batas waktu yang ditentukan. Stok dan slot telah dikembalikan ke sistem.
            </p>
            <Link
              href="/"
              className="inline-block mt-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl shadow-sm transition"
            >
              Pesan Menu Baru
            </Link>
          </div>
        )}

        {/* Banner Alert: Kasir Menandai Uang Belum Masuk */}
        {isPaymentNotReceived && (
          <div className="bg-rose-50 border-2 border-rose-300 rounded-3xl p-4 space-y-2 text-rose-900">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600 flex-shrink-0" />
              <h3 className="font-bold text-xs uppercase tracking-wider">Uang Belum Masuk ke Rekening</h3>
            </div>
            <p className="text-xs leading-relaxed text-rose-800">
              Kasir telah mengecek mutasi bank dan pembayaran Anda belum terdeteksi. Pastikan transfer berhasil ke rekening toko dengan nominal yang persis hingga digit terakhir.
            </p>
            <p className="text-xs font-semibold text-rose-900">
              Silakan unggah bukti transfer di bawah atau hubungi kasir, lalu klik tombol "Saya Sudah Bayar" kembali.
            </p>
          </div>
        )}

        {/* Banner Status: Menunggu Validasi Kasir */}
        {isPendingValidation && (
          <div className="bg-amber-50 border border-amber-200 rounded-3xl p-4 text-center space-y-2">
            <div className="flex items-center justify-center gap-2 text-amber-800 font-bold text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
              <span>Pembayaran Sedang Dicek Kasir</span>
            </div>
            <p className="text-xs text-amber-700 leading-relaxed">
              Kasir sedang mencocokkan mutasi bank Anda. Halaman ini akan otomatis beralih begitu pembayaran tervalidasi.
            </p>
          </div>
        )}

        {/* Hero Card: Nominal Persis & Hitung Mundur */}
        {!isExpired && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm text-center space-y-4">
            {/* Countdown Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              <Clock className="w-3.5 h-3.5 text-orange-600" />
              <span>Sisa Waktu Bayar: </span>
              <span className="font-mono text-orange-600 font-extrabold">
                {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
              </span>
            </div>

            {/* Total Amount Box */}
            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                Total yang Wajib Ditransfer
              </span>
              <div className="flex items-center justify-center gap-2">
                <span className="text-3xl font-black text-blue-950 font-mono">
                  {formatRupiah(order.totalAmount)}
                </span>
                <button
                  onClick={handleCopyAmount}
                  className="p-1.5 text-blue-600 hover:text-blue-800 transition rounded-lg hover:bg-blue-100"
                  title="Salin nominal persis"
                >
                  {copiedAmount ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Unique Code Transparency */}
              <div className="pt-2 border-t border-blue-100 flex items-center justify-between text-[11px] text-blue-800">
                <span>Subtotal: {formatRupiah(order.subtotal)}</span>
                <span className="font-bold bg-blue-100 px-1.5 py-0.5 rounded">
                  + Kode Unik: Rp {order.uniqueCode}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-normal text-left bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              💡 <b>PENTING:</b> Mohon transfer dengan <b>nominal persis</b> (termasuk kode unik {order.uniqueCode}) agar mutasi bank terbaca seketika dan pesanan langsung dimasak!
            </p>

            {/* Gambar QRIS Toko */}
            <div className="space-y-2 pt-1">
              <span className="text-xs font-bold text-slate-700 block">
                Pindai QRIS Toko
              </span>

              <div className="w-64 h-64 mx-auto rounded-2xl border-2 border-slate-300 bg-white p-2 flex items-center justify-center shadow-inner overflow-hidden">
                {store?.qrisImageUrl ? (
                  <img
                    src={store.qrisImageUrl}
                    alt="QRIS Toko Cak Dul"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center p-4">
                    <QrCode className="w-24 h-24 mx-auto text-slate-800 mb-2" />
                    <span className="text-xs font-bold text-slate-700 block">
                      QRIS STATIS TOKO
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-1">
                      (BCA, Mandiri, BRI, BNI, GoPay, OVO, ShopeePay, DANA)
                    </span>
                  </div>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                Bisa di-scan menggunakan aplikasi mobile banking atau e-wallet apa saja.
              </p>
            </div>

            {/* Unggah Bukti Bayar (Opsional) */}
            <div className="pt-3 border-t border-slate-100 text-left space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Bukti Transfer (Opsional)
                </span>
                {order.paymentProofUrl && (
                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded">
                    Tersimpan
                  </span>
                )}
              </div>

              {order.paymentProofUrl ? (
                <div className="flex items-center gap-3 p-2 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="w-12 h-12 rounded-lg bg-white overflow-hidden border border-slate-200 flex-shrink-0">
                    <img
                      src={order.paymentProofUrl}
                      alt="Bukti bayar"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 text-xs">
                    <span className="font-semibold text-slate-800 block truncate">
                      Bukti berhasil diunggah
                    </span>
                    <label className="text-blue-600 hover:underline cursor-pointer text-[11px]">
                      Ganti berkas
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleProofUpload}
                        className="hidden"
                        disabled={uploadingProof}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label className="w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition border border-slate-200">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingProof ? "Mengunggah..." : "Unggah Bukti Transfer (JPG/PNG)"}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleProofUpload}
                    className="hidden"
                    disabled={uploadingProof}
                  />
                </label>
              )}
            </div>

            {/* Tombol Utama: Saya Sudah Bayar */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleClaimPaid}
                disabled={claiming || isPendingValidation}
                className="w-full py-3.5 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-extrabold text-sm rounded-2xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {claiming ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengonfirmasi...</span>
                  </>
                ) : isPendingValidation ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Sudah Dikonfirmasi (Menunggu Kasir)</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Saya Sudah Bayar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Link Pelacakan Alternatif */}
        <div className="text-center pt-2">
          <Link
            href={`/pesanan/${token}`}
            className="text-xs text-slate-500 hover:text-orange-600 inline-flex items-center gap-1 font-medium transition"
          >
            <span>Halaman Pelacakan Pesanan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </main>
    </div>
  );
}
