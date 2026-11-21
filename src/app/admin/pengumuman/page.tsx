import { Suspense } from "react";
import { requireRole } from "@/server/auth/access";
import { getAdminAnnouncementsData } from "@/server/services/announcements";
import { AnnouncementManager } from "./announcement-manager";

export default function AdminPengumumanPage() {
  return (
    <Suspense fallback={<AnnouncementsLoading />}>
      <AdminAnnouncementsContent />
    </Suspense>
  );
}

async function AdminAnnouncementsContent() {
  await requireRole("ADMIN");
  const data = await getAdminAnnouncementsData();
  return (
    <AnnouncementManager
      defaultWaveId={data.defaultWaveId}
      initialAnnouncements={data.announcements}
      majors={data.majors}
      summary={data.summary}
      waves={data.waves}
    />
  );
}

function AnnouncementsLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div>
        <div className="h-9 w-72 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-3 h-5 w-[32rem] max-w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-[34rem] animate-pulse rounded-card bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="h-36 animate-pulse rounded-card bg-slate-200" key={index} />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-card bg-slate-200" />
    </div>
  );
}
