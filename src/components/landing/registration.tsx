import {
  BadgeCheck,
  ClipboardList,
  CreditCard,
  FileCheck2,
  FileText,
  GraduationCap,
  UserRoundPlus,
} from "lucide-react";
import type { LandingData } from "@/server/services/landing";
import { ApplyButton } from "./hero";
import { SectionHeading } from "./section-heading";

const steps = [
  { title: "Buat akun & isi formulir", icon: UserRoundPlus },
  { title: "Unggah berkas", icon: FileText },
  { title: "Lakukan pembayaran", icon: CreditCard },
  { title: "Ikuti tes TKA", icon: ClipboardList },
  { title: "Cek hasil seleksi", icon: BadgeCheck },
  { title: "Daftar ulang", icon: GraduationCap },
];

const documents = [
  "Kartu Keluarga",
  "Akta kelahiran",
  "Ijazah atau Surat Keterangan Lulus",
  "Rapor sekolah",
  "Pas foto ukuran 3×4",
];

export function RegistrationFlow() {
  return (
    <section     className="scroll-mt-24 bg-white px-4 py-16 sm:px-6 sm:py-20" id="alur">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Ikuti setiap tahap secara berurutan. Kamu dapat memantau progres melalui akun siswa."
          eyebrow="Proses pendaftaran"
          title="Alur pendaftaran dalam 6 langkah"
        />
        <ol className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map(({ title, icon: Icon }, index) => (
            <li
              className="flex min-h-28 items-start gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"
              key={title}
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-light text-green">
                <Icon aria-hidden="true" size={22} />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-green">
                  Langkah {String(index + 1).padStart(2, "0")}
                </p>
                <p className="mt-2 font-semibold leading-5 text-ink">{title}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Requirements({ data }: { data: LandingData }) {
  return (
    <section     className="scroll-mt-24 bg-bg px-4 py-16 sm:px-6 sm:py-20" id="persyaratan">
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1fr_0.85fr] lg:items-center">
        <div>
          <SectionHeading
            description="Siapkan dokumen sebelum mengisi formulir agar proses pendaftaran berjalan lancar."
            eyebrow="Syarat & dokumen"
            title="Dokumen yang perlu disiapkan"
          />
          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {documents.map((document) => (
              <li
                className="flex items-center gap-3 rounded-xl border border-line bg-white p-4 text-sm font-medium text-ink"
                key={document}
              >
                <FileCheck2
                  aria-hidden="true"
                  className="shrink-0 text-green"
                  size={19}
                />
                {document}
              </li>
            ))}
          </ul>
        </div>
        <aside className="rounded-2xl bg-light p-6 sm:p-8">
          <span className="flex size-12 items-center justify-center rounded-xl bg-white text-green">
            <BadgeCheck aria-hidden="true" size={25} />
          </span>
          <h3 className="mt-5 text-2xl font-bold leading-tight text-dark">
            Berkas jelas, proses lebih mudah
          </h3>
          <p className="mt-3 text-sm leading-6 text-dark/85">
            Pastikan informasi pada dokumen dapat dibaca dan sesuai dengan data
            yang kamu masukkan.
          </p>
          <div className="mt-6">
            <ApplyButton data={data} />
          </div>
        </aside>
      </div>
    </section>
  );
}
