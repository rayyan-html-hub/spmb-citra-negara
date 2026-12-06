import {
  ArrowUpRight,
  BadgeCheck,
  BookOpenCheck,
  HeartHandshake,
  UsersRound,
} from "lucide-react";
import type { LandingData } from "@/server/services/landing";
import { SectionHeading } from "./section-heading";

const metricIcons = [BadgeCheck, UsersRound, BookOpenCheck, HeartHandshake];

export function AboutSchool({ data }: { data: LandingData }) {
  return (
    <section     className="scroll-mt-24 bg-white px-4 py-16 sm:px-6 sm:py-20" id="tentang">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Mengenal lingkungan belajar yang menyiapkan siswa untuk terus bertumbuh."
          eyebrow="Tentang sekolah"
          title={`Belajar dan bertumbuh bersama ${data.profile.name}`}
        />
        <div className="mt-9 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <article className="rounded-2xl border border-line bg-bg p-6 sm:p-8">
            <p className="text-sm font-bold uppercase tracking-wide text-green">
              Profil sekolah
            </p>
            <p className="mt-3 text-base leading-7 text-muted">
              {data.profile.description}
            </p>
            <div className="mt-7 rounded-xl border border-line bg-white p-5">
              <p className="text-sm font-bold text-dark">Visi</p>
              <p className="mt-2 text-sm leading-6 text-ink">
                {data.profile.vision}
              </p>
            </div>
          </article>
          <article className="rounded-2xl bg-light p-6 sm:p-8">
            <p className="text-sm font-bold uppercase tracking-wide text-dark">
              Misi kami
            </p>
            <ol className="mt-4 space-y-3">
              {data.profile.missions.map((mission, index) => (
                <li
                  className="flex items-start gap-3"
                  key={`${index}-${mission}`}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-green">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <p className="pt-1 text-sm leading-6 text-ink">{mission}</p>
                </li>
              ))}
            </ol>
          </article>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {data.profile.metrics.map((metric, index) => {
            const Icon = metricIcons[index] ?? BadgeCheck;
            return (
              <article
                className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6"
                key={metric.label}
              >
                <Icon aria-hidden="true" className="text-green" size={22} />
                <p className="mt-4 text-2xl font-bold text-ink">
                  {metric.value}
                </p>
                <p className="mt-1 text-sm text-muted">{metric.label}</p>
              </article>
            );
          })}
        </div>
        {data.profile.hasPlaceholderMetrics && (
          <p className="mt-3 text-sm text-muted">
            Data angka sekolah masih placeholder dan menunggu data resmi.
          </p>
        )}

        <div className="mt-10 rounded-2xl bg-bg p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div>
              <p className="text-xl font-bold text-ink sm:text-2xl">
                Tumbuh bersama nilai yang kuat
              </p>
              <p className="mt-2 text-sm text-muted">
                Nilai yang menjadi bagian dari setiap proses belajar.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.profile.values.map((value) => (
                <span
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-dark"
                  key={value}
                >
                  <ArrowUpRight
                    aria-hidden="true"
                    className="text-green"
                    size={15}
                  />
                  {value}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
