import { del, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { revalidateTag } from "next/cache";
import { Resend } from "resend";
import type {
  Announcement,
  AnnouncementTargetType,
  Prisma,
} from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { LANDING_CACHE_TAG } from "@/server/services/landing";
import {
  announcementStatuses,
  AnnouncementRuleError,
  assertFuturePublishTime,
  buildAnnouncementRegistrationFilter,
  escapeHtml,
  getUniqueRecipientIds,
  type AnnouncementAudience,
  type AnnouncementInput,
} from "@/server/services/announcement-rules";

const ANNOUNCEMENT_ATTACHMENT_LIMIT = 5 * 1024 * 1024;

export type AnnouncementAttachment = {
  path: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
};
type ResendEmailResponse = Awaited<ReturnType<Resend["emails"]["send"]>>;

async function getWaveId() {
  const wave = await prisma.wave.findFirst({
    where: { sequence: 1 },
    select: { id: true },
  });
  if (!wave) throw new AnnouncementRuleError("Gelombang 1 belum dikonfigurasi.");
  return wave.id;
}

export async function countAnnouncementRecipients(
  audience: AnnouncementAudience,
) {
  const defaultWaveId =
    audience.type === "WAVE" ? undefined : await getWaveId();
  return prisma.registration.count({
    where: buildAnnouncementRegistrationFilter(audience, defaultWaveId),
  });
}

export async function getAnnouncementEditorOptions() {
  const [waves, majors, waveId] = await Promise.all([
    prisma.wave.findMany({
      orderBy: { sequence: "asc" },
      select: { id: true, name: true, sequence: true },
    }),
    prisma.major.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { code: true, name: true },
    }),
    getWaveId(),
  ]);
  return { waves, majors, defaultWaveId: waveId };
}

export async function getAdminAnnouncementsData() {
  const [announcements, waves, majors, waveId] = await Promise.all([
    prisma.announcement.findMany({
      orderBy: [{ publishAt: "desc" }, { createdAt: "desc" }],
      include: {
        _count: { select: { recipients: true } },
      },
    }),
    prisma.wave.findMany({
      orderBy: { sequence: "asc" },
      select: { id: true, name: true, sequence: true },
    }),
    prisma.major.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { code: true, name: true },
    }),
    getWaveId(),
  ]);
  const mainAnnouncement =
    announcements.find((announcement) => announcement.status === "PUBLISHED") ??
    announcements[0];
  const [readCounts, rizkyRead] = mainAnnouncement
    ? await Promise.all([
        prisma.announcementRecipient.groupBy({
          by: ["announcementId"],
          where: {
            announcementId: { in: announcements.map(({ id }) => id) },
            readAt: { not: null },
          },
          _count: { _all: true },
        }),
        prisma.announcementRecipient.findFirst({
          where: {
            announcementId: mainAnnouncement.id,
            readAt: { not: null },
            user: { name: "Rizky Aditya Pratama" },
          },
          select: { readAt: true },
        }),
      ])
    : [[], null];
  const readCountById = new Map(
    readCounts.map(({ announcementId, _count }) => [
      announcementId,
      _count._all,
    ]),
  );
  const selectedRecipientCount = mainAnnouncement
    ? mainAnnouncement._count.recipients
    : await countAnnouncementRecipients({ type: "WAVE", value: waveId });
  const sentCount = mainAnnouncement?.status === "PUBLISHED"
    ? selectedRecipientCount
    : 0;
  const readCount = mainAnnouncement
    ? (readCountById.get(mainAnnouncement.id) ?? 0)
    : 0;

  return {
    announcements: announcements.map((announcement) => ({
      ...announcement,
      recipientCount: announcement._count.recipients,
      readCount: readCountById.get(announcement.id) ?? 0,
    })),
    waves,
    majors,
    defaultWaveId: waveId,
    summary: {
      scheduledAt: mainAnnouncement?.publishAt?.toISOString() ?? null,
      targetCount: selectedRecipientCount,
      sentCount,
      readCount,
      rizkyReadAt: rizkyRead?.readAt?.toISOString() ?? null,
    },
  };
}

function validateAnnouncementInput(input: AnnouncementInput) {
  if (input.targetType !== "ALL" && !input.targetValue) {
    throw new AnnouncementRuleError("Target penerima belum lengkap.");
  }
  if (input.targetType === "ALL" && input.targetValue) {
    throw new AnnouncementRuleError(
      "Target Semua siswa tidak memerlukan nilai tambahan.",
    );
  }
  if (input.targetType === "MAJOR" && input.targetValue) {
    return { ...input, targetValue: input.targetValue.toUpperCase() };
  }
  return input;
}

