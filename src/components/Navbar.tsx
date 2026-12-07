"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, ShoppingBag, Sparkles } from "lucide-react";

interface NavbarProps {
  bagCount?: number;
  onOpenBag?: () => void;
}

export function Navbar({ bagCount = 0, onOpenBag }: NavbarProps) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E0D8] bg-[#FAF8F5]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-[#171614] bg-[#171614] text-[#FAF8F5] transition-colors group-hover:bg-[#8C5828] group-hover:border-[#8C5828]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <span className="font-display text-2xl font-semibold tracking-tight text-[#171614]">
              ArtVault
            </span>
            <span className="ml-2 hidden text-[11px] uppercase tracking-[0.2em] text-[#6E6A63] sm:inline">
              Fine Art Gallery
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/"
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              !isAdmin
                ? "bg-[#171614] text-[#FAF8F5]"
                : "text-[#57534E] hover:bg-[#EFECE6] hover:text-[#171614]"
            }`}
          >
            Galería
          </Link>
          <Link
            href="/admin"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isAdmin
                ? "bg-[#171614] text-[#FAF8F5]"
                : "text-[#57534E] hover:bg-[#EFECE6] hover:text-[#171614]"
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Panel Admin</span>
          </Link>

          {onOpenBag && (
            <button
              type="button"
              onClick={onOpenBag}
              className="relative inline-flex items-center gap-2 rounded-full border border-[#D8D1C7] bg-white px-3.5 py-1.5 text-sm font-medium text-[#171614] transition-colors hover:border-[#8C5828] hover:text-[#8C5828]"
              aria-label="Abrir selección de obras"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Selección</span>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#8C5828] px-1.5 font-mono text-[11px] font-semibold text-white">
                {bagCount}
              </span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
