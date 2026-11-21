import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { publishDueAnnouncements } from "@/server/services/announcements";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json(
      { message: "CRON_SECRET belum dikonfigurasi." },
      { status: 503 },
    );
  }
  const authorization = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(authorization);
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  ) {
    return Response.json({ message: "Tidak terautentikasi." }, { status: 401 });
  }
  const result = await publishDueAnnouncements();
  if (result.published) {
    revalidatePath("/admin/pengumuman");
    revalidatePath("/admin/dashboard");
    revalidatePath("/siswa/pengumuman");
    revalidatePath("/siswa/notifikasi");
    revalidatePath("/siswa/dashboard");
  }
  return Response.json(result, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