async function assertAudienceExists(
  transaction: Prisma.TransactionClient,
  input: AnnouncementInput,
) {
  if (input.targetType === "WAVE" && input.targetValue) {
    const wave = await transaction.wave.findUnique({
      where: { id: input.targetValue },
      select: { id: true },
    });
    if (!wave) throw new AnnouncementRuleError("Gelombang penerima tidak ditemukan.");
  }
  if (input.targetType === "MAJOR" && input.targetValue) {
    const major = await transaction.major.findUnique({
      where: { code: input.targetValue },
      select: { id: true },
    });
    if (!major) throw new AnnouncementRuleError("Jurusan penerima tidak ditemukan.");
  }
  if (
    input.targetType === "STATUS" &&
    input.targetValue &&
    !announcementStatuses.some((status) => status === input.targetValue)
  ) {
    throw new AnnouncementRuleError("Status penerima tidak valid.");
  }
}

async function storeAttachment(file: File): Promise<AnnouncementAttachment> {
  if (file.size < 1 || file.size > ANNOUNCEMENT_ATTACHMENT_LIMIT) {
    throw new Error("Lampiran harus berukuran maksimal 5 MB.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const isPdf = bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  const isPng =
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const mimeType = isPdf
    ? "application/pdf"
    : isPng
      ? "image/png"
      : isJpeg
        ? "image/jpeg"
        : null;
  if (!mimeType || file.type !== mimeType) {
    throw new Error("Lampiran hanya boleh berupa PDF, JPG, atau PNG yang valid.");
  }

  const extension = mimeType === "application/pdf" ? "pdf" : mimeType === "image/png" ? "png" : "jpg";
  const blob = await put(
    `announcements/${randomUUID()}.${extension}`,
    bytes,
    {
      access: "private",
      addRandomSuffix: true,
      contentType: mimeType,
      cacheControlMaxAge: 60,
    },
  );
  return {
    path: blob.pathname,
    name: file.name.slice(0, 255),
    mimeType,
    sizeBytes: file.size,
  };
}

function attachmentFields(attachment: AnnouncementAttachment | null) {
  return attachment
    ? {
        attachmentPath: attachment.path,
        attachmentName: attachment.name,
        attachmentType: attachment.mimeType,
        attachmentBytes: attachment.sizeBytes,
      }
    : {};
}

async function auditAnnouncement(
  transaction: Prisma.TransactionClient,
  actorId: string | null,
  action: "CREATE" | "UPDATE" | "PUBLISH" | "DELETE",
  announcement: Pick<Announcement, "id" | "title" | "targetType" | "targetValue">,
  changes?: Prisma.InputJsonValue,
) {
  await transaction.auditLog.create({
    data: {
      actorId,
      action,
      entity: "Announcement",
      entityId: announcement.id,
      changes: changes ?? {
        title: announcement.title,
        targetType: announcement.targetType,
        targetValue: announcement.targetValue,
      },
    },
  });
}

export async function createAnnouncementDraft(
  input: AnnouncementInput,
  authorId: string,
  file?: File,
) {
  const validatedInput = validateAnnouncementInput(input);
  const attachment = file?.size ? await storeAttachment(file) : null;
  try {
    const announcement = await prisma.$transaction(async (transaction) => {
      await assertAudienceExists(transaction, validatedInput);
      const created = await transaction.announcement.create({
        data: {
          ...validatedInput,
          ...attachmentFields(attachment),
          authorId,
          waveId:
            validatedInput.targetType === "WAVE"
              ? validatedInput.targetValue
              : null,
          majorId:
            validatedInput.targetType === "MAJOR"
              ? (
                  await transaction.major.findUnique({
                    where: { code: validatedInput.targetValue! },
                    select: { id: true },
                  })
                )?.id
              : null,
        },
      });
      await auditAnnouncement(transaction, authorId, "CREATE", created);
      return created;
    });
    return announcement;
  } catch (error) {
    if (attachment) await del(attachment.path);
    throw error;
  }
}

export async function updateAnnouncement(
  id: string,
  input: AnnouncementInput,
  actorId: string,
  file?: File,
) {
  const validatedInput = validateAnnouncementInput(input);
  const attachment = file?.size ? await storeAttachment(file) : null;
  let result: {
    updated: Announcement;
    oldAttachmentPath: string | null;
  };
  try {
    result = await prisma.$transaction(async (transaction) => {
      await assertAudienceExists(transaction, validatedInput);
      const current = await transaction.announcement.findUnique({
        where: { id },
      });
      if (!current || !["DRAFT", "SCHEDULED"].includes(current.status)) {
        throw new AnnouncementRuleError(
          "Hanya draf atau pengumuman terjadwal yang dapat diedit.",
        );
      }
      const transitioned = await transaction.announcement.updateMany({
        where: { id, status: { in: ["DRAFT", "SCHEDULED"] } },
        data: {
          ...validatedInput,
          ...(attachment ? attachmentFields(attachment) : {}),
          waveId:
            validatedInput.targetType === "WAVE"
              ? validatedInput.targetValue
              : null,
          majorId:
            validatedInput.targetType === "MAJOR"
              ? (
                  await transaction.major.findUnique({
                    where: { code: validatedInput.targetValue! },
                    select: { id: true },
                  })
                )?.id
              : null,
        },
      });
      if (transitioned.count !== 1) {
        throw new AnnouncementRuleError(
          "Status pengumuman berubah. Muat ulang halaman.",
        );
      }
      const updated = await transaction.announcement.findUniqueOrThrow({
        where: { id },
      });
      await auditAnnouncement(transaction, actorId, "UPDATE", updated);
      return { updated, oldAttachmentPath: current.attachmentPath };
    });
  } catch (error) {
    if (attachment) await del(attachment.path);
    throw error;
  }
  if (attachment && result.oldAttachmentPath) await del(result.oldAttachmentPath);
  return result.updated;
}

export async function scheduleAnnouncement(
  id: string,
  publishAt: Date,
  actorId: string,
) {
  assertFuturePublishTime(publishAt);
  return prisma.$transaction(async (transaction) => {
    const current = await transaction.announcement.findUnique({
      where: { id },
    });
    if (!current || !["DRAFT", "SCHEDULED"].includes(current.status)) {
      throw new AnnouncementRuleError("Pengumuman ini tidak dapat dijadwalkan.");
    }
    const transitioned = await transaction.announcement.updateMany({
      where: { id, status: { in: ["DRAFT", "SCHEDULED"] } },
      data: { status: "SCHEDULED", publishAt },
    });
    if (!transitioned.count) {
      throw new AnnouncementRuleError(
        "Status pengumuman berubah. Muat ulang halaman.",
      );
    }
    const updated = await transaction.announcement.findUniqueOrThrow({
      where: { id },
    });
    await auditAnnouncement(transaction, actorId, "UPDATE", updated, {
      status: updated.status,
      publishAt: publishAt.toISOString(),
    });
    return updated;
  });
}

async function sendAnnouncementEmail(
  actorId: string | null,
  recipients: {
    id: string;
    email: string;
  }[],
  announcement: { title: string; body: string },
) {
  if (!process.env.RESEND_API_KEY) {
    return { sent: 0, failed: 0, skipped: recipients.length };
  }
  const from = process.env.RESEND_FROM_EMAIL;
  if (!from) {
    await updateAnnouncementEmailStatuses(recipients, "FAILED", actorId);
    return { sent: 0, failed: recipients.length, skipped: 0 };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  let sent = 0;
  let failed = 0;
  for (let offset = 0; offset < recipients.length; offset += 10) {
    const chunk = recipients.slice(offset, offset + 10);
    await Promise.all(
      chunk.map(async (recipient) => {
        let response: ResendEmailResponse;
        try {
          response = await resend.emails.send({
            from,
            to: recipient.email,
            subject: announcement.title,
            text: announcement.body,
            html: `<p>${escapeHtml(announcement.body).replaceAll("\n", "<br />")}</p>`,
          });
        } catch {
          failed += 1;
          await updateAnnouncementEmailStatus(recipient.id, "FAILED", actorId);
          return;
        }
        if (response.error) {
          failed += 1;
          await updateAnnouncementEmailStatus(
            recipient.id,
            "FAILED",
            actorId,
          );
          return;
        }
        sent += 1;
        await updateAnnouncementEmailStatus(
          recipient.id,
          "SENT",
          actorId,
        );
      }),
    );
  }
  return { sent, failed, skipped: 0 };
}

async function updateAnnouncementEmailStatuses(
  recipients: { id: string }[],
  status: "SENT" | "FAILED",
  actorId: string | null,
) {
  if (!recipients.length) return;
  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    await transaction.announcementRecipient.updateMany({
      where: { id: { in: recipients.map(({ id }) => id) } },
      data: {
        emailStatus: status,
        emailSentAt: status === "SENT" ? now : null,
      },
    });
    await transaction.auditLog.createMany({
      data: recipients.map(({ id }) => ({
        actorId,
        action: "UPDATE" as const,
        entity: "AnnouncementRecipient",
        entityId: id,
        changes: { emailStatus: status },
        createdAt: now,
      })),
    });
  });
}

async function updateAnnouncementEmailStatus(
  recipientId: string,
  status: "SENT" | "FAILED",
  actorId: string | null,
) {
  await prisma.$transaction(async (transaction) => {
    await transaction.announcementRecipient.update({
      where: { id: recipientId },
      data: {
        emailStatus: status,
        emailSentAt: status === "SENT" ? new Date() : null,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "UPDATE",
        entity: "AnnouncementRecipient",
        entityId: recipientId,
        changes: { emailStatus: status },
      },
    });
  });
}

export async function publishAnnouncement(id: string, actorId: string | null) {
  const publication = await prisma.$transaction(async (transaction) => {
    const announcement = await transaction.announcement.findUnique({
      where: { id },
    });
    if (!announcement || !["DRAFT", "SCHEDULED"].includes(announcement.status)) {
      throw new AnnouncementRuleError("Pengumuman ini tidak dapat diterbitkan.");
    }
    const defaultWave =
      announcement.targetType === "WAVE"
        ? null
        : await transaction.wave.findFirst({
            where: { sequence: 1 },
            select: { id: true },
          });
    if (announcement.targetType !== "WAVE" && !defaultWave) {
      throw new AnnouncementRuleError("Gelombang 1 belum dikonfigurasi.");
    }
    const recipients = await transaction.registration.findMany({
      where: buildAnnouncementRegistrationFilter(
        {
          type: announcement.targetType,
          value: announcement.targetValue,
        },
        defaultWave?.id,
      ),
      select: {
        applicant: {
          select: {
            userId: true,
            user: {
              select: {
                id: true,
                email: true,
                role: true,
                preferences: { select: { emailEnabled: true } },
              },
            },
          },
        },
      },
    });
    const recipientIds = getUniqueRecipientIds(recipients);
    const usersById = new Map(
      recipients.map(({ applicant }) => [applicant.userId, applicant.user]),
    );
    const now = new Date();
    const notifications = recipientIds.map((userId) => ({
      id: randomUUID(),
      userId,
      type: "ANNOUNCEMENT" as const,
      title: announcement.title,
      message: announcement.body,
      href: "/siswa/pengumuman",
      readAt: null,
      metadata: { announcementId: announcement.id },
      createdAt: now,
    }));
    const recipientRows = notifications.map((notification) => {
      const user = usersById.get(notification.userId);
      return {
        id: randomUUID(),
        announcementId: announcement.id,
        userId: notification.userId,
        notificationId: notification.id,
        sentAt: now,
        emailStatus:
          process.env.RESEND_API_KEY &&
          user?.preferences?.emailEnabled !== false &&
          user?.email
            ? ("PENDING" as const)
            : ("SKIPPED" as const),
      };
    });
    const transitioned = await transaction.announcement.updateMany({
      where: { id, status: { in: ["DRAFT", "SCHEDULED"] } },
      data: { status: "PUBLISHED", publishAt: now, publishedAt: now },
    });
    if (transitioned.count !== 1) {
      throw new AnnouncementRuleError(
        "Status pengumuman berubah. Muat ulang halaman.",
      );
    }
    if (notifications.length) {
      await transaction.notification.createMany({ data: notifications });
      await transaction.announcementRecipient.createMany({
        data: recipientRows,
      });
    }
    const published = await transaction.announcement.findUniqueOrThrow({
      where: { id },
    });
    await auditAnnouncement(transaction, actorId, "PUBLISH", published, {
      title: published.title,
      targetType: published.targetType,
      targetValue: published.targetValue,
      sent: notifications.length,
    });
    return {
      announcement: published,
      emailRecipients: recipientRows.flatMap((recipient) => {
        const user = usersById.get(recipient.userId);
        return recipient.emailStatus === "PENDING" && user?.email
          ? [{ id: recipient.id, email: user.email }]
          : [];
      }),
      sent: notifications.length,
    };
  });
  revalidateTag(LANDING_CACHE_TAG, "max");
  const emailResult = await sendAnnouncementEmail(
    actorId,
    publication.emailRecipients,
    publication.announcement,
  );
  return {
    sent: publication.sent,
    emailSent: emailResult.sent,
    emailFailed: emailResult.failed,
    emailSkipped:
      emailResult.skipped +
      Math.max(0, publication.sent - publication.emailRecipients.length - emailResult.skipped),
  };
}

export async function publishDueAnnouncements() {
  const due = await prisma.announcement.findMany({
    where: { status: "SCHEDULED", publishAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { publishAt: "asc" },
    take: 100,
  });
  const results = [];
  for (const announcement of due) {
    try {
      results.push(await publishAnnouncement(announcement.id, null));
    } catch (error) {
      if (
        error instanceof AnnouncementRuleError &&
        error.message === "Status pengumuman berubah. Muat ulang halaman."
      ) {
        continue;
      }
      throw error;
    }
  }
  return { published: results.length, results };
}

export async function cancelAnnouncementSchedule(id: string, actorId: string) {
  return prisma.$transaction(async (transaction) => {
    const announcement = await transaction.announcement.findUnique({
      where: { id },
    });
    if (!announcement || announcement.status !== "SCHEDULED") {
      throw new AnnouncementRuleError(
        "Hanya pengumuman terjadwal yang dapat dibatalkan.",
      );
    }
    const transitioned = await transaction.announcement.updateMany({
      where: { id, status: "SCHEDULED" },
      data: { status: "DRAFT", publishAt: null },
    });
    if (!transitioned.count) {
      throw new AnnouncementRuleError(
        "Status pengumuman berubah. Muat ulang halaman.",
      );
    }
    const updated = await transaction.announcement.findUniqueOrThrow({
      where: { id },
    });
    await auditAnnouncement(transaction, actorId, "UPDATE", updated, {
      status: updated.status,
      cancelledSchedule: true,
    });
    return updated;
  });
}

export async function archiveAnnouncement(id: string, actorId: string) {
  const updated = await prisma.$transaction(async (transaction) => {
    const announcement = await transaction.announcement.findUnique({
      where: { id },
    });
    if (!announcement || announcement.status === "ARCHIVED") {
      throw new AnnouncementRuleError(
        "Pengumuman ini sudah diarsipkan atau tidak ditemukan.",
      );
    }
    const transitioned = await transaction.announcement.updateMany({
      where: { id, status: { not: "ARCHIVED" } },
      data: { status: "ARCHIVED" },
    });
    if (!transitioned.count) {
      throw new AnnouncementRuleError(
        "Status pengumuman berubah. Muat ulang halaman.",
      );
    }
    const updated = await transaction.announcement.findUniqueOrThrow({
      where: { id },
    });
    await auditAnnouncement(transaction, actorId, "UPDATE", updated, {
      status: updated.status,
    });
    return updated;
  });
  revalidateTag(LANDING_CACHE_TAG, "max");
  return updated;
}

export async function markAnnouncementAsRead(
  announcementId: string,
  userId: string,
) {
  return prisma.$transaction(async (transaction) => {
    const recipient = await transaction.announcementRecipient.findUnique({
      where: { announcementId_userId: { announcementId, userId } },
      select: { id: true, readAt: true, notificationId: true },
    });
    if (!recipient || recipient.readAt) return false;
    const readAt = new Date();
    const updated = await transaction.announcementRecipient.updateMany({
      where: {
        id: recipient.id,
        readAt: null,
      },
      data: { readAt },
    });
    if (!updated.count) return false;
    if (recipient.notificationId) {
      await transaction.notification.updateMany({
        where: { id: recipient.notificationId, readAt: null },
        data: { readAt },
      });
    }
    await transaction.auditLog.create({
      data: {
        actorId: userId,
        action: "UPDATE",
        entity: "AnnouncementRecipient",
        entityId: recipient.id,
        changes: { readAt: readAt.toISOString() },
      },
    });
    return true;
  });
}

export function getTargetAudience(
  targetType: AnnouncementTargetType,
  targetValue: string | null,
): AnnouncementAudience {
  return { type: targetType, value: targetValue };
}
