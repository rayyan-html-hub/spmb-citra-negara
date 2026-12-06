import { ArrowRight, ChevronDown, GraduationCap } from "lucide-react";
import Link from "next/link";
import type { LandingData } from "@/server/services/landing";
import { MobileMenu } from "./mobile-menu";

const navigation = [
  ["Beranda", "#beranda"],
  ["Tentang", "#tentang"],
  ["Jurusan", "#jurusan"],
  ["Alur", "#alur"],
  ["Jadwal & Biaya", "#jadwal-biaya"],
  ["FAQ", "#faq"],
];

const portals = [
  ["Calon Siswa", "/siswa/login"],
  ["Admin", "/admin/login"],
  ["Kepala Sekolah", "/kepala-sekolah/login"],
];

export function Navbar({ data }: { data: LandingData }) {
  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-white/95 backdrop-blur">
      <div className="relative mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:min-h-20 sm:px-6">
        <Link
          aria-label={`${data.profile.name}, SPMB ${data.academicYear}`}
          className="flex min-w-0 items-center gap-2"
          href="/"
        >
          <GraduationCap
            aria-hidden="true"
            className="shrink-0 text-green"
            size={30}
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold leading-5 text-ink sm:text-base">
              {data.profile.name}
            </span>
            <span className="block text-xs text-muted">
              SPMB {data.academicYear}
            </span>
          </span>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-4 xl:flex"
        >
          {navigation.map(([label, href]) => (
            <a
              className="whitespace-nowrap text-sm font-medium text-muted transition hover:text-green focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-green"
              href={href}
              key={label}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <details className="group relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl px-3 text-sm font-semibold text-ink hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green">
              Masuk
              <ChevronDown
                aria-hidden="true"
                className="transition group-open:rotate-180"
                size={16}
              />
            </summary>
            <div className="absolute right-0 top-full z-10 mt-2 w-52 rounded-xl border border-line bg-white p-2 shadow-lg">
              {portals.map(([label, href]) => (
                <Link
                  className="block rounded-lg px-3 py-2.5 text-sm text-ink hover:bg-light focus-visible:outline-2 focus-visible:outline-green"
                  href={href}
                  key={label}
                >
                  {label}
                </Link>
              ))}
            </div>
          </details>
          {data.wave?.isOpen ? (
            <Link
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-green px-5 text-sm font-semibold text-white transition hover:bg-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
              href="/siswa/login"
            >
              Daftar
              <ArrowRight aria-hidden="true" size={16} />
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-11 cursor-not-allowed items-center rounded-xl bg-line px-5 text-sm font-semibold text-muted"
            >
              Daftar
            </span>
          )}
        </div>
        <MobileMenu data={data} />
      </div>
    </header>
  );
}
