"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import {
  announcementInputSchema,
  AnnouncementRuleError,
  type AnnouncementAudience,
} from "@/server/services/announcement-rules";
import { requireRole } from "@/server/auth/access";
import { prisma } from "@/server/db";
import { LANDING_CACHE_TAG } from "@/server/services/landing";
import {
  archiveAnnouncement,
  cancelAnnouncementSchedule,
  countAnnouncementRecipients,
  createAnnouncementDraft,
  markAnnouncementAsRead,
  publishAnnouncement,
  scheduleAnnouncement,
  updateAnnouncement,
} from "@/server/services/announcements";

type ActionResult =
  | { success: true; message: string; announcementId?: string }
  | { success: false; message: string };

const announcementIdSchema = z.string().min(1).max(64);
const targetSchema = z.object({
  type: z.enum(["ALL", "WAVE", "MAJOR", "STATUS"]),
  value: z.string().trim().max(64).nullable(),
});
const recipientQuerySchema = z.object({
  announcementId: announcementIdSchema,
  search: z.string().trim().max(100),
  page: z.number().int().min(1).max(10_000),
});

function readAnnouncementForm(formData: FormData) {
  const targetValue = String(formData.get("targetValue") ?? "").trim();
  return announcementInputSchema.safeParse({
    title: formData.get("title"),
    body: formData.get("body"),
    category: formData.get("category"),
    targetType: formData.get("targetType"),
    targetValue: targetValue || null,
  });
}

function readAttachment(formData: FormData) {
  const file = formData.get("attachment");
  return file instanceof File && file.size > 0 ? file : undefined;
}

function returnExpectedError(error: unknown): ActionResult {
  if (error instanceof AnnouncementRuleError) {
    return { success: false, message: error.message };
  }
  throw error;
}

function revalidateAnnouncementPages() {
  updateTag(LANDING_CACHE_TAG);
  for (const path of [
    "/admin/pengumuman",
    "/admin/dashboard",
    "/siswa/pengumuman",
    "/siswa/notifikasi",
    "/siswa/dashboard",
  ]) {
    revalidatePath(path);
  }
}

export async function getAnnouncementRecipientCount(
  type: AnnouncementAudience["type"],
  value: string | null,
) {
  await requireRole("ADMIN");
  const parsed = targetSchema.safeParse({ type, value });
  if (!parsed.success) {
    return { success: false as const, message: "Target penerima tidak valid." };
  }
  try {
    return {
      success: true as const,
      count: await countAnnouncementRecipients(parsed.data),
    };
  } catch (error) {
    if (error instanceof AnnouncementRuleError) {
      return { success: false as const, message: error.message };
    }
    throw error;
  }
}

export async function createAnnouncementDraftAction(
  formData: FormData,
): Promise<ActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = readAnnouncementForm(formData);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }
  try {
    const announcement = await createAnnouncementDraft(
      parsed.data,
      access.user.id,
      readAttachment(formData),
    );
    revalidateAnnouncementPages();
    return {
      success: true,
      message: "Draf pengumuman disimpan.",
      announcementId: announcement.id,
    };
  } catch (error) {
    return returnExpectedError(error);
  }
}

export async function updateAnnouncementAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const access = await requireRole("ADMIN");
  const parsedId = announcementIdSchema.safeParse(id);
  const parsed = readAnnouncementForm(formData);
  if (!parsedId.success || !parsed.success) {
    return { success: false, message: "Data pengumuman tidak valid." };
  }
  try {
    await updateAnnouncement(
      parsedId.data,
      parsed.data,
      access.user.id,
      readAttachment(formData),
    );
    revalidateAnnouncementPages();
    return { success: true, message: "Pengumuman diperbarui." };
  } catch (error) {
    return returnExpectedError(error);
  }
}

export async function scheduleAnnouncementAction(
  id: string,
  dateTime: string,
): Promise<ActionResult> {
  const access = await requireRole("ADMIN");
  const parsedId = announcementIdSchema.safeParse(id);
  const parsedDate = z.string().datetime({ offset: true }).safeParse(dateTime);
  if (!parsedId.success || !parsedDate.success) {
    return { success: false, message: "Waktu tayang tidak valid." };
  }
  try {
    await scheduleAnnouncement(
      parsedId.data,
      new Date(parsedDate.data),
      access.user.id,
    );
    revalidateAnnouncementPages();
    return { success: true, message: "Pengumuman berhasil dijadwalkan." };
  } catch (error) {
    return returnExpectedError(error);
  }
}

