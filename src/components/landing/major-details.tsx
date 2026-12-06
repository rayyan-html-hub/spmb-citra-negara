"use client";

import {
  ArrowRight,
  BookOpen,
  Check,
  Laptop,
  Lightbulb,
  BriefcaseBusiness,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { KeyboardEvent } from "react";
import type { LandingData } from "@/server/services/landing";
import { MajorIcon } from "./major-icons";
import { SectionHeading } from "./section-heading";

function ListPanel({
  title,
  icon: Icon,
  items,
}: {
  title: string;
  icon: typeof BookOpen;
  items: string[];
}) {
  return (
    <div className="rounded-xl border border-line bg-white p-5">
      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
        <Icon aria-hidden="true" className="text-green" size={18} />
        {title}
      </h3>
      <ul className="mt-3 space-y-2">
        {items.length > 0 ? (
          items.map((item) => (
            <li
              className="flex items-start gap-2 text-sm leading-5 text-muted"
              key={item}
            >
              <Check
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-green"
                size={15}
              />
              {item}
            </li>
          ))
        ) : (
          <li className="text-sm text-muted">Informasi akan diperbarui.</li>
        )}
      </ul>
    </div>
  );
}

export function MajorDetails({ data }: { data: LandingData }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requestedCode = searchParams.get("jurusan")?.toUpperCase();
  const selected =
    data.majors.find((major) => major.code === requestedCode) ?? data.majors[0];

  function chooseMajor(code: string) {
    router.replace(
      `${pathname}?jurusan=${encodeURIComponent(code)}#detail-jurusan`,
      { scroll: false },
    );
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const currentIndex = data.majors.findIndex(
      (major) => major.code === selected?.code,
    );
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight")
      nextIndex = (currentIndex + 1) % data.majors.length;
    else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + data.majors.length) % data.majors.length;
    } else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = data.majors.length - 1;
    else return;
    event.preventDefault();
    const next = data.majors[nextIndex];
    if (next) {
      chooseMajor(next.code);
      document.getElementById(`major-tab-${next.code}`)?.focus();
    }
  }

  return (
    <section
      className="scroll-mt-24 bg-white px-4 py-16 sm:px-6 sm:py-20"
      id="detail-jurusan"
    >
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Kenali pembelajaran, keterampilan, dan pilihan karier di setiap program keahlian."
          eyebrow="Jelajahi lebih dalam"
          title="Belajar apa, jadi apa?"
        />
        {data.majors.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-line bg-bg p-6 text-sm text-muted">
            Detail program keahlian akan segera diperbarui.
          </p>
        ) : (
          <>
            <div
              aria-label="Pilih program keahlian"
              className="mt-7 flex gap-2 overflow-x-auto pb-2"
              role="tablist"
            >
              {data.majors.map((major) => {
                const active = selected?.code === major.code;
                return (
                  <button
                    aria-controls="major-panel"
                    aria-selected={active}
                    className={`min-h-11 shrink-0 rounded-xl border px-5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green ${
                      active
                        ? "border-green bg-green text-white"
                        : "border-line bg-white text-muted hover:bg-light hover:text-dark"
                    }`}
                    id={`major-tab-${major.code}`}
                    key={major.code}
                    onClick={() => chooseMajor(major.code)}
                    onKeyDown={handleTabKeyDown}
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    type="button"
                  >
                    {major.code}
                  </button>
                );
              })}
            </div>
            {selected && (
              <article
                aria-labelledby={`major-tab-${selected.code}`}
                className="mt-3 rounded-2xl border border-line bg-bg p-4 sm:p-7"
                id="major-panel"
                role="tabpanel"
                tabIndex={0}
              >
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-light text-green">
                      <MajorIcon icon={selected.icon} size={24} />
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-green">
                        {selected.code} · Kuota {selected.quota} kursi
                      </p>
                      <h3 className="mt-1 text-xl font-bold text-ink sm:text-2xl">
                        {selected.name}
                      </h3>
                      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
                        {selected.shortDescription}
                      </p>
                    </div>
                  </div>
                  {data.wave?.isOpen ? (
                    <Link
                      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-green px-5 text-sm font-semibold text-white transition hover:bg-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
                      href={`/siswa/login?jurusan=${encodeURIComponent(selected.code)}`}
                    >
                      Daftar ke jurusan ini
                      <ArrowRight aria-hidden="true" size={16} />
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      className="inline-flex min-h-11 shrink-0 cursor-not-allowed items-center justify-center rounded-xl bg-line px-5 text-sm font-semibold text-muted"
                    >
                      Pendaftaran belum dibuka
                    </span>
                  )}
                </div>
                <div className="mt-6 grid gap-3 md:grid-cols-2">
                  <ListPanel
                    icon={BookOpen}
                    items={selected.learnings}
                    title="Yang dipelajari"
                  />
                  <ListPanel
                    icon={BookOpen}
                    items={selected.coreSubjects}
                    title="Mata pelajaran inti"
                  />
                  <div className="rounded-xl border border-line bg-white p-5">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <Lightbulb
                        aria-hidden="true"
                        className="text-green"
                        size={18}
                      />
                      Keterampilan
                    </h4>
                    <p className="mt-3 text-sm leading-6 text-muted">
                      {selected.skills || "Informasi akan diperbarui."}
                    </p>
                  </div>
                  <ListPanel
                    icon={BriefcaseBusiness}
                    items={selected.careerProspects}
                    title="Prospek karier"
                  />
                  <div className="rounded-xl border border-line bg-white p-5 md:col-span-2">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <Laptop
                        aria-hidden="true"
                        className="text-green"
                        size={18}
                      />
                      Fasilitas lab
                    </h4>
                    <p className="mt-3 text-sm leading-6 text-muted">
                      {selected.facilities || "Informasi akan diperbarui."}
                    </p>
                  </div>
                </div>
              </article>
            )}
          </>
        )}
      </div>
    </section>
  );
}
