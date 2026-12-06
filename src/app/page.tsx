import type { Metadata } from "next";
import { Suspense } from "react";
import { LandingContent } from "@/components/landing/landing-content";

export const metadata: Metadata = {
  title: "SPMB SMK Citra Negara 2027/2028",
  description:
    "Informasi SPMB SMK Citra Negara Tahun Ajaran 2027/2028: program keahlian, alur pendaftaran, jadwal, biaya, dan pengumuman.",
  openGraph: {
    title: "SPMB SMK Citra Negara 2027/2028",
    description:
      "Kenali program keahlian dan mulai pendaftaran SPMB SMK Citra Negara Tahun Ajaran 2027/2028.",
    type: "website",
    locale: "id_ID",
  },
};

function LandingFallback() {
  return (
    <div
      aria-busy="true"
      aria-label="Sedang memuat informasi"
      className="mx-auto min-h-screen w-full max-w-7xl animate-pulse space-y-6 px-4 py-8 sm:px-6"
    >
      <div className="h-14 rounded-xl bg-slate-200" />
      <div className="grid gap-6 py-10 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="h-8 w-48 rounded-full bg-slate-200" />
          <div className="h-16 max-w-xl rounded-xl bg-slate-200" />
          <div className="h-24 max-w-lg rounded-xl bg-slate-200" />
          <div className="h-12 w-48 rounded-xl bg-slate-200" />
        </div>
        <div className="h-72 rounded-2xl bg-slate-200" />
      </div>
      <p className="text-center text-sm text-muted">Sedang memuat informasi…</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="h-40 rounded-2xl bg-slate-200" key={index} />
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<LandingFallback />}>
      <LandingContent />
    </Suspense>
  );
}
