import { Suspense } from "react";
import { requireRole } from "@/server/auth/access";
import { getReportSummary, getReportHistory } from "@/server/services/reports";
import { ReportManager } from "./report-manager";

const initialFilters = {
  from: "2027-01-01",
  to: "2027-01-24",
  reportType: "REGISTRATION" as const,
};

export default function AdminLaporanPage() {
  return (
    <Suspense fallback={<ReportsLoading />}>
      <AdminReportsContent />
    </Suspense>
  );
}

async function AdminReportsContent() {
  await requireRole("ADMIN");
  const [summary, history] = await Promise.all([
    getReportSummary(initialFilters),
    getReportHistory(),
  ]);
  return (
    <ReportManager
      initialHistory={history.map((item) => ({
        id: item.id,
        reportLabel: item.reportLabel,
        reportType: item.reportType,
        format: item.format,
        status: item.status,
        createdAt: item.createdAt,
      }))}
      initialSummary={summary}
    />
  );
}

function ReportsLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div>
        <div className="h-9 w-80 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-3 h-5 w-[36rem] max-w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-20 animate-pulse rounded-card bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="h-36 animate-pulse rounded-card bg-slate-200" key={index} />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="h-80 animate-pulse rounded-card bg-slate-200" />
        <div className="h-80 animate-pulse rounded-card bg-slate-200" />
      </div>
      <div className="h-72 animate-pulse rounded-card bg-slate-200" />
    </div>
  );
}
