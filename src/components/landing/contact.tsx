import { Clock3, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { LandingData } from "@/server/services/landing";
import { getContactHref } from "./contact-links";
import { SectionHeading } from "./section-heading";

export function Contact({ data }: { data: LandingData }) {
  const contact = data.profile;
  const contactItems = [
    { label: "Alamat", value: contact.address, icon: MapPin },
    { label: "Telepon", value: contact.telephone, icon: Phone },
    { label: "WhatsApp", value: contact.whatsapp, icon: MessageCircle },
    { label: "Email", value: contact.email, icon: Mail },
    { label: "Jam layanan", value: contact.serviceHours, icon: Clock3 },
  ];

  return (
    <section     className="scroll-mt-24 bg-white px-4 py-16 sm:px-6 sm:py-20" id="kontak">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          description="Hubungi panitia jika kamu membutuhkan bantuan atau informasi lebih lanjut."
          eyebrow="Kontak & lokasi"
          title="Kami siap membantu"
        />
        <div className="mt-9 grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-7">
            <h3 className="text-xl font-bold text-ink">Informasi kontak</h3>
            <dl className="mt-5 space-y-4">
              {contactItems.map(({ label, value, icon: Icon }) => (
                <div className="flex items-start gap-3" key={label}>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-light text-green">
                    <Icon aria-hidden="true" size={18} />
                  </span>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {label}
                    </dt>
                    <dd className="mt-1 break-words text-sm font-medium text-ink">
                      {value}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
            <a
              className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-green px-5 text-sm font-semibold text-white transition hover:bg-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
              href={getContactHref(contact.whatsapp, contact.email)}
            >
              {contact.whatsapp.replace(/\D/g, "").length >= 8
                ? "Hubungi via WhatsApp"
                : "Hubungi panitia"}
              <MessageCircle aria-hidden="true" size={17} />
            </a>
          </article>
          <article className="flex min-h-80 flex-col justify-between rounded-2xl border border-line bg-bg p-5 sm:p-7">
            <div>
              <h3 className="text-xl font-bold text-ink">Pratinjau peta</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                Peta akan ditampilkan setelah alamat resmi sekolah tersedia.
              </p>
            </div>
            <div className="my-7 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-white px-4 py-8 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-light text-green">
                <MapPin aria-hidden="true" size={27} />
              </span>
              <p className="mt-4 font-semibold text-ink">{contact.address}</p>
              <p className="mt-1 text-sm text-muted">
                Pratinjau lokasi sekolah
              </p>
            </div>
            <p className="text-xs leading-5 text-muted">
              Kami tidak menampilkan peta tertanam sebelum alamat resmi
              dikonfirmasi.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
