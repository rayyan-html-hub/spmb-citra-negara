import { ArrowRight, UsersRound } from "lucide-react";
import Link from "next/link";
import type { LandingData } from "@/server/services/landing";
import { MajorIcon } from "./major-icons";
import { SectionHeading } from "./section-heading";

export function MajorsGrid({ data }: { data: LandingData }) {
  return (
    <section     className="scroll-mt-24 bg-bg px-4 py-16 sm:px-6 sm:py-20" id="jurusan">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Pilih bidang yang sesuai dengan minatmu dan temukan ruang untuk mengembangkan kemampuan."
          eyebrow="Program keahlian"
          title="Temukan jurusan yang cocok untukmu"
        />
        {data.majors.length > 0 ? (
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.majors.map((major) => (
              <article
                className="flex h-full flex-col rounded-2xl border border-line bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6"
                key={major.code}
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="flex size-12 items-center justify-center rounded-xl bg-light text-green">
                    <MajorIcon icon={major.icon} size={24} />
                  </span>
                  <span className="rounded-full bg-bg px-3 py-1 text-xs font-bold tracking-wide text-dark">
                    {major.code}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold leading-6 text-ink">
                  {major.name}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted">
                  {major.shortDescription}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-muted">
                    <UsersRound
                      aria-hidden="true"
                      className="text-green"
                      size={16}
                    />
                    Kuota {major.quota} kursi
                  </span>
                  <Link
                    className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-green hover:text-dark focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
                    href={`/?jurusan=${encodeURIComponent(major.code)}#detail-jurusan`}
                  >
                    Lihat detail
                    <ArrowRight aria-hidden="true" size={15} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-8 rounded-2xl border border-line bg-white p-6 text-sm text-muted">
            Informasi program keahlian akan segera diperbarui.
          </p>
        )}
      </div>
    </section>
  );
}
