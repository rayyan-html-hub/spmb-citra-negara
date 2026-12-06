"use client";

import { RefreshCw } from "lucide-react";

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <section
        aria-labelledby="landing-error-title"
        className="w-full max-w-lg rounded-2xl border border-line bg-white p-6 text-center shadow-sm sm:p-9"
      >
        <h1 className="text-2xl font-bold text-ink" id="landing-error-title">
          Informasi belum dapat dimuat
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Kami sedang mengalami kendala saat mengambil informasi pendaftaran.
          Silakan coba beberapa saat lagi.
        </p>
        <button
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-green px-5 text-sm font-semibold text-white transition hover:bg-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
          onClick={reset}
          type="button"
        >
          Coba lagi
          <RefreshCw aria-hidden="true" size={16} />
        </button>
      </section>
    </main>
  );
}
