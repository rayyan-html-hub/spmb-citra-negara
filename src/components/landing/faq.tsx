"use client";

import { ChevronDown, CircleHelp } from "lucide-react";
import { useState } from "react";
import type { LandingData } from "@/server/services/landing";
import { formatRupiah } from "@/server/services/payment-rules";

export function FAQ({ data }: { data: LandingData }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const waveDates = data.wave
    ? `${data.wave.startsAt} – ${data.wave.endsAt}`
    : "Jadwal akan diumumkan";
  const questions = [
    {
      question: "Siapa yang dapat mendaftar?",
      answer:
        "Calon murid lulusan SMP atau sederajat yang memenuhi persyaratan pendaftaran dapat membuat akun dan mengisi formulir SPMB.",
    },
    {
      question: "Kapan pendaftaran Gelombang 1 dibuka?",
      answer: data.wave
        ? `${data.wave.name} berlangsung ${waveDates}. Status saat ini: ${data.wave.isOpen ? "pendaftaran dibuka" : "pendaftaran belum dibuka"}.`
        : "Pendaftaran belum dibuka. Jadwal akan diumumkan melalui kanal resmi sekolah.",
    },
    {
      question: "Bagaimana cara membuat akun dan mendaftar?",
      answer:
        "Pilih menu Daftar atau masuk ke portal calon siswa, buat akun, lalu lengkapi formulir dan ikuti tahapan yang tersedia.",
    },
    {
      question: "Dokumen apa saja yang perlu disiapkan?",
      answer:
        "Siapkan Kartu Keluarga, akta kelahiran, ijazah atau Surat Keterangan Lulus, rapor sekolah, dan pas foto ukuran 3×4.",
    },
    {
      question: "Berapa total biaya pendaftaran?",
      answer: `Total biaya saat ini ${formatRupiah(data.fees.total)}. Rinciannya dapat dilihat pada bagian Jadwal & Biaya.`,
    },
    {
      question: "Bagaimana pelaksanaan tes TKA?",
      answer: `Tes TKA terdiri dari empat mata uji. Ikuti tes sesuai jadwal yang tercantum di akun dan pengumuman sekolah: ${data.schedule.tka}.`,
    },
    {
      question: "Bagaimana cara melihat hasil seleksi?",
      answer: `Hasil seleksi dapat dilihat melalui akun calon siswa setelah diumumkan. Jadwal pengumuman: ${data.schedule.results}.`,
    },
    {
      question: "Bagaimana jika saya mengalami kendala?",
      answer: `Hubungi panitia melalui ${data.profile.telephone} atau ${data.profile.email} pada jam layanan ${data.profile.serviceHours}.`,
    },
  ];

  return (
    <section     className="scroll-mt-24 bg-bg px-4 py-16 sm:px-6 sm:py-20" id="faq">
      <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.7fr_1.3fr]">
        <div>
          <span className="flex size-12 items-center justify-center rounded-xl bg-light text-green">
            <CircleHelp aria-hidden="true" size={25} />
          </span>
          <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-green">
            Pertanyaan umum
          </p>
          <h2 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-ink">
            Ada yang ingin kamu tanyakan?
          </h2>
          <p className="mt-4 text-sm leading-6 text-muted">
            Temukan jawaban singkat untuk pertanyaan seputar proses SPMB.
          </p>
        </div>
        <div className="space-y-3">
          {questions.map(({ question, answer }, index) => {
            const expanded = openIndex === index;
            return (
              <article
                className="overflow-hidden rounded-xl border border-line bg-white"
                key={question}
              >
                <h3>
                  <button
                    aria-controls={`faq-answer-${index}`}
                    aria-expanded={expanded}
                    className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-4 text-left text-sm font-semibold text-ink hover:bg-bg focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-green sm:px-5"
                    onClick={() =>
                      setOpenIndex((current) =>
                        current === index ? null : index,
                      )
                    }
                    id={`faq-question-${index}`}
                    type="button"
                  >
                    {question}
                    <ChevronDown
                      aria-hidden="true"
                      className={`shrink-0 text-green transition ${expanded ? "rotate-180" : ""}`}
                      size={18}
                    />
                  </button>
                </h3>
                <div
                  aria-labelledby={`faq-question-${index}`}
                  className="border-t border-line px-4 py-4 text-sm leading-6 text-muted sm:px-5"
                  hidden={!expanded}
                  id={`faq-answer-${index}`}
                  role="region"
                >
                  {answer}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
