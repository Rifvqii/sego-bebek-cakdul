"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  MapPin,
  Clock,
  ShoppingBag,
  Plus,
  Minus,
  Utensils,
  ExternalLink,
  AlertTriangle,
  Flame,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { useCart } from "@/context/CartContext";

interface MenuItemData {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  stock: number | null;
  isOutOfStock: boolean;
  sortOrder: number;
}

interface CategoryData {
  id: string;
  name: string;
  sortOrder: number;
  items: MenuItemData[];
}

interface StoreStatusData {
  isOpen: boolean;
  message: string;
  openTime: string;
  closeTime: string;
  storeName: string;
  address: string | null;
  mapsUrl: string | null;
  contactWhatsapp: string | null;
}

export default function BuyerMenuPage() {
  const [categories, setCategories] = useState<CategoryData[]>([]);
  const [storeStatus, setStoreStatus] = useState<StoreStatusData | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const { items: cartItems, addItem, updateQty, totalItems, subtotal } = useCart();

  useEffect(() => {
    async function loadData() {
      try {
        const [menuRes, storeRes] = await Promise.all([
          fetch("/api/menu"),
          fetch("/api/store"),
        ]);

        if (menuRes.ok) {
          const menuData = await menuRes.json();
          setCategories(menuData.categories || []);
        }

        if (storeRes.ok) {
          const storeData = await storeRes.json();
          setStoreStatus(storeData);
        }
      } catch (e) {
        console.error("Failed to load store data:", e);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  const getCartQty = (itemId: string) => {
    const item = cartItems.find((i) => i.id === itemId);
    return item ? item.qty : 0;
  };

  const filteredCategories =
    selectedCategory === "all"
      ? categories
      : categories.filter((c) => c.id === selectedCategory);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-28">
      {/* Top Banner / Store Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-orange-600 text-white rounded-lg inline-flex">
                  <Flame className="w-5 h-5" />
                </span>
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  {storeStatus?.storeName || "Sego Bebek Cak Dul"}
                </h1>
              </div>

              {/* Address & Maps */}
              {storeStatus?.address && (
                <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                  <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-orange-600" />
                  <span className="line-clamp-1">{storeStatus.address}</span>
                  {storeStatus.mapsUrl && (
                    <a
                      href={storeStatus.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-orange-600 font-medium hover:underline inline-flex items-center gap-0.5 ml-1 flex-shrink-0"
                    >
                      Peta <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Status Buka / Tutup Badge */}
            {storeStatus && (
              <div className="text-right flex-shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                    storeStatus.isOpen
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      storeStatus.isOpen ? "bg-emerald-600 animate-pulse" : "bg-rose-600"
                    }`}
                  />
                  {storeStatus.isOpen ? "Buka" : "Tutup"}
                </span>
                <div className="flex items-center justify-end gap-1 text-[11px] text-slate-500 mt-1">
                  <Clock className="w-3 h-3" />
                  <span>
                    {storeStatus.openTime} - {storeStatus.closeTime} WIB
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Store Closed Banner Warning */}
          {storeStatus && !storeStatus.isOpen && (
            <div className="mt-3 p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>{storeStatus.message} Anda tetap dapat melihat menu.</span>
            </div>
          )}
        </div>

        {/* Category Horizontal Filter Bar */}
        <div className="max-w-2xl mx-auto px-4 pt-1 pb-3 overflow-x-auto no-scrollbar flex items-center gap-2">
          <button
            onClick={() => setSelectedCategory("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              selectedCategory === "all"
                ? "bg-orange-600 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Semua Menu
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                selectedCategory === cat.id
                  ? "bg-orange-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-2xl mx-auto px-4 py-4 space-y-6">
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <Utensils className="w-8 h-8 mx-auto animate-bounce text-orange-500 mb-2" />
            <p className="text-sm font-medium">Memuat menu lezat Cak Dul...</p>
          </div>
        ) : categories.length === 0 ? (
          <div className="py-20 text-center text-slate-500">
            <p>Belum ada menu yang tersedia.</p>
          </div>
        ) : (
          filteredCategories.map((cat) => (
            <section key={cat.id} className="space-y-3">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <span className="w-1.5 h-4 bg-orange-600 rounded-full inline-block" />
                {cat.name}
              </h2>

              <div className="space-y-3">
                {cat.items.map((item) => {
                  const qty = getCartQty(item.id);
                  const isOutOfStock = item.isOutOfStock;
                  const canOrder = storeStatus?.isOpen && !isOutOfStock;

                  return (
                    <div
                      key={item.id}
                      className={`bg-white rounded-2xl p-3.5 border transition shadow-sm flex gap-3.5 items-start ${
                        isOutOfStock ? "opacity-75 border-slate-200" : "border-slate-200 hover:border-orange-200"
                      }`}
                    >
                      {/* Menu Photo / Fallback Box */}
                      <div className="w-24 h-24 rounded-xl bg-orange-50 border border-orange-100 flex-shrink-0 overflow-hidden flex items-center justify-center relative">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center p-2">
                            <Utensils className="w-7 h-7 mx-auto text-orange-400 mb-1" />
                            <span className="text-[10px] text-orange-600 font-semibold leading-tight block">
                              Cak Dul
                            </span>
                          </div>
                        )}
                        {isOutOfStock && (
                          <div className="absolute inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center">
                            <span className="bg-rose-600 text-white text-[11px] font-bold px-2 py-0.5 rounded shadow">
                              Habis
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Menu Info & Actions */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch">
                        <div>
                          <div className="flex items-start justify-between gap-1">
                            <h3 className="font-bold text-sm text-slate-900 leading-snug">
                              {item.name}
                            </h3>
                          </div>
                          {item.description && (
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 pt-1">
                          <div>
                            <span className="font-bold text-sm text-orange-700">
                              {formatRupiah(item.price)}
                            </span>
                            {item.stock !== null && !isOutOfStock && (
                              <span className="text-[10px] text-slate-400 block">
                                Sisa {item.stock} porsi
                              </span>
                            )}
                          </div>

                          {/* Action Buttons */}
                          <div>
                            {isOutOfStock ? (
                              <span className="text-xs font-semibold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg">
                                Stok Habis
                              </span>
                            ) : !storeStatus?.isOpen ? (
                              <span className="text-xs font-semibold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-lg">
                                Toko Tutup
                              </span>
                            ) : qty > 0 ? (
                              <div className="flex items-center gap-2 bg-orange-50 border border-orange-200 rounded-xl px-1.5 py-1">
                                <button
                                  onClick={() => updateQty(item.id, qty - 1)}
                                  className="w-7 h-7 rounded-lg bg-white text-orange-700 shadow-sm flex items-center justify-center hover:bg-orange-100 active:scale-95 transition"
                                  aria-label="Kurang"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-bold text-xs text-orange-950 w-5 text-center">
                                  {qty}
                                </span>
                                <button
                                  onClick={() => {
                                    if (item.stock !== null && qty >= item.stock) return;
                                    addItem(item);
                                  }}
                                  disabled={item.stock !== null && qty >= item.stock}
                                  className="w-7 h-7 rounded-lg bg-orange-600 text-white shadow-sm flex items-center justify-center hover:bg-orange-700 active:scale-95 transition disabled:opacity-40"
                                  aria-label="Tambah"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => addItem(item)}
                                className="px-3.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-sm transition active:scale-95 flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Pesan</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>

      {/* Bottom Sticky Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-3 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center relative shadow-sm">
                <ShoppingBag className="w-5 h-5" />
                <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white text-[10px] font-extrabold w-5 h-5 rounded-full flex items-center justify-center border-2 border-white">
                  {totalItems}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 font-medium block">
                  Total Keranjang ({totalItems} item)
                </span>
                <span className="text-base font-extrabold text-slate-900 leading-tight">
                  {formatRupiah(subtotal)}
                </span>
              </div>
            </div>

            <Link
              href="/keranjang"
              className="py-2.5 px-5 bg-orange-600 hover:bg-orange-700 active:bg-orange-800 text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center gap-2"
            >
              <span>Lihat Keranjang</span>
              <span>→</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
