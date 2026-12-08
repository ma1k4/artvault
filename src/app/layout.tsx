import type { Metadata } from "next";
import { Cormorant_Garamond, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-serif-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "ArtVault — Galería y Tienda de Pinturas Originales",
  description:
    "Curaduría de obras originales sobre lino, papel algodón y técnica mixta. Plataforma full-stack con Next.js, MongoDB Atlas y Supabase.",
  icons: {
    icon: "/artvault-logo.png?v=2",
    shortcut: "/artvault-logo.png?v=2",
    apple: "/artvault-logo.png?v=2",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} ${cormorant.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FAF8F5] text-[#171614] selection:bg-[#8C5828]/15 selection:text-[#171614]">
        {children}
      </body>
    </html>
  );
}
