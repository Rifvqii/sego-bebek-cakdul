import type { Metadata, Viewport } from "next";
import { CartProvider } from "@/context/CartContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sego Bebek Cak Dul - Pemesanan Online & Takeaway",
  description: "Pesan menu favorit bebek dan ayam Cak Dul secara online, pilih slot waktu ambil, dan nikmati kelezatannya tanpa antre.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-orange-100 selection:text-orange-900 pb-16">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
