"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";
import { formatRupiah } from "@/lib/format";
import {
  Save,
  Upload,
  AlertCircle,
  CheckCircle,
  Loader2,
  Clock,
  Store,
  QrCode,
  Banknote,
  ShieldAlert,
  FileText,
  MapPin,
  Phone,
} from "lucide-react";

interface SettingsData {
  storeName: string;
  address: string | null;
  mapsUrl: string | null;
  contactWhatsapp: string | null;
  qrisImageUrl: string | null;
  isOpenManual: boolean;
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  slotCapacity: number;
  minLeadMinutes: number;
  lastOrderBeforeClose: number;
  qrisPayWindowMinutes: number;
  pickupToleranceMinutes: number;
  cashEnabled: boolean;
  cashMaxAmount: number;
  cashMaxActivePerPhone: number;
  cashQuotaPerSlot: number;
  cashBlockAfterNoShows: number;
  requireOtpForCash: boolean;
  termsText: string | null;
}

export default function AdminSettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingQris, setUploadingQris] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    async function loadSettings() {
      try {
        const [authRes, setRes] = await Promise.all([
          fetch("/api/admin/auth/me"),
          fetch("/api/admin/settings"),
        ]);

        const authData = await authRes.json();
        if (!authData.isLoggedIn) {
          router.push("/admin/login");
          return;
        }

        if (setRes.ok) {
          const data = await setRes.json();
          setSettings(data);
        }
      } catch (e) {
        console.error("Failed to load settings:", e);
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, [router]);

  const handleQrisUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingQris(true);
    setStatusMessage(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/admin/settings/qris-image", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: "error",
          text: data.error?.message || "Gagal mengunggah QRIS toko",
        });
      } else {
        setSettings((prev) => (prev ? { ...prev, qrisImageUrl: data.url } : null));
        setStatusMessage({
          type: "success",
          text: "Gambar QRIS toko berhasil diperbarui!",
        });
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Terjadi gangguan jaringan saat mengunggah QRIS.",
      });
    } finally {
      setUploadingQris(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    setSaving(true);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: "error",
          text: data.error?.message || "Gagal menyimpan pengaturan",
        });
      } else {
        setSettings(data);
        setStatusMessage({
          type: "success",
          text: "Pengaturan berhasil disimpan dengan sukses!",
        });
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Terjadi gangguan jaringan saat menyimpan.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
        <AdminNav />
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-orange-600" />
          <p className="text-xs">Memuat pengaturan toko...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-28">
      <AdminNav />

      <main className="max-w-3xl mx-auto px-4 py-4 space-y-5">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Pengaturan Toko & Operasional
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Konfigurasi jam buka, kapasitas slot waktu ambil, QRIS, dan aturan pembayaran tunai
          </p>
        </div>

        {statusMessage && (
          <div
            className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2.5 transition ${
              statusMessage.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {statusMessage.type === "success" ? (
              <CheckCircle className="w-4 h-4 flex-shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. Saklar Buka / Tutup Darurat */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-orange-600" />
                  <span>Status Buka Toko (Saklar Cepat)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gunakan saklar ini bila toko harus ditutup darurat di luar jam operasional
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setSettings({ ...settings, isOpenManual: !settings.isOpenManual })
                }
                className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                  settings.isOpenManual
                    ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                    : "bg-rose-600 text-white hover:bg-rose-700 shadow-sm"
                }`}
              >
                <span>{settings.isOpenManual ? "Toko Dibuka" : "Toko Ditutup"}</span>
              </button>
            </div>
          </div>

          {/* 2. Jam Operasional & Batas Pemesanan */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <Clock className="w-4 h-4 text-orange-600" />
              <span>Jam Operasional & Batas Pesanan (WIB)</span>
            </h2>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jam Buka (WIB)
                </label>
                <input
                  type="text"
                  required
                  pattern="^([01]\d|2[0-3]):([0-5]\d)$"
                  value={settings.openTime}
                  onChange={(e) => setSettings({ ...settings, openTime: e.target.value })}
                  placeholder="09:00"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jam Tutup (WIB)
                </label>
                <input
                  type="text"
                  required
                  pattern="^([01]\d|2[0-3]):([0-5]\d)$"
                  value={settings.closeTime}
                  onChange={(e) => setSettings({ ...settings, closeTime: e.target.value })}
                  placeholder="20:00"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Waktu Persiapan Awal (Lead Time)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="5"
                    max="120"
                    value={settings.minLeadMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        minLeadMinutes: parseInt(e.target.value, 10) || 20,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">menit</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Slot paling cepat = waktu saat ini + lead time
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pesanan Terakhir Sebelum Tutup
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="180"
                    value={settings.lastOrderBeforeClose}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        lastOrderBeforeClose: parseInt(e.target.value, 10) || 30,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">menit</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Pemesanan online ditutup sebelum jam operasional berakhir
                </p>
              </div>
            </div>
          </div>

          {/* 3. Slot Waktu Ambil & Toleransi */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <Clock className="w-4 h-4 text-orange-600" />
              <span>Interval & Kapasitas Slot Waktu Ambil</span>
            </h2>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Interval Slot
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="5"
                    max="60"
                    value={settings.slotIntervalMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        slotIntervalMinutes: parseInt(e.target.value, 10) || 15,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">menit</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kapasitas per Slot
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={settings.slotCapacity}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        slotCapacity: parseInt(e.target.value, 10) || 5,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">pesanan</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Toleransi Ambil
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="5"
                    max="180"
                    value={settings.pickupToleranceMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        pickupToleranceMinutes: parseInt(e.target.value, 10) || 30,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">menit</span>
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-400">
              *Pesanan berstatus Siap Diambil yang melewati batas toleransi akan ditandai warna merah di dashboard penjual.
            </p>
          </div>

          {/* 4. Pengaturan QRIS Toko */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <QrCode className="w-4 h-4 text-blue-600" />
              <span>Pengaturan Pembayaran QRIS Statis Toko</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 items-start">
              {/* Gambar QRIS Toko */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Gambar QRIS Toko (Statis)
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-24 h-24 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden flex-shrink-0">
                    {settings.qrisImageUrl ? (
                      <img
                        src={settings.qrisImageUrl}
                        alt="QRIS Toko"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <div className="text-center p-2 text-slate-400">
                        <QrCode className="w-8 h-8 mx-auto mb-1 text-slate-300" />
                        <span className="text-[9px] block">Belum ada QRIS</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingQris ? "Mengunggah..." : "Upload QRIS"}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleQrisUpload}
                        className="hidden"
                        disabled={uploadingQris}
                      />
                    </label>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Unggah gambar QRIS resmi dari bank/e-wallet Anda (maks 2MB).
                    </p>
                  </div>
                </div>
              </div>

              {/* Batas Bayar QRIS */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Batas Waktu Bayar QRIS (Jendela Kedaluwarsa)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="5"
                    max="60"
                    value={settings.qrisPayWindowMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        qrisPayWindowMinutes: parseInt(e.target.value, 10) || 15,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">menit</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Jika pembeli tidak mengonfirmasi bayar dalam waktu ini, pesanan otomatis kedaluwarsa dan stok dilepas.
                </p>
              </div>
            </div>
          </div>

          {/* 5. Pembatasan Pembayaran Tunai (Cash) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Banknote className="w-4 h-4 text-amber-600" />
                <span>Pembatasan Pembayaran Tunai (Bayar Saat Ambil)</span>
              </h2>

              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.cashEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, cashEnabled: e.target.checked })
                  }
                  className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
                />
                <span>Aktifkan Opsi Tunai</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Maksimal Nominal Pesanan Tunai
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="10000"
                    max="1000000"
                    step="10000"
                    value={settings.cashMaxAmount}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        cashMaxAmount: parseInt(e.target.value, 10) || 100000,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="absolute right-3 top-2 text-xs font-semibold text-slate-500">
                    {formatRupiah(settings.cashMaxAmount)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Pesanan di atas nominal ini wajib membayar via QRIS.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kuota Pesanan Tunai per Slot Waktu
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max={settings.slotCapacity}
                    value={settings.cashQuotaPerSlot}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        cashQuotaPerSlot: parseInt(e.target.value, 10) || 2,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">
                    dari {settings.slotCapacity} slot
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Membatasi porsi tunai agar memitigasi risiko pembatalan sepihak.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Maks. Pesanan Tunai Aktif per Nomor WhatsApp
                </label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={settings.cashMaxActivePerPhone}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      cashMaxActivePerPhone: parseInt(e.target.value, 10) || 1,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Blokir Opsi Tunai Setelah Tidak Diambil (No-Show)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={settings.cashBlockAfterNoShows}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        cashBlockAfterNoShows: parseInt(e.target.value, 10) || 2,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="absolute right-3 top-2 text-xs text-slate-400">kali no-show</span>
                </div>
              </div>
            </div>
          </div>

          {/* 6. Identitas Toko & Syarat Ketentuan */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <FileText className="w-4 h-4 text-orange-600" />
              <span>Informasi Toko & Syarat Ketentuan</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Toko
                </label>
                <input
                  type="text"
                  required
                  value={settings.storeName}
                  onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor WhatsApp Toko
                </label>
                <input
                  type="text"
                  value={settings.contactWhatsapp || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, contactWhatsapp: e.target.value })
                  }
                  placeholder="6281234567890"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Alamat Outlet
                </label>
                <input
                  type="text"
                  value={settings.address || ""}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                  placeholder="Jl. Ngagel Rejo No. 42, Surabaya"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tautan Google Maps
                </label>
                <input
                  type="url"
                  value={settings.mapsUrl || ""}
                  onChange={(e) => setSettings({ ...settings, mapsUrl: e.target.value })}
                  placeholder="https://maps.google.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Teks Syarat & Ketentuan Pemesanan (Tampil di Checkout)
                </label>
                <textarea
                  rows={4}
                  value={settings.termsText || ""}
                  onChange={(e) => setSettings({ ...settings, termsText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 font-mono leading-relaxed"
                />
              </div>
            </div>
          </div>

          {/* Sticky Save Button Bar */}
          <div className="sticky bottom-4 z-30 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3.5 px-6 bg-orange-600 hover:bg-orange-700 active:bg-orange-800 text-white font-bold text-sm rounded-2xl shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan Pengaturan...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Simpan Perubahan Pengaturan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
