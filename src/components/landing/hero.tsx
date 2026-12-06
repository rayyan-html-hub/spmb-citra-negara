import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import type { LandingData } from "@/server/services/landing";

function ApplyButton({ data }: { data: LandingData }) {
  if (!data.wave?.isOpen) {
    return (
      <span
        aria-disabled="true"
        className="inline-flex min-h-12 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-line px-6 text-sm font-semibold text-muted"
      >
        Pendaftaran belum dibuka
      </span>
    );
  }
  return (
    <Link
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-green px-6 text-sm font-semibold text-white transition hover:bg-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
      href="/siswa/login"
    >
      Daftar sekarang
      <ArrowRight aria-hidden="true" size={17} />
    </Link>
  );
}

export { ApplyButton };

export function Hero({ data }: { data: LandingData }) {
  const wave = data.wave;
  const isOpen = Boolean(wave?.isOpen);

  return (
    <section
      className="scroll-mt-24 overflow-hidden bg-green-50 px-4 py-10 sm:px-6 sm:py-16 lg:py-20"
      id="beranda"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-[1.12fr_0.88fr] lg:gap-16">
        <div>
          <p className="inline-flex min-h-9 items-center gap-2 rounded-full bg-light px-4 text-xs font-bold uppercase tracking-wide text-dark">
            <GraduationCap aria-hidden="true" size={16} />
            SPMB {data.academicYear} ·{" "}
            {isOpen
              ? `${wave?.name ?? "Gelombang 1"} dibuka`
              : "Pendaftaran belum dibuka"}
          </p>
          <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            Masa depan hebat, dimulai dari sini.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg">
            Jadi bagian dari {data.profile.name}. Kembangkan potensi, bangun
            keterampilan, dan siapkan langkahmu menuju dunia kerja.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <ApplyButton data={data} />
            <a
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-6 text-sm font-semibold text-dark transition hover:bg-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
              href="#alur"
            >
              Lihat alur pendaftaran
              <ChevronRight aria-hidden="true" size={17} />
            </a>
          </div>
          <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            <div>
              <p className="text-2xl font-bold text-dark sm:text-3xl">
                {data.majors.length}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">
                Program keahlian
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-dark sm:text-3xl">
                {data.profile.accreditation}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">
                Terakreditasi
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-dark sm:text-3xl">100%</p>
              <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">
                Siap berkembang
              </p>
            </div>
          </div>
        </div>

        <aside className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-8">
          <div className="flex items-center gap-3 text-dark">
            <ShieldCheck
              aria-hidden="true"
              className="shrink-0 text-green"
              size={28}
            />
            <p className="text-xs font-bold uppercase tracking-wide">
              Satu langkah lebih dekat
            </p>
          </div>
          <h2 className="mt-5 text-2xl font-bold leading-tight text-ink sm:text-3xl">
            Satu langkah lebih dekat ke masa depanmu
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Pendaftaran mudah, transparan, dan bisa dilakukan dari mana saja.
          </p>
          <ul className="mt-5 space-y-3">
            {[
              "Buat akun & lengkapi formulir",
              "Unggah berkas persyaratan",
              "Ikuti tes & lihat hasil seleksi",
            ].map((item) => (
              <li
                className="flex items-start gap-3 text-sm font-medium text-ink"
                key={item}
              >
                <Check
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-green"
                  size={18}
                  strokeWidth={3}
                />
                {item}
              </li>
            ))}
          </ul>
          <div className="mt-6 rounded-xl bg-light p-4 text-dark">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
              <CalendarDays aria-hidden="true" size={15} />
              {wave?.name ?? "Gelombang 1"}
            </p>
            {wave ? (
              <p className="mt-2 text-sm font-semibold sm:text-base">
                {wave.startsAt} – {wave.endsAt}
              </p>
            ) : (
              <p className="mt-2 text-sm font-semibold">
                Jadwal pendaftaran akan diumumkan.
              </p>
            )}
            <p className="mt-2 text-xs">
              {isOpen
                ? "Pendaftaran sedang dibuka"
                : "Pendaftaran belum dibuka"}
            </p>
          </div>
          <a
            className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-green hover:text-dark"
            href="#jadwal-biaya"
          >
            Lihat jadwal lengkap
            <ArrowRight aria-hidden="true" size={16} />
          </a>
        </aside>
      </div>
    </section>
  );
}