export async function publishAnnouncementNowAction(
  id: string,
): Promise<ActionResult> {
  const access = await requireRole("ADMIN");
  const parsedId = announcementIdSchema.safeParse(id);
  if (!parsedId.success) {
    return { success: false, message: "Pengumuman tidak ditemukan." };
  }
  try {
    const result = await publishAnnouncement(parsedId.data, access.user.id);
    revalidateAnnouncementPages();
    const emailMessage = result.emailFailed
      ? ` Email gagal dikirim ke ${result.emailFailed} siswa.`
      : result.emailSkipped
        ? " Email dilewati karena belum dikonfigurasi atau tidak diaktifkan."
        : "";
    return {
      success: true,
      message: `Pengumuman terbit dan notifikasi terkirim ke ${result.sent} siswa.${emailMessage}`,
    };
  } catch (error) {
    return returnExpectedError(error);
  }
}

export async function cancelAnnouncementScheduleAction(
  id: string,
): Promise<ActionResult> {
  const access = await requireRole("ADMIN");
  const parsedId = announcementIdSchema.safeParse(id);
  if (!parsedId.success) {
    return { success: false, message: "Pengumuman tidak ditemukan." };
  }
  try {
    await cancelAnnouncementSchedule(parsedId.data, access.user.id);
    revalidateAnnouncementPages();
    return { success: true, message: "Jadwal dibatalkan dan dikembalikan ke draf." };
  } catch (error) {
    return returnExpectedError(error);
  }
}

export async function archiveAnnouncementAction(
  id: string,
): Promise<ActionResult> {
  const access = await requireRole("ADMIN");
  const parsedId = announcementIdSchema.safeParse(id);
  if (!parsedId.success) {
    return { success: false, message: "Pengumuman tidak ditemukan." };
  }
  try {
    await archiveAnnouncement(parsedId.data, access.user.id);
    revalidateAnnouncementPages();
    return { success: true, message: "Pengumuman diarsipkan." };
  } catch (error) {
    return returnExpectedError(error);
  }
}

export async function getAnnouncementRecipients(input: {
  announcementId: string;
  search: string;
  page: number;
}) {
  await requireRole("ADMIN");
  const parsed = recipientQuerySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, message: "Pencarian penerima tidak valid." };
  }
  const pageSize = 10;
  const where = {
    announcementId: parsed.data.announcementId,
    ...(parsed.data.search
      ? {
          user: {
            OR: [
              {
                name: {
                  contains: parsed.data.search,
                  mode: "insensitive" as const,
                },
              },
              {
                email: {
                  contains: parsed.data.search,
                  mode: "insensitive" as const,
                },
              },
              {
                applicant: {
                  registrationNumber: {
                    contains: parsed.data.search,
                    mode: "insensitive" as const,
                  },
                },
              },
            ],
          },
        }
      : {}),
  };
  const [total, recipients] = await prisma.$transaction([
    prisma.announcementRecipient.count({ where }),
    prisma.announcementRecipient.findMany({
      where,
      orderBy: [{ sentAt: "desc" }, { id: "asc" }],
      skip: (parsed.data.page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        sentAt: true,
        readAt: true,
        emailStatus: true,
        user: {
          select: {
            name: true,
            email: true,
            applicant: { select: { registrationNumber: true } },
          },
        },
      },
    }),
  ]);
  return {
    success: true as const,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    recipients,
  };
}

export async function markAnnouncementReadAction(announcementId: string) {
  const access = await requireRole("SISWA");
  const parsedId = announcementIdSchema.safeParse(announcementId);
  if (!parsedId.success) return { success: false as const };
  const changed = await markAnnouncementAsRead(
    parsedId.data,
    access.user.id,
  );
  if (changed) revalidatePath("/siswa/pengumuman");
  return { success: changed };
}
