import {
  Banknote,
  CalendarCheck,
  CalendarDays,
  CircleDollarSign,
  ClipboardCheck,
} from "lucide-react";
import type { LandingData } from "@/server/services/landing";
import { formatRupiah } from "@/server/services/payment-rules";
import { SectionHeading } from "./section-heading";

export function ScheduleFees({ data }: { data: LandingData }) {
  const stages = [
    {
      title: "Pendaftaran",
      date: data.wave
        ? `${data.wave.startsAt} – ${data.wave.endsAt}`
        : "Jadwal akan diumumkan",
      icon: CalendarDays,
    },
    { title: "Tes TKA", date: data.schedule.tka, icon: ClipboardCheck },
    {
      title: "Pengumuman hasil",
      date: data.schedule.results,
      icon: CalendarCheck,
    },
    {
      title: "Daftar ulang",
      date: data.schedule.reenrollment,
      icon: CircleDollarSign,
    },
  ];

  return (
    <section     className="scroll-mt-24 bg-white px-4 py-16 sm:px-6 sm:py-20" id="jadwal-biaya">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Periksa jadwal setiap tahap dan rincian biaya sebelum memulai pendaftaran."
          eyebrow="Informasi penting"
          title="Jadwal & biaya"
        />
        <div className="mt-9 grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-wide text-green">
                  Jadwal pendaftaran
                </p>
                <h3 className="mt-2 text-xl font-bold text-ink">
                  {data.wave?.name ?? "Gelombang 1"} · {data.academicYear}
                </h3>
              </div>
              <span className="rounded-full bg-light px-3 py-1 text-xs font-bold text-dark">
                {data.wave?.isOpen ? "Dibuka" : "Belum dibuka"}
              </span>
            </div>
            <ol className="mt-6 space-y-4">
              {stages.map(({ title, date, icon: Icon }, index) => (
                <li className="flex items-start gap-3" key={title}>
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-bg text-green">
                    <Icon aria-hidden="true" size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-muted">
                      TAHAP {String(index + 1).padStart(2, "0")}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      {title}
                    </p>
                    <p className="mt-1 text-sm leading-5 text-muted">{date}</p>
                  </div>
                </li>
              ))}
            </ol>
          </article>

          <article className="rounded-2xl border border-line bg-bg p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-light text-green">
                <Banknote aria-hidden="true" size={23} />
              </span>
              <div>
                <p className="text-sm font-bold uppercase tracking-wide text-green">
                  Rincian biaya
                </p>
                <h3 className="mt-1 text-xl font-bold text-ink">
                  Biaya pendaftaran
                </h3>
              </div>
            </div>
            <dl className="mt-6 divide-y divide-line rounded-xl border border-line bg-white px-4">
              <div className="flex items-center justify-between gap-4 py-4 text-sm">
                <dt className="text-muted">Pendaftaran</dt>
                <dd className="font-semibold text-ink">
                  {formatRupiah(data.fees.registrationFee)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-4 text-sm">
                <dt className="text-muted">Tes TKA</dt>
                <dd className="font-semibold text-ink">
                  {formatRupiah(data.fees.testFee)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-4 text-sm">
                <dt className="text-muted">Administrasi</dt>
                <dd className="font-semibold text-ink">
                  {formatRupiah(data.fees.serviceFee)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="font-bold text-ink">Total</dt>
                <dd className="text-lg font-bold text-green">
                  {formatRupiah(data.fees.total)}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-5 text-muted">
              Rincian biaya dapat berubah mengikuti kebijakan yang berlaku.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
