import { ArrowRight, MessageCircle } from "lucide-react";
import type { LandingData } from "@/server/services/landing";
import { ApplyButton } from "./hero";
import { getContactHref } from "./contact-links";

export function CallToAction({ data }: { data: LandingData }) {
  return (
    <section className="bg-dark px-4 py-14 text-white sm:px-6 sm:py-16">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-7 md:flex-row md:items-center">
        <div className="max-w-3xl">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-light">
            Mulai perjalananmu
          </p>
          <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
            Langkah kecil hari ini, peluang besar esok hari.
          </h2>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <ApplyButton data={data} />
          <a
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/40 px-5 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            href={getContactHref(data.profile.whatsapp, data.profile.email)}
          >
            Hubungi panitia
            {data.profile.whatsapp.replace(/\D/g, "").length >= 8 ? (
              <MessageCircle aria-hidden="true" size={17} />
            ) : (
              <ArrowRight aria-hidden="true" size={17} />
            )}
          </a>
        </div>
      </div>
    </section>
  );
}
