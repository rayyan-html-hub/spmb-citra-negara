import {
  Building2,
  Hotel,
  Laptop,
  Network,
  Palette,
  UsersRound,
} from "lucide-react";
import { SectionHeading } from "./section-heading";

const facilities = [
  { title: "Laboratorium komputer", icon: Laptop },
  { title: "Praktik jaringan", icon: Network },
  { title: "Studio desain", icon: Palette },
  { title: "Simulasi perkantoran", icon: Building2 },
  { title: "Praktik perhotelan", icon: Hotel },
  { title: "Kegiatan & organisasi siswa", icon: UsersRound },
];

export function Facilities() {
  return (
    <section     className="scroll-mt-24 bg-bg px-4 py-16 sm:px-6 sm:py-20" id="fasilitas">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Ruang belajar dan kegiatan untuk mengasah keterampilan melalui pengalaman."
          eyebrow="Belajar dengan praktik"
          title="Fasilitas & kegiatan"
        />
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {facilities.map(({ title, icon: Icon }, index) => (
            <article
              className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
              key={title}
            >
              <div
                aria-label={`Foto placeholder: ${title}`}
                className={`flex h-40 items-center justify-center ${
                  index % 2 === 0
                    ? "bg-gradient-to-br from-light to-emerald-100"
                    : "bg-gradient-to-br from-slate-100 to-green-100"
                }`}
              >
                <span className="flex size-16 items-center justify-center rounded-2xl bg-white/80 text-green shadow-sm">
                  <Icon aria-hidden="true" size={32} />
                </span>
              </div>
              <div className="p-5">
                <h3 className="font-bold text-ink">{title}</h3>
                <p className="mt-2 text-sm text-muted">
                  Foto bersifat placeholder
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
