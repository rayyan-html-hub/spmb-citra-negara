import { z } from "zod";

export const reportTypeSchema = z.enum([
  "REGISTRATION",
  "VERIFICATION",
  "TEST",
  "SELECTION",
  "PAYMENT",
  "ANNOUNCEMENT",
]);

export type ReportType = z.infer<typeof reportTypeSchema>;

export const reportTypeLabels: Record<ReportType, string> = {
  REGISTRATION: "Pendaftaran",
  VERIFICATION: "Verifikasi",
  TEST: "Tes",
  SELECTION: "Seleksi",
  PAYMENT: "Pembayaran",
  ANNOUNCEMENT: "Pengumuman",
};

export type ReportPeriod = { from: string; to: string };

export function parseReportPeriod(value: ReportPeriod) {
  const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const from = dateSchema.safeParse(value.from);
  const to = dateSchema.safeParse(value.to);
  if (!from.success || !to.success) {
    throw new ReportRuleError("Periode laporan tidak valid.");
  }
  const isCalendarDate = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day))
      .toISOString()
      .slice(0, 10) === date;
  };
  if (!isCalendarDate(from.data) || !isCalendarDate(to.data)) {
    throw new ReportRuleError("Periode laporan tidak valid.");
  }
  const start = new Date(`${from.data}T00:00:00.000+07:00`);
  const end = new Date(`${to.data}T00:00:00.000+07:00`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start.getTime() > end.getTime()
  ) {
    throw new ReportRuleError(
      "Tanggal awal harus sama atau sebelum tanggal akhir.",
    );
  }
  const rangeLength = end.getTime() - start.getTime();
  if (rangeLength > 366 * 24 * 60 * 60 * 1000) {
    throw new ReportRuleError("Rentang laporan maksimal 366 hari.");
  }
  return {
    gte: start,
    lt: new Date(end.getTime() + 24 * 60 * 60 * 1000),
  };
}

export class ReportRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportRuleError";
  }
}

export function percentage(numerator: number, denominator: number) {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function calculateReportMetrics(input: {
  totalRegistrants: number;
  validDocuments: number;
  paidRegistrations: number;
  tkaParticipants: number;
  passedRegistrations: number;
  quota: number;
  previousRegistrants: number;
  majorCounts: { code: string; name: string; count: number }[];
}) {
  const unpaidTestCount = Math.max(
    input.paidRegistrations - input.tkaParticipants,
    0,
  );
  return {
    ...input,
    growthPercent: percentage(
      input.totalRegistrants - input.previousRegistrants,
      input.previousRegistrants,
    ),
    tkaPercent: percentage(input.tkaParticipants, input.totalRegistrants),
    passPercent: percentage(input.passedRegistrations, input.tkaParticipants),
    quotaPercent: percentage(
      Math.min(input.passedRegistrations, input.quota),
      input.quota,
    ),
    majorCounts: input.majorCounts.map((major) => ({
      ...major,
      percentage: percentage(major.count, input.totalRegistrants),
    })),
    unpaidTestCount,
    funnel: [
      { label: "Pendaftaran", value: input.totalRegistrants },
      { label: "Berkas valid", value: input.validDocuments },
      { label: "Pembayaran lunas", value: input.paidRegistrations },
      { label: "Tes selesai", value: input.tkaParticipants },
      { label: "Lulus", value: input.passedRegistrations },
    ],
  };
}

export function escapeSpreadsheetFormula(value: string) {
  return /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
}
