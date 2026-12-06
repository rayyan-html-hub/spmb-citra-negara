import { ArrowUpRight, GraduationCap } from "lucide-react";
import Link from "next/link";
import { site, year } from "@/config/site";
import type { LandingData } from "@/server/services/landing";
import { getContactHref } from "./contact-links";

function LinkList({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div>
      <h2 className="text-sm font-bold text-white">{title}</h2>
      <ul className="mt-4 space-y-3">
        {links.map((link) => (
          <li key={link.label}>
            <Link
              className="text-sm text-white/80 transition hover:text-white focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              href={link.href}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LandingFooter({ data }: { data: LandingData }) {
  const contact = data.profile;
  return (
    <footer className="mt-auto bg-side text-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.25fr_0.8fr_0.8fr_1.1fr] lg:gap-10">
          <div>
            <Link
              className="inline-flex items-center gap-2 text-lg font-bold text-white"
              href="/"
            >
              <GraduationCap aria-hidden="true" size={25} />
              {contact.name}
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-white/80">
              Langkah awal menuju masa depan yang terampil, berkarakter, dan
              unggul.
            </p>
          </div>
          <LinkList title="Tautan Cepat" links={site.quickLinks} />
          <LinkList title="Portal" links={site.portals} />
          <div>
            <h2 className="text-sm font-bold text-white">Kontak</h2>
            <address className="mt-4 space-y-3 text-sm not-italic leading-5 text-white/80">
              <p>{contact.address}</p>
              <p>Telepon: {contact.telephone}</p>
              <p>WhatsApp: {contact.whatsapp}</p>
              <p>{contact.email}</p>
              <p>{contact.serviceHours}</p>
            </address>
            <a
              className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-dark hover:bg-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              href={getContactHref(contact.whatsapp, contact.email)}
            >
              {contact.whatsapp.replace(/\D/g, "").length >= 8
                ? "Hubungi via WhatsApp"
                : "Hubungi panitia"}
              <ArrowUpRight aria-hidden="true" size={15} />
            </a>
          </div>
        </div>
        <div className="mt-9 flex flex-col gap-3 border-t border-white/20 pt-5 text-xs text-white/75 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {contact.name}
          </p>
          <p>SPMB {data.academicYear}</p>
          <p className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="size-2 rounded-full bg-light" />
            Sistem Online
          </p>
        </div>
      </div>
    </footer>
  );
}
