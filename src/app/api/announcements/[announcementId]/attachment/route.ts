import { get } from "@vercel/blob";
import { AuthorizationError, requireRole } from "@/server/auth/access";
import { prisma } from "@/server/db";

function authStatus(error: unknown) {
  if (!(error instanceof AuthorizationError)) return null;
  return error.reason === "UNAUTHENTICATED" ? 401 : 403;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ announcementId: string }> },
) {
  const { announcementId } = await context.params;
  if (!announcementId || announcementId.length > 64) {
    return Response.json({ message: "ID pengumuman tidak valid." }, { status: 400 });
  }

  let userId: string | null = null;
  let isAdmin = false;
  try {
    const student = await requireRole("SISWA");
    userId = student.user.id;
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    if (error.reason !== "FORBIDDEN") {
      return Response.json(
        { message: "Anda tidak memiliki akses." },
        { status: authStatus(error) ?? 403 },
      );
    }
    try {
      const admin = await requireRole("ADMIN");
      userId = admin.user.id;
      isAdmin = true;
    } catch (adminError) {
      if (!(adminError instanceof AuthorizationError)) throw adminError;
      return Response.json(
        { message: "Anda tidak memiliki akses." },
        { status: authStatus(adminError) ?? 403 },
      );
    }
  }

  const announcement = await prisma.announcement.findUnique({
    where: { id: announcementId },
    select: {
      status: true,
      attachmentPath: true,
      attachmentName: true,
      attachmentType: true,
    },
  });
  if (!announcement?.attachmentPath || !announcement.attachmentName) {
    return Response.json({ message: "Lampiran tidak ditemukan." }, { status: 404 });
  }
  if (
    !isAdmin &&
    (!userId ||
      announcement.status !== "PUBLISHED" ||
      !(await prisma.announcementRecipient.findUnique({
        where: { announcementId_userId: { announcementId, userId } },
        select: { id: true },
      })))
  ) {
    return Response.json({ message: "Anda tidak memiliki akses." }, { status: 403 });
  }

  const blob = await get(announcement.attachmentPath, { access: "private" });
  if (!blob || blob.statusCode === 304) {
    return Response.json({ message: "Lampiran tidak tersedia." }, { status: 404 });
  }
  const safeName = announcement.attachmentName.replace(/[\r\n"]/g, "_");
  return new Response(blob.stream, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      "Content-Length": String(blob.blob.size),
      "Content-Type": announcement.attachmentType ?? blob.blob.contentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
