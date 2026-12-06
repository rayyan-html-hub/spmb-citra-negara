import { Suspense } from "react";
import { requireRole } from "@/server/auth/access";
import { getSettingsPageData } from "@/server/services/settings";
import { SettingsManager } from "./settings-manager";

type SettingsSearchParams = Promise<{ tab?: string | string[] }>;

export default function AdminPengaturanPage({
  searchParams,
}: {
  searchParams: SettingsSearchParams;
}) {
  return (
    <Suspense fallback={<SettingsLoading />}>
      <SettingsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SettingsContent({
  searchParams,
}: {
  searchParams: SettingsSearchParams;
}) {
  const access = await requireRole("ADMIN");
  const [query, data] = await Promise.all([
    searchParams,
    getSettingsPageData(),
  ]);
  const tab = Array.isArray(query.tab) ? query.tab[0] : query.tab;
  return (
    <SettingsManager actorId={access.user.id} data={data} initialTab={tab} />
  );
}

function SettingsLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div>
        <div className="h-9 w-72 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-3 h-5 w-[32rem] max-w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-14 animate-pulse rounded-card bg-slate-200" />
      <div className="h-80 animate-pulse rounded-card bg-slate-200" />
    </div>
  );
}
