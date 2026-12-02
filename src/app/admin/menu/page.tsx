"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";
import { formatRupiah } from "@/lib/format";
import {
  Plus,
  Edit2,
  Trash2,
  Upload,
  Check,
  X,
  AlertCircle,
  Loader2,
  Utensils,
  Eye,
  EyeOff,
} from "lucide-react";

interface Category {
  id: string;
  name: string;
}

interface MenuItem {
  id: string;
  categoryId: string;
  category: Category;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  stock: number | null;
  prepMinutes: number;
  sortOrder: number;
}

export default function AdminMenuPage() {
  const router = useRouter();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  // Form modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    categoryId: "",
    price: "",
    description: "",
    imageUrl: "",
    isAvailable: true,
    hasUnlimitedStock: false,
    stock: "30",
    prepMinutes: "10",
    sortOrder: "0",
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formSaving, setFormSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load menu and categories
  const fetchData = async () => {
    try {
      const [authRes, menuRes, catRes] = await Promise.all([
        fetch("/api/admin/auth/me"),
        fetch("/api/admin/menu"),
        fetch("/api/admin/categories"),
      ]);

      const authData = await authRes.json();
      if (!authData.isLoggedIn) {
        router.push("/admin/login");
        return;
      }

      if (menuRes.ok) {
        const menuData = await menuRes.json();
        setItems(menuData);
      }

      if (catRes.ok) {
        const catData = await catRes.json();
        setCategories(catData);
      }
    } catch (e) {
      console.error("Error loading data:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Quick toggle availability (one-tap)
  const handleToggleAvailable = async (item: MenuItem) => {
    const nextAvailable = !item.isAvailable;
    // Optimistic UI update
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isAvailable: nextAvailable } : i))
    );

    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: nextAvailable }),
      });

      if (!res.ok) {
        // Revert on error
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, isAvailable: item.isAvailable } : i))
        );
        alert("Gagal memperbarui status ketersediaan.");
      }
    } catch {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isAvailable: item.isAvailable } : i))
      );
      alert("Terjadi kesalahan jaringan.");
    }
  };

  // Quick edit stock
  const handleUpdateStock = async (item: MenuItem, newStock: number | null) => {
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, stock: newStock } : i))
    );

    try {
      await fetch(`/api/admin/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock: newStock }),
      });
    } catch {
      alert("Gagal memperbarui stok.");
      fetchData();
    }
  };

  // Delete / Archive item
  const handleArchive = async (item: MenuItem) => {
    if (confirm(`Yakin ingin mengarsipkan menu "${item.name}"? Menu ini tidak akan tampil lagi di pembeli.`)) {
      try {
        const res = await fetch(`/api/admin/menu/${item.id}`, {
          method: "DELETE",
        });
        if (res.ok) {
          setItems((prev) => prev.filter((i) => i.id !== item.id));
        } else {
          alert("Gagal mengarsipkan menu.");
        }
      } catch {
        alert("Terjadi gangguan jaringan.");
      }
    }
  };

  // Open modal for add or edit
  const openModal = (item?: MenuItem) => {
    setErrorMessage(null);
    if (item) {
      setEditingItem(item);
      setFormData({
        name: item.name,
        categoryId: item.categoryId,
        price: item.price.toString(),
        description: item.description || "",
        imageUrl: item.imageUrl || "",
        isAvailable: item.isAvailable,
        hasUnlimitedStock: item.stock === null,
        stock: item.stock !== null ? item.stock.toString() : "30",
        prepMinutes: item.prepMinutes.toString(),
        sortOrder: item.sortOrder.toString(),
      });
    } else {
      setEditingItem(null);
      setFormData({
        name: "",
        categoryId: categories[0]?.id || "",
        price: "",
        description: "",
        imageUrl: "",
        isAvailable: true,
        hasUnlimitedStock: false,
        stock: "30",
        prepMinutes: "10",
        sortOrder: "0",
      });
    }
    setIsModalOpen(true);
  };

  // Handle file upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setErrorMessage(null);

    const data = new FormData();
    data.append("file", file);

    try {
      const res = await fetch("/api/admin/menu/upload-image", {
        method: "POST",
        body: data,
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error?.message || "Gagal mengunggah gambar");
      } else {
        setFormData((prev) => ({ ...prev, imageUrl: json.url }));
      }
    } catch {
      setErrorMessage("Terjadi kesalahan koneksi saat mengunggah gambar.");
    } finally {
      setUploadingImage(false);
    }
  };

  // Save menu form
  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSaving(true);
    setErrorMessage(null);

    const priceNum = parseInt(formData.price, 10);
    if (isNaN(priceNum) || priceNum <= 0) {
      setErrorMessage("Harga harus berupa angka lebih besar dari 0");
      setFormSaving(false);
      return;
    }

    const payload = {
      name: formData.name.trim(),
      categoryId: formData.categoryId,
      price: priceNum,
      description: formData.description.trim() || null,
      imageUrl: formData.imageUrl || null,
      isAvailable: formData.isAvailable,
      stock: formData.hasUnlimitedStock ? null : parseInt(formData.stock, 10) || 0,
      prepMinutes: parseInt(formData.prepMinutes, 10) || 10,
      sortOrder: parseInt(formData.sortOrder, 10) || 0,
    };

    try {
      const url = editingItem
        ? `/api/admin/menu/${editingItem.id}`
        : "/api/admin/menu";
      const method = editingItem ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok) {
        setErrorMessage(resData.error?.message || "Gagal menyimpan menu");
      } else {
        setIsModalOpen(false);
        fetchData();
      }
    } catch {
      setErrorMessage("Terjadi gangguan jaringan saat menyimpan.");
    } finally {
      setFormSaving(false);
    }
  };

  const filteredItems =
    selectedCategory === "all"
      ? items
      : items.filter((i) => i.categoryId === selectedCategory);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <AdminNav />

      <main className="max-w-4xl mx-auto px-4 py-4 space-y-4">
        {/* Top Header & Add Button */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Katalog & Stok Menu
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Atur ketersediaan dan stok harian menu dalam satu ketukan
            </p>
          </div>

          <button
            onClick={() => openModal()}
            className="flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl shadow-sm transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Menu</span>
          </button>
        </div>

        {/* Category Horizontal Filter */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setSelectedCategory("all")}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              selectedCategory === "all"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            Semua ({items.length})
          </button>
          {categories.map((cat) => {
            const count = items.filter((i) => i.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  selectedCategory === cat.id
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>

        {/* Menu Items List */}
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-orange-600" />
            <p className="text-xs">Memuat katalog menu...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
            <p className="text-sm">Tidak ada menu pada kategori ini.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className={`bg-white rounded-2xl p-4 border transition shadow-sm space-y-3 ${
                  !item.isAvailable || (item.stock !== null && item.stock <= 0)
                    ? "border-rose-200 bg-rose-50/20"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <div className="w-16 h-16 rounded-xl bg-orange-50 border border-orange-100 flex-shrink-0 overflow-hidden flex items-center justify-center">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Utensils className="w-6 h-6 text-orange-400" />
                      )}
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 bg-orange-50 px-2 py-0.5 rounded">
                        {item.category?.name}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900 mt-1 leading-snug">
                        {item.name}
                      </h3>
                      <p className="text-xs font-bold text-slate-700 mt-0.5">
                        {formatRupiah(item.price)}
                      </p>
                    </div>
                  </div>

                  {/* Edit / Delete Buttons */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openModal(item)}
                      className="p-1.5 text-slate-400 hover:text-slate-800 transition rounded-lg hover:bg-slate-100"
                      title="Edit Menu"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleArchive(item)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 transition rounded-lg hover:bg-rose-50"
                      title="Arsipkan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Stock & Quick Toggle Controls */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  {/* Stock control */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 font-medium">Stok:</span>
                    {item.stock === null ? (
                      <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded">
                        Tanpa Batas
                      </span>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            handleUpdateStock(item, Math.max(0, (item.stock || 0) - 5))
                          }
                          className="w-6 h-6 rounded bg-slate-100 text-slate-600 font-bold hover:bg-slate-200 flex items-center justify-center text-xs"
                          title="-5 stok"
                        >
                          -5
                        </button>
                        <span
                          className={`font-extrabold px-1.5 ${
                            item.stock === 0 ? "text-rose-600" : "text-slate-800"
                          }`}
                        >
                          {item.stock}
                        </span>
                        <button
                          onClick={() =>
                            handleUpdateStock(item, (item.stock || 0) + 5)
                          }
                          className="w-6 h-6 rounded bg-slate-100 text-slate-600 font-bold hover:bg-slate-200 flex items-center justify-center text-xs"
                          title="+5 stok"
                        >
                          +5
                        </button>
                      </div>
                    )}
                  </div>

                  {/* One-Tap Availability Toggle Button */}
                  <button
                    onClick={() => handleToggleAvailable(item)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                      item.isAvailable
                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                        : "bg-rose-100 text-rose-800 hover:bg-rose-200"
                    }`}
                  >
                    {item.isAvailable ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Tersedia</span>
                      </>
                    ) : (
                      <>
                        <X className="w-3.5 h-3.5" />
                        <span>Habis</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Modal Tambah / Edit Menu */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingItem ? "Ubah Data Menu" : "Tambah Menu Baru"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSaveForm} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Menu *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="Contoh: Sego Bebek Sambal Ijo"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kategori *
                  </label>
                  <select
                    value={formData.categoryId}
                    onChange={(e) =>
                      setFormData({ ...formData, categoryId: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Harga (Rp) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1000"
                    step="500"
                    value={formData.price}
                    onChange={(e) =>
                      setFormData({ ...formData, price: e.target.value })
                    }
                    placeholder="32000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Deskripsi Menu
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Deskripsi singkat kelezatan dan bumbu menu..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              {/* Upload Foto */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Foto Menu
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center flex-shrink-0">
                    {formData.imageUrl ? (
                      <img
                        src={formData.imageUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Utensils className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingImage ? "Mengunggah..." : "Pilih Gambar (Maks 2MB)"}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileUpload}
                        className="hidden"
                        disabled={uploadingImage}
                      />
                    </label>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Format: JPG, PNG, atau WEBP.
                    </p>
                  </div>
                </div>
              </div>

              {/* Stok harian */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Pengaturan Stok
                  </span>
                  <label className="flex items-center gap-2 text-xs cursor-pointer text-slate-600">
                    <input
                      type="checkbox"
                      checked={formData.hasUnlimitedStock}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          hasUnlimitedStock: e.target.checked,
                        })
                      }
                      className="rounded text-orange-600 focus:ring-orange-500"
                    />
                    <span>Tanpa batas stok</span>
                  </label>
                </div>

                {!formData.hasUnlimitedStock && (
                  <div className="pt-1">
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Jumlah Stok Tersedia Hari Ini
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formData.stock}
                      onChange={(e) =>
                        setFormData({ ...formData, stock: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                    />
                  </div>
                )}
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formSaving || uploadingImage}
                  className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  {formSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingItem ? "Simpan Perubahan" : "Tambahkan Menu"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
