import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // 1. Admin User
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "adminpassword123";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      name: "Admin Cak Dul",
    },
    create: {
      id: "admin-cak-dul",
      email: adminEmail,
      passwordHash,
      name: "Admin Cak Dul",
    },
  });
  console.log(`Admin user seeded: ${admin.email}`);

  // 2. Categories
  const catMakanan = await prisma.category.upsert({
    where: { id: "cat-makanan" },
    update: { name: "Makanan", sortOrder: 1 },
    create: { id: "cat-makanan", name: "Makanan", sortOrder: 1 },
  });

  const catMinuman = await prisma.category.upsert({
    where: { id: "cat-minuman" },
    update: { name: "Minuman", sortOrder: 2 },
    create: { id: "cat-minuman", name: "Minuman", sortOrder: 2 },
  });

  const catTambahan = await prisma.category.upsert({
    where: { id: "cat-tambahan" },
    update: { name: "Tambahan", sortOrder: 3 },
    create: { id: "cat-tambahan", name: "Tambahan", sortOrder: 3 },
  });

  // 3. Menu Items
  const menuItems = [
    {
      id: "menu-bebek-korek",
      categoryId: catMakanan.id,
      name: "Sego Bebek Sambal Korek (Contoh)",
      description: "Bebek goreng empuk dengan bumbu rempah meresap plus sambal korek pedas nampol khas Cak Dul dan lalapan segar.",
      price: 32000,
      stock: 35,
      prepMinutes: 10,
      sortOrder: 1,
    },
    {
      id: "menu-bebek-bakar",
      categoryId: catMakanan.id,
      name: "Sego Bebek Bakar Madu (Contoh)",
      description: "Bebek bakar bumbu kecap madu gurih manis karamel dengan lalapan segar dan sambal terasi lezat.",
      price: 35000,
      stock: 25,
      prepMinutes: 12,
      sortOrder: 2,
    },
    {
      id: "menu-bebek-kremes",
      categoryId: catMakanan.id,
      name: "Sego Bebek Kremes Gurih (Contoh)",
      description: "Bebek goreng renyah ditaburi kremesan gurih berlimpah, sambal ijo, dan nasi hangat.",
      price: 33000,
      stock: 30,
      prepMinutes: 10,
      sortOrder: 3,
    },
    {
      id: "menu-bebek-hitam",
      categoryId: catMakanan.id,
      name: "Sego Bebek Bumbu Hitam Madura (Contoh)",
      description: "Bebek goreng empuk disiram bumbu hitam rempah pekat khas Madura yang gurih pedas dan wangi aroma daun jeruk.",
      price: 35000,
      stock: 20,
      prepMinutes: 10,
      sortOrder: 4,
    },
    {
      id: "menu-ayam-korek",
      categoryId: catMakanan.id,
      name: "Sego Ayam Goreng Cak Dul (Contoh)",
      description: "Ayam ungkep rempah gurih digoreng renyah dengan sambal korek pedas dan lalapan komplit.",
      price: 26000,
      stock: 30,
      prepMinutes: 10,
      sortOrder: 5,
    },
    {
      id: "menu-ayam-bakar",
      categoryId: catMakanan.id,
      name: "Sego Ayam Bakar Madu (Contoh)",
      description: "Ayam bakar kecap madu empuk gurih dengan aroma bakaran khas dan sambal terasi segar.",
      price: 28000,
      stock: 20,
      prepMinutes: 12,
      sortOrder: 6,
    },
    // Minuman
    {
      id: "menu-es-teh",
      categoryId: catMinuman.id,
      name: "Es Teh Manis Jumbo (Contoh)",
      description: "Es teh manis segar porsi jumbo pelepas dahaga dari racikan teh tubruk pilihan.",
      price: 5000,
      stock: null,
      prepMinutes: 3,
      sortOrder: 7,
    },
    {
      id: "menu-es-jeruk",
      categoryId: catMinuman.id,
      name: "Es Jeruk Peras Segar (Contoh)",
      description: "Perasan jeruk segar asli dengan es batu dingin menyegarkan dan gula murni.",
      price: 8000,
      stock: null,
      prepMinutes: 4,
      sortOrder: 8,
    },
    {
      id: "menu-air-mineral",
      categoryId: catMinuman.id,
      name: "Air Mineral Botol 600ml (Contoh)",
      description: "Air mineral botol dingin berkualitas.",
      price: 4000,
      stock: null,
      prepMinutes: 1,
      sortOrder: 9,
    },
    // Tambahan
    {
      id: "menu-nasi-uduk",
      categoryId: catTambahan.id,
      name: "Nasi Uduk / Gurih Ekstra (Contoh)",
      description: "Satu porsi nasi gurih harum santan dengan taburan bawang merah goreng renyah.",
      price: 6000,
      stock: 50,
      prepMinutes: 2,
      sortOrder: 10,
    },
    {
      id: "menu-sambal-korek",
      categoryId: catTambahan.id,
      name: "Sambal Korek Ekstra (Contoh)",
      description: "Satu mangkuk kecil ekstra sambal korek bawang pedas gurih.",
      price: 4000,
      stock: 40,
      prepMinutes: 2,
      sortOrder: 11,
    },
    {
      id: "menu-bumbu-hitam",
      categoryId: catTambahan.id,
      name: "Bumbu Hitam Ekstra (Contoh)",
      description: "Satu mangkuk kecil ekstra bumbu hitam rempah Madura gurih pekat.",
      price: 5000,
      stock: 30,
      prepMinutes: 2,
      sortOrder: 12,
    },
  ];

  for (const item of menuItems) {
    await prisma.menuItem.upsert({
      where: { id: item.id },
      update: {
        name: item.name,
        description: item.description,
        price: item.price,
        stock: item.stock,
        prepMinutes: item.prepMinutes,
        sortOrder: item.sortOrder,
        categoryId: item.categoryId,
        isAvailable: true,
        isArchived: false,
      },
      create: {
        id: item.id,
        name: item.name,
        description: item.description,
        price: item.price,
        stock: item.stock,
        prepMinutes: item.prepMinutes,
        sortOrder: item.sortOrder,
        categoryId: item.categoryId,
        isAvailable: true,
        isArchived: false,
      },
    });
  }
  console.log(`Menu items seeded: ${menuItems.length} items`);

  // 4. StoreSettings
  const defaultTerms = `1. Pesanan QRIS yang sudah dibayar tidak dapat dibatalkan atau di-refund.
2. Pesanan Tunai wajib diambil dan dibayar langsung di outlet saat pengambilan.
3. Batas toleransi keterlambatan ambil adalah 30 menit setelah status Siap Diambil.
4. Jika ada ketidaksesuaian pesanan karena kelalaian toko, silakan langsung menghubungi nomor WhatsApp resmi kami.`;

  await prisma.storeSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeName: "Sego Bebek Cak Dul",
      address: "Jl. Ngagel Rejo No. 42, Surabaya",
      mapsUrl: "https://maps.google.com/?q=Ngagel+Rejo+Surabaya",
      contactWhatsapp: "6281234567890",
      isOpenManual: true,
      openTime: "09:00",
      closeTime: "20:00",
      slotIntervalMinutes: 15,
      slotCapacity: 5,
      minLeadMinutes: 20,
      lastOrderBeforeClose: 30,
      qrisPayWindowMinutes: 15,
      pickupToleranceMinutes: 30,
      cashEnabled: true,
      cashMaxAmount: 100000,
      cashMaxActivePerPhone: 1,
      cashQuotaPerSlot: 2,
      cashBlockAfterNoShows: 2,
      requireOtpForCash: false,
      termsText: defaultTerms,
    },
  });
  console.log("StoreSettings seeded.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
