"use client";

import { Download, FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { ReportExportStatus, ReportFormat } from "@/generated/prisma/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reportTypeLabels, type ReportType } from "@/server/services/report-rules";
import type { getReportSummary } from "@/server/services/reports";
import { getReportSummaryAction } from "./actions";
import { FunnelChart, MajorChart } from "./report-charts";

type Summary = Awaited<ReturnType<typeof getReportSummary>>;
type HistoryEntry = {
  id: string;
  reportLabel: string;
  reportType: string;
  format: ReportFormat;
  status: ReportExportStatus;
  createdAt: Date;
};

const reportTypes: { value: ReportType; label: string }[] = [
  { value: "REGISTRATION", label: reportTypeLabels.REGISTRATION },
  { value: "VERIFICATION", label: reportTypeLabels.VERIFICATION },
  { value: "TEST", label: reportTypeLabels.TEST },
  { value: "SELECTION", label: reportTypeLabels.SELECTION },
  { value: "PAYMENT", label: reportTypeLabels.PAYMENT },
  { value: "ANNOUNCEMENT", label: reportTypeLabels.ANNOUNCEMENT },
];

function formatNumber(value: number) {
  return value.toLocaleString("id-ID");
}

function formatPercent(value: number) {
  return value.toLocaleString("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(value)
    .replace(".", ":");
}

function formatLabel(format: ReportFormat) {
  return format === "XLSX" ? "Excel" : format;
}

function statusLabel(status: ReportExportStatus) {
  if (status === "COMPLETED") return "Selesai";
  if (status === "FAILED") return "Gagal";
  return "Siap diunduh";
}

function statusClass(status: ReportExportStatus) {
  if (status === "COMPLETED") return "bg-light text-dark";
  if (status === "FAILED") return "bg-red-50 text-red-700";
  return "bg-amber-100 text-amber-800";
}

function exportUrl(
  format: ReportFormat,
  filters: { from: string; to: string; reportType: ReportType },
) {
  const query = new URLSearchParams({
    format,
    from: filters.from,
    to: filters.to,
    reportType: filters.reportType,
  });
  return `/api/admin/reports/export?${query.toString()}`;
}

function reportDateRange(from: string, to: string) {
  const fromDate = new Date(`${from}T00:00:00+07:00`);
  const toDate = new Date(`${to}T00:00:00+07:00`);
  const month = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    month: "long",
    year: "numeric",
  });
  const day = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
  });
  return `${day.format(fromDate)}–${day.format(toDate)} ${month.format(toDate)}`;
}

