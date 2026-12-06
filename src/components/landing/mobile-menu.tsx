"use client";

import { ArrowRight, GraduationCap, Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { LandingData } from "@/server/services/landing";

const portals = [
  {
    name: "Calon Siswa",
    description: "Daftar & pantau prosesmu",
    href: "/siswa/login",
  },
  {
    name: "Admin",
    description: "Kelola penerimaan siswa",
    href: "/admin/login",
  },
  {
    name: "Kepala Sekolah",
    description: "Pantau hasil & laporan",
    href: "/kepala-sekolah/login",
  },
];

const navigation = [
  ["Beranda", "#beranda"],
  ["Tentang", "#tentang"],
  ["Jurusan", "#jurusan"],
  ["Alur", "#alur"],
  ["Jadwal & Biaya", "#jadwal-biaya"],
  ["FAQ", "#faq"],
];

export function MobileMenu({ data }: { data: LandingData }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="lg:hidden">
      <button
        aria-controls="mobile-menu-panel"
        aria-expanded={open}
        aria-label={open ? "Tutup menu" : "Buka menu"}
        className="inline-flex size-11 items-center justify-center rounded-xl text-ink transition hover:bg-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {open ? (
          <X aria-hidden="true" size={22} />
        ) : (
          <Menu aria-hidden="true" size={22} />
        )}
      </button>
      {open && (
        <div
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-white px-4 pb-6 pt-5 shadow-xl sm:px-6"
          id="mobile-menu-panel"
        >
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
            Masuk ke portal
          </h2>
          <div className="mt-3 grid gap-2">
            {portals.map((portal) => (
              <Link
                className="flex items-center justify-between gap-3 rounded-xl border border-line p-3 transition hover:border-green hover:bg-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
                href={portal.href}
                key={portal.name}
                onClick={() => setOpen(false)}
              >
                <span>
                  <span className="block font-semibold text-ink">
                    {portal.name}
                  </span>
                  <span className="mt-1 block text-sm text-muted">
                    {portal.description}
                  </span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="shrink-0 text-green"
                  size={18}
                />
              </Link>
            ))}
          </div>
          <h2 className="mt-6 text-sm font-bold uppercase tracking-wide text-muted">
            Jelajahi
          </h2>
          <nav
            aria-label="Navigasi utama"
            className="mt-2 grid grid-cols-2 gap-1"
          >
            {navigation.map(([label, href]) => (
              <a
                className="rounded-lg px-3 py-3 text-sm font-medium text-ink transition hover:bg-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
                href={href}
                key={label}
                onClick={() => setOpen(false)}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="mt-4">
            {data.wave?.isOpen ? (
              <Link
                className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-green px-4 text-sm font-semibold text-white hover:bg-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
                href="/siswa/login"
                onClick={() => setOpen(false)}
              >
                Daftar
                <GraduationCap aria-hidden="true" size={18} />
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="flex min-h-11 items-center justify-center rounded-xl bg-line px-4 text-sm font-semibold text-muted"
              >
                Pendaftaran belum dibuka
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
