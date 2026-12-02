"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";
import { formatRupiah } from "@/lib/format";
import { getTodayWibDateString, formatWibTime } from "@/lib/time";
import {
  Calendar,
  Download,
  DollarSign,
  QrCode,
  Banknote,
  CheckCircle,
  XCircle,
  Clock,
  TrendingUp,
  Loader2,
  Flame,
} from "lucide-react";

interface ReportSummary {
  totalOrders: number;
  completedCount: number;
  noShowCount: number;
  expiredCount: number;
  totalRevenue: number;
  qrisRevenue: number;
  cashRevenue: number;
}

interface TopItem {
  name: string;
  qty: number;
  revenue: number;
}

interface CompletedOrder {
  id: string;
  code: string;
  customerName: string;
  paymentMethod: "QRIS" | "CASH";
  totalAmount: number;
  completedAt?: string;
  itemCount: number;
}

export default function AdminRekapPage() {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState<string>(getTodayWibDateString());
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [topItems, setTopItems] = useState<TopItem[]>([]);
  const [orders, setOrders] = useState<CompletedOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchReport = async (dateStr: string) => {
    setLoading(true);
    try {
      const [authRes, repRes] = await Promise.all([
        fetch("/api/admin/auth/me"),
        fetch(`/api/admin/reports?date=${dateStr}`),
      ]);

      const authData = await authRes.json();
      if (!authData.isLoggedIn) {
        router.push("/admin/login");
        return;
      }

      if (repRes.ok) {
        const data = await repRes.json();
        setSummary(data.summary);
        setTopItems(data.topItems || []);
        setOrders(data.orders || []);
      }
    } catch (e) {
      console.error("Error fetching report:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport(selectedDate);
  }, [selectedDate]);

  const handleExportCsv = () => {
    window.open(`/api/admin/reports/export?date=${selectedDate}`, "_blank");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <AdminNav />

      <main className="max-w-4xl mx-auto px-4 py-4 space-y-4">
        {/* Top Control Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Rekapitulasi Penjualan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Laporan transaksi harian, omzet QRIS & Tunai, serta menu terlaris
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition active:scale-95"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-600 mb-2" />
            <p className="text-xs font-medium">Memuat rekapitulasi data...</p>
          </div>
        ) : summary ? (
          <>
            {/* Metric Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {/* Total Omzet */}
              <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-orange-600 to-amber-600 rounded-2xl p-4 text-white shadow-sm space-y-1">
                <span className="text-[11px] font-bold text-orange-100 uppercase tracking-wider block">
                  Total Omzet Penjualan
                </span>
                <span className="text-2xl font-black font-mono block">
                  {formatRupiah(summary.totalRevenue)}
                </span>
                <span className="text-[10px] text-orange-200 block">
                  Dari {summary.completedCount} pesanan selesai
                </span>
              </div>

              {/* QRIS Revenue */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-1">
                <div className="flex items-center gap-1.5 text-blue-600">
                  <QrCode className="w-4 h-4" />
                  <span className="text-xs font-bold">Total QRIS</span>
                </div>
                <span className="text-xl font-extrabold text-slate-900 font-mono block">
                  {formatRupiah(summary.qrisRevenue)}
                </span>
                <span className="text-[10px] text-slate-400 block">
                  Bayar di muka (Rekening Toko)
                </span>
              </div>

              {/* Cash Revenue */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-1">
                <div className="flex items-center gap-1.5 text-amber-600">
                  <Banknote className="w-4 h-4" />
                  <span className="text-xs font-bold">Total Tunai</span>
                </div>
                <span className="text-xl font-extrabold text-slate-900 font-mono block">
                  {formatRupiah(summary.cashRevenue)}
                </span>
                <span className="text-[10px] text-slate-400 block">
                  Uang tunai kasir outlet
                </span>
              </div>
            </div>

            {/* Counts Breakdown Bar */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Total Masuk</span>
                <span className="text-lg font-black text-slate-800">{summary.totalOrders}</span>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-[10px] text-emerald-600 font-bold uppercase block">Selesai</span>
                <span className="text-lg font-black text-emerald-700">{summary.completedCount}</span>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-[10px] text-rose-600 font-bold uppercase block">No-Show</span>
                <span className="text-lg font-black text-rose-700">{summary.noShowCount}</span>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Kedaluwarsa</span>
                <span className="text-lg font-black text-slate-600">{summary.expiredCount}</span>
              </div>
            </div>

            {/* Top Selling Items Table */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-orange-600" />
                <span>Menu Terlaris Hari Ini</span>
              </h2>

              {topItems.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">Belum ada transaksi menu yang selesai.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {topItems.map((item, idx) => (
                    <div key={item.name} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-xs">
                          {idx + 1}
                        </span>
                        <div>
                          <span className="font-bold text-slate-900 block">{item.name}</span>
                          <span className="text-[10px] text-slate-400">{item.qty} porsi terjual</span>
                        </div>
                      </div>
                      <span className="font-extrabold text-slate-900">
                        {formatRupiah(item.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* List of Completed Orders */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>Daftar Pesanan Sukses Selesai ({orders.length})</span>
              </h2>

              {orders.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">Belum ada pesanan berstatus selesai pada tanggal ini.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {orders.map((o) => (
                    <div key={o.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{o.code}</span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                              o.paymentMethod === "QRIS"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {o.paymentMethod}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 mt-0.5 block">
                          {o.customerName} ({o.itemCount} item)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-extrabold text-slate-900 block">
                          {formatRupiah(o.totalAmount)}
                        </span>
                        {o.completedAt && (
                          <span className="text-[10px] text-slate-400">
                            {formatWibTime(o.completedAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}