export function ReportManager({
  initialSummary,
  initialHistory,
}: {
  initialSummary: Summary;
  initialHistory: HistoryEntry[];
}) {
  const router = useRouter();
  const [summary, setSummary] = useState(initialSummary);
  const [from, setFrom] = useState("2027-01-01");
  const [to, setTo] = useState("2027-01-24");
  const [reportType, setReportType] = useState<ReportType>("REGISTRATION");
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const filters = { from, to, reportType };

  function applyFilters() {
    setMessage("");
    startTransition(async () => {
      const result = await getReportSummaryAction(filters);
      if (!result.success) {
        setMessage(result.message);
        return;
      }
      setSummary(result.summary);
      router.refresh();
    });
  }

  const percentGrowth = summary.growthPercent >= 0 ? "+" : "";
  const reportHistory = initialHistory;

  return (
    <div className="space-y-6">
      <PageHeader
        description="Ringkasan funnel penerimaan · Data per 24 Januari 2027, 10.00 WIB"
        title="Laporan & Analitik"
      />

      <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-ink">Dari tanggal</span>
            <Input onChange={(event) => setFrom(event.target.value)} type="date" value={from} />
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-ink">Sampai tanggal</span>
            <Input onChange={(event) => setTo(event.target.value)} type="date" value={to} />
          </label>
        </div>
        <label className="block xl:w-56">
          <span className="mb-2 block text-sm font-medium text-ink">Jenis laporan</span>
          <Select
              onChange={(event) => {
                const selected = reportTypes.find(
                  (option) => option.value === event.target.value,
                );
                if (selected) setReportType(selected.value);
              }}
            value={reportType}
          >
              {reportTypes.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
            ))}
          </Select>
        </label>
        <Button disabled={isPending} onClick={applyFilters} variant="secondary">
          <RefreshCw aria-hidden="true" size={16} />
          Terapkan filter
        </Button>
      </div>
      <p className="text-sm text-muted">
        Periode aktif: {reportDateRange(summary.period.from, summary.period.to)}
      </p>
      {message && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {message}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          detail={`${percentGrowth}${formatPercent(summary.growthPercent)}% vs ${formatNumber(summary.previousRegistrants)} tahun lalu · ${summary.yearComparison.previousAcademicYear}`}
          icon={<FileText aria-hidden="true" size={18} />}
          label="Total pendaftar"
          value={formatNumber(summary.totalRegistrants)}
        />
        <MetricCard
          detail={`${formatPercent(summary.tkaPercent)}% dari pendaftar`}
          icon={<FileSpreadsheet aria-hidden="true" size={18} />}
          label="Mengikuti TKA"
          value={formatNumber(summary.tkaParticipants)}
        />
        <MetricCard
          detail={`${formatPercent(summary.passPercent)}% peserta tes`}
          icon={<FileText aria-hidden="true" size={18} />}
          label="Lulus seleksi"
          value={formatNumber(summary.passedRegistrations)}
        />
        <MetricCard
          detail={`${formatNumber(summary.passedRegistrations)} dari ${formatNumber(summary.quota)} kursi`}
          icon={<Download aria-hidden="true" size={18} />}
          label="Kuota terisi"
          value={`${formatPercent(summary.quotaPercent)}%`}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <a
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-green px-4 py-2 text-sm font-semibold text-white hover:bg-side"
          href={exportUrl("PDF", filters)}
          onClick={() => window.setTimeout(() => router.refresh(), 1500)}
        >
          <FileText aria-hidden="true" size={16} />
          Unduh PDF
        </a>
        <a
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-bg"
          href={exportUrl("XLSX", filters)}
          onClick={() => window.setTimeout(() => router.refresh(), 1500)}
        >
          <FileSpreadsheet aria-hidden="true" size={16} />
          Unduh Excel
        </a>
        <a
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-bg"
          href={exportUrl("CSV", { ...filters, reportType: "SELECTION" })}
          onClick={() => window.setTimeout(() => router.refresh(), 1500)}
        >
          <Download aria-hidden="true" size={16} />
          Unduh CSV
        </a>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-ink">Funnel penerimaan</h2>
          <FunnelChart data={summary.funnel} />
        </Card>
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-ink">Pendaftar per jurusan</h2>
          {summary.majorCounts.length ? (
            <MajorChart data={summary.majorCounts} />
          ) : (
            <EmptyState
              className="py-8"
              description="Belum ada data pendaftar dalam rentang ini."
              title="Data jurusan belum tersedia"
            />
          )}
          <div className="mt-5 rounded-xl bg-light px-4 py-3 text-sm leading-6 text-dark">
            Rekomendasi: hubungi {formatNumber(summary.unpaidTestCount)} siswa lunas yang
            belum menyelesaikan tes untuk penjadwalan susulan.
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-col gap-2 p-6">
          <h2 className="text-lg font-semibold text-ink">Riwayat unduhan</h2>
          <p className="text-sm text-muted">
            Ekspor mengikuti filter aktif. Setiap unduhan tercatat dengan nama petugas dan waktu pembuatan.
          </p>
        </div>
        {reportHistory.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama laporan</TableHead>
                <TableHead>Format</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reportHistory.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium text-ink">{item.reportLabel}</TableCell>
                  <TableCell>{formatLabel(item.format)}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted">
                    {formatDate(item.createdAt)}
                  </TableCell>
                  <TableCell>
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusClass(item.status)}`}>
                      {statusLabel(item.status)}
                    </span>
                  </TableCell>
                  <TableCell>
                    {item.status === "FAILED" ? (
                      <span className="text-sm text-muted">—</span>
                    ) : (
                      <a
                        className="inline-flex items-center gap-2 text-sm font-medium text-green hover:underline"
                        href={`/api/admin/reports/export?historyId=${encodeURIComponent(item.id)}`}
                        onClick={() => window.setTimeout(() => router.refresh(), 1500)}
                      >
                        Unduh <Download aria-hidden="true" size={15} />
                      </a>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            description="Riwayat akan bertambah setiap kali laporan diekspor."
            title="Belum ada unduhan"
          />
        )}
      </Card>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted">{label}</p>
        <span className="text-green">{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-ink">{value}</p>
      <p className="mt-3 text-xs text-muted">{detail}</p>
    </Card>
  );
}
