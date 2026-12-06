"use client";

import {
  Bell,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileBarChart,
  FileCheck2,
  Folder,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Megaphone,
  Settings,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Footer } from "@/components/layout/footer";
import { academicYear, year } from "@/config/site";
import { PageHeader } from "@/components/ui/page-header";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const adminNavigation = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Pendaftaran Siswa", href: "/admin/pendaftaran", icon: UsersRound },
  {
    label: "Verifikasi Berkas",
    href: "/admin/verifikasi-berkas",
    icon: FileCheck2,
  },
  { label: "Bank Soal TKA", href: "/admin/bank-soal", icon: Folder },
  { label: "Manajemen Tes", href: "/admin/manajemen-tes", icon: ClipboardList },
  {
    label: "Kelayakan TKA",
    href: "/admin/kelayakan-tka",
    icon: ClipboardCheck,
  },
  { label: "Seleksi Siswa", href: "/admin/seleksi", icon: GraduationCap },
  { label: "Pengumuman", href: "/admin/pengumuman", icon: Megaphone },
  { label: "Laporan & Analitik", href: "/admin/laporan", icon: FileBarChart },
  { label: "Pembayaran", href: "/admin/pembayaran", icon: CreditCard },
  { label: "Pengaturan SPMB", href: "/admin/pengaturan", icon: Settings },
];

function getCurrentPage(pathname: string) {
  return (
    adminNavigation.find(
      (item) => item.href === pathname || pathname.startsWith(`${item.href}/`),
    ) ?? adminNavigation[0]
  );
}

function AdminSidebar({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="admin-sidebar-frame flex h-full min-h-0 flex-col bg-side px-4 py-4 text-white">
      <Link
        className="mb-8 inline-flex shrink-0 items-center gap-3"
        href="/admin/dashboard"
        onClick={onNavigate}
      >
        <GraduationCap aria-hidden="true" size={30} />
        <span>
          <span className="block text-xl font-semibold leading-6">
            Citra Negara
          </span>
          <span className="text-sidebar-caption mt-1 block tracking-wide">
            PORTAL SPMB
          </span>
        </span>
      </Link>
      <p className="text-sidebar-caption mb-5 shrink-0 font-semibold">
        PENGELOLAAN SPMB
      </p>
      <nav
        aria-label="Navigasi Admin"
        className="admin-sidebar-menu-scroll min-h-0 flex-1 space-y-1"
      >
        {adminNavigation.map(({ label, href, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <Link
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex h-9 shrink-0 items-center gap-3 whitespace-nowrap rounded-full px-3 text-sm font-medium transition",
                isActive ? "bg-white text-ink" : "text-white hover:bg-white/10",
              )}
              href={href}
              key={href}
              onClick={onNavigate}
            >
              <Icon aria-hidden="true" className="shrink-0" size={18} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="text-sidebar-card mt-6 shrink-0 rounded-2xl bg-[#333333] p-4">
        <p className="font-semibold">Panitia SPMB</p>
        <p className="mt-3">Akses pengelolaan</p>
        <AdminSignOutButton />
      </div>
    </div>
  );
}

function AdminSignOutButton() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");

  async function signOut() {
    setErrorMessage("");
    const result = await authClient.signOut();

    if (result.error) {
      setErrorMessage("Tidak dapat keluar. Coba lagi.");
      return;
    }

    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <>
      <button
        className="mt-3 inline-flex items-center gap-2"
        onClick={signOut}
        type="button"
      >
        Keluar dari akun <LogOut aria-hidden="true" size={14} />
      </button>
      {errorMessage && (
        <p className="mt-2 text-xs text-white" role="alert">
          {errorMessage}
        </p>
      )}
    </>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<>{children}</>}>
      <AdminShellContent>{children}</AdminShellContent>
    </Suspense>
  );
}

function AdminShellContent({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const currentPage = getCurrentPage(pathname);
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (
    pathname === "/admin/login" ||
    pathname === "/admin/verifikasi-otp" ||
    pathname === "/admin/ganti-sandi"
  ) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-bg lg:pl-[248px]">
      <aside className="admin-sidebar-viewport fixed left-0 top-0 z-30 hidden w-[248px] shrink-0 lg:block">
        <AdminSidebar pathname={pathname} />
      </aside>
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Tutup menu"
            className="absolute inset-0 bg-ink/40"
            onClick={() => setDrawerOpen(false)}
            type="button"
          />
          <aside className="admin-sidebar-viewport relative w-[min(300px,85vw)]">
            <button
              aria-label="Tutup menu"
              className="absolute right-3 top-3 z-10 rounded-full p-2 text-white hover:bg-white/10"
              onClick={() => setDrawerOpen(false)}
              type="button"
            >
              <X aria-hidden="true" size={20} />
            </button>
            <AdminSidebar
              onNavigate={() => setDrawerOpen(false)}
              pathname={pathname}
            />
          </aside>
        </div>
      )}
      <div className="flex min-h-screen flex-col">
        <header className="flex min-h-[100px] flex-col justify-center gap-3 bg-white px-5 py-5 sm:h-[100px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-label="Buka menu"
              className="rounded-lg p-2 text-ink hover:bg-bg lg:hidden"
              onClick={() => setDrawerOpen(true)}
              type="button"
            >
              <Menu aria-hidden="true" size={22} />
            </button>
            <div>
              <p className="text-topbar-title font-bold text-ink">
                {currentPage.label}
              </p>
              <p className="text-topbar-meta mt-1 text-muted">
                Tahun Ajaran {academicYear} · Gelombang 1
              </p>
            </div>
          </div>
          <div className="text-topbar-meta flex shrink-0 items-center gap-2 self-end whitespace-nowrap text-dark sm:gap-4">
            <Bell aria-hidden="true" size={20} />
            <p>3 notifikasi · Admin SPMB</p>
          </div>
        </header>
        <main className="flex-1 px-5 py-7 sm:px-8 sm:py-8 lg:px-8 min-[1601px]:px-0">
          <div className="mx-auto w-full min-[1601px]:max-w-[1200px]">
            <nav
              aria-label="Breadcrumb"
              className="text-breadcrumb mb-7 flex gap-3 text-muted"
            >
              <span>Portal Admin</span>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{currentPage.label}</span>
            </nav>
            {children}
          </div>
        </main>
        <Footer />
      </div>
    </div>
  );
}

export function AdminPageHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  if (title === "Dashboard") {
    return (
      <PageHeader
        description={`Pantau pendaftaran Gelombang 1 · Snapshot operasional 16 Januari ${year}, 10.30 WIB`}
        title="Penerimaan tertata, pelayanan prima."
      />
    );
  }

  return <PageHeader title={title} description={description} />;
}
