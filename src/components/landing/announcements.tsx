import { ArrowUpRight, BellRing } from "lucide-react";
import Link from "next/link";
import type { LandingData } from "@/server/services/landing";
import { SectionHeading } from "./section-heading";

function announcementDate(value: Date | null) {
  if (!value) return "Tanggal belum tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(value);
}

export function Announcements({ data }: { data: LandingData }) {
  return (
    <section     className="scroll-mt-24 bg-white px-4 py-16 sm:px-6 sm:py-20" id="pengumuman">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Informasi terbaru seputar penerimaan murid baru."
          eyebrow="Informasi sekolah"
          title="Pengumuman terbaru"
        />
        {data.announcements.length > 0 ? (
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            {data.announcements.map((announcement) => (
              <article
                className="flex flex-col rounded-2xl border border-line bg-white p-5 shadow-sm"
                key={announcement.id}
              >
                <div className="flex items-center gap-2 text-xs font-medium text-muted">
                  <BellRing
                    aria-hidden="true"
                    className="text-green"
                    size={16}
                  />
                  <time dateTime={announcement.publishedAt?.toISOString()}>
                    {announcementDate(announcement.publishedAt)}
                  </time>
                </div>
                <h3 className="mt-4 text-lg font-bold leading-6 text-ink">
                  {announcement.title}
                </h3>
                <p className="mt-2 line-clamp-4 flex-1 text-sm leading-6 text-muted">
                  {announcement.body}
                </p>
                <Link
                  className="mt-5 inline-flex min-h-9 items-center gap-2 self-start text-sm font-semibold text-green hover:text-dark focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
                  href={`/siswa/login?pengumuman=${encodeURIComponent(announcement.id)}`}
                >
                  Baca selengkapnya
                  <ArrowUpRight aria-hidden="true" size={16} />
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-8 rounded-2xl border border-line bg-bg p-6 text-sm text-muted">
            Belum ada pengumuman yang diterbitkan.
          </p>
        )}
      </div>
    </section>
  );
}
