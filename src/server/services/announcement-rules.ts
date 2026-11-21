import { z } from "zod";
import type {
  AnnouncementCategory,
  AnnouncementTargetType,
  Prisma,
  RegistrationStatus,
} from "@/generated/prisma/client";

export class AnnouncementRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnnouncementRuleError";
  }
}

export const announcementInputSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(160),
  body: z.string().trim().min(10, "Isi minimal 10 karakter.").max(10_000),
  category: z.enum(["GENERAL", "SCHEDULE", "PAYMENT", "SELECTION"]),
  targetType: z.enum(["ALL", "WAVE", "MAJOR", "STATUS"]),
  targetValue: z.string().trim().max(64).nullable(),
});

export type AnnouncementInput = z.infer<typeof announcementInputSchema>;
export type AnnouncementAudience = {
  type: AnnouncementTargetType;
  value: string | null;
};

export const announcementCategories: readonly AnnouncementCategory[] = [
  "GENERAL",
  "SCHEDULE",
  "PAYMENT",
  "SELECTION",
];

export const announcementStatuses: readonly RegistrationStatus[] = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "NEEDS_REVISION",
  "APPROVED",
  "REJECTED",
];

export function buildAnnouncementRegistrationFilter(
  audience: AnnouncementAudience,
  defaultWaveId?: string,
): Prisma.RegistrationWhereInput {
  switch (audience.type) {
    case "ALL":
      return defaultWaveId ? { waveId: defaultWaveId } : {};
    case "WAVE":
      if (!audience.value) throw new AnnouncementRuleError("Pilih gelombang penerima.");
      return { waveId: audience.value };
    case "MAJOR":
      if (!audience.value) throw new AnnouncementRuleError("Pilih jurusan penerima.");
      return {
        ...(defaultWaveId ? { waveId: defaultWaveId } : {}),
        primaryMajor: { code: audience.value },
      };
    case "STATUS": {
      if (!audience.value) throw new AnnouncementRuleError("Pilih status pendaftaran.");
      const status = announcementStatuses.find(
        (candidate) => candidate === audience.value,
      );
      if (!status) {
        throw new AnnouncementRuleError("Status penerima tidak valid.");
      }
      return {
        ...(defaultWaveId ? { waveId: defaultWaveId } : {}),
        status,
      };
    }
  }
}

export function assertFuturePublishTime(value: Date, now = new Date()) {
  if (!Number.isFinite(value.getTime()) || value.getTime() <= now.getTime()) {
    throw new AnnouncementRuleError("Waktu tayang harus berada di masa depan.");
  }
}

export function getUniqueRecipientIds(
  registrations: { applicant: { userId: string } }[],
) {
  return [...new Set(registrations.map(({ applicant }) => applicant.userId))];
}

export function shouldMarkAsRead(readAt: Date | null) {
  return readAt === null;
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
