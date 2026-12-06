import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { listMajors } from "@/server/services/majors";
import {
  calculateReportMetrics,
  parseReportPeriod,
  reportTypeSchema,
  reportTypeLabels,
  type ReportPeriod,
  type ReportType,
} from "@/server/services/report-rules";
import { paymentFailureReasonLabels } from "@/server/services/payment-rules";

export type ReportFilters = ReportPeriod & { reportType: ReportType };
export type ReportValue = string | number | Date | null;
export type ReportRow = Record<string, ReportValue>;

export type ReportColumn = {
  key: string;
  label: string;
  width: number;
};

export const reportColumns: Record<ReportType, ReportColumn[]> = {
  REGISTRATION: [
    { key: "registrationNumber", label: "Nomor pendaftaran", width: 23 },
    { key: "name", label: "Nama", width: 30 },
    { key: "major", label: "Jurusan", width: 15 },
    { key: "status", label: "Status", width: 20 },
    { key: "registeredAt", label: "Tanggal daftar", width: 22 },
  ],
  VERIFICATION: [
    { key: "registrationNumber", label: "Nomor pendaftaran", width: 23 },
    { key: "name", label: "Nama", width: 30 },
    { key: "verifiedDocuments", label: "Berkas terverifikasi", width: 20 },
    { key: "status", label: "Status berkas", width: 20 },
    { key: "reviewedAt", label: "Tanggal verifikasi", width: 22 },
  ],
  TEST: [
    { key: "registrationNumber", label: "Nomor pendaftaran", width: 23 },
    { key: "name", label: "Nama", width: 30 },
    { key: "major", label: "Jurusan", width: 15 },
    { key: "score", label: "Nilai akhir", width: 16 },
    { key: "status", label: "Status penilaian", width: 18 },
    { key: "submittedAt", label: "Tanggal penilaian", width: 22 },
  ],
  SELECTION: [
    { key: "rank", label: "Peringkat", width: 13 },
    { key: "registrationNumber", label: "Nomor pendaftaran", width: 23 },
    { key: "name", label: "Nama", width: 30 },
    { key: "major", label: "Jurusan", width: 15 },
    { key: "score", label: "Nilai", width: 14 },
    { key: "result", label: "Hasil", width: 16 },
    { key: "publishedAt", label: "Tanggal publikasi", width: 22 },
  ],
  PAYMENT: [
    { key: "invoice", label: "Invoice", width: 25 },
    { key: "registrationNumber", label: "Nomor pendaftaran", width: 23 },
    { key: "name", label: "Nama", width: 30 },
    { key: "amount", label: "Nominal (Rp)", width: 18 },
    { key: "method", label: "Metode", width: 20 },
    { key: "status", label: "Status", width: 18 },
    { key: "failedReason", label: "Alasan pembayaran gagal", width: 26 },
    { key: "failedCount", label: "Pembayaran gagal (jumlah)", width: 24 },
    { key: "failedAmount", label: "Pembayaran gagal (nominal Rp)", width: 28 },
    { key: "netIncome", label: "Pemasukan bersih (Rp)", width: 24 },
    { key: "paidAt", label: "Tanggal bayar", width: 22 },
  ],
  ANNOUNCEMENT: [
    { key: "title", label: "Judul pengumuman", width: 40 },
    { key: "category", label: "Kategori", width: 18 },
    { key: "target", label: "Target penerima", width: 24 },
    { key: "status", label: "Status", width: 18 },
    { key: "publishedAt", label: "Tanggal tayang", width: 22 },
    { key: "sent", label: "Terkirim", width: 14 },
    { key: "read", label: "Dibaca", width: 14 },
  ],
};

const reportHistoryLabels: Partial<Record<ReportType, string>> = {
  REGISTRATION: "Data pendaftaran",
  SELECTION: "Rekap seleksi Gelombang 1",
  PAYMENT: "Transaksi pembayaran",
};

function registrationWhere(
  waveId: string,
  period: { gte: Date; lt: Date },
): Prisma.RegistrationWhereInput {
  return {
    waveId,
    createdAt: period,
  };
}

export async function getReportSummary(filters: ReportFilters) {
  const period = parseReportPeriod(filters);
  const wave = await prisma.wave.findFirst({
    where: { sequence: 1 },
    select: { id: true },
  });
  if (!wave) throw new Error("Gelombang 1 belum dikonfigurasi.");
  const cohortWhere = registrationWhere(wave.id, period);
  const [
    registrations,
    paidInvoices,
    completedTests,
    passedResults,
    majors,
    previousSetting,
  ] = await Promise.all([
    prisma.registration.findMany({
      where: cohortWhere,
      select: {
        id: true,
        primaryMajor: { select: { code: true, name: true } },
        documents: { select: { status: true } },
      },
    }),
    prisma.invoice.findMany({
      where: { status: "PAID", registration: cohortWhere },
      select: { registrationId: true },
    }),
    prisma.eligibilityAssessment.findMany({
      where: {
        calculatedAt: period,
        registration: cohortWhere,
      },
      distinct: ["registrationId"],
      select: { registrationId: true },
    }),
    prisma.selectionResult.findMany({
      where: {
        status: "PASS",
        publishedAt: period,
        registration: cohortWhere,
      },
      distinct: ["registrationId"],
      select: { registrationId: true },
    }),
    listMajors({ activeOnly: true }),
    prisma.siteSetting.findUnique({
      where: { key: "report_previous_year_registrants" },
      select: { value: true },
    }),
  ]);
  const majorCounts = new Map(
    majors.map((major) => [major.code, { name: major.name, count: 0 }]),
  );
  let validDocuments = 0;
  for (const registration of registrations) {
    const current = majorCounts.get(registration.primaryMajor.code) ?? {
      name: registration.primaryMajor.name,
      count: 0,
    };
    current.count += 1;
    majorCounts.set(registration.primaryMajor.code, current);
    if (
      registration.documents.length === 5 &&
      registration.documents.every((document) => document.status === "VERIFIED")
    ) {
      validDocuments += 1;
    }
  }
  const paidRegistrations = new Set(
    paidInvoices.map((invoice) => invoice.registrationId),
  ).size;
  const previousRegistrants = Number(previousSetting?.value ?? 0);
  const metrics = calculateReportMetrics({
    totalRegistrants: registrations.length,
    validDocuments,
    paidRegistrations,
    tkaParticipants: completedTests.length,
    passedRegistrations: passedResults.length,
    quota: majors.reduce((total, major) => total + major.quota, 0),
    previousRegistrants:
      Number.isFinite(previousRegistrants) && previousRegistrants >= 0
        ? previousRegistrants
        : 0,
    majorCounts: majors.map((major) => ({
      code: major.code,
      name: major.name,
      count: majorCounts.get(major.code)?.count ?? 0,
    })),
  });
  return {
    ...metrics,
    period: filters,
  };
}

export async function getReportHistory(take = 8) {
  const exports = await prisma.reportExport.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: {
      requestedBy: { select: { name: true } },
    },
  });
  return exports.map((record) => {
    const reportType = reportTypeSchema.safeParse(record.reportType);
    const reportLabel = reportType.success
      ? reportHistoryLabels[reportType.data] ?? reportTypeLabels[reportType.data]
      : record.reportType;
    return {
      ...record,
      reportLabel,
      requestedByName: record.requestedBy.name,
    };
  });
}

export async function getReportRowsPage(
  reportType: ReportType,
  filters: ReportFilters,
  offset: number,
  limit: number,
): Promise<ReportRow[]> {
  const period = parseReportPeriod(filters);
  const wave = await prisma.wave.findFirst({
    where: { sequence: 1 },
    select: { id: true },
  });
  if (!wave) throw new Error("Gelombang 1 belum dikonfigurasi.");
  const cohortWhere = registrationWhere(wave.id, period);

  if (reportType === "REGISTRATION") {
    const rows = await prisma.registration.findMany({
      where: cohortWhere,
      orderBy: { createdAt: "asc" },
      skip: offset,
      take: limit,
      select: {
        registrationNumber: true,
        status: true,
        createdAt: true,
        applicant: { select: { fullName: true } },
        primaryMajor: { select: { code: true } },
      },
    });
    return rows.map((row) => ({
      registrationNumber: row.registrationNumber,
      name: row.applicant.fullName,
      major: row.primaryMajor.code,
      status: row.status,
      registeredAt: row.createdAt,
    }));
  }

  if (reportType === "VERIFICATION") {
    const rows = await prisma.registration.findMany({
      where: cohortWhere,
      orderBy: { createdAt: "asc" },
      skip: offset,
      take: limit,
      select: {
        registrationNumber: true,
        documents: {
          select: { status: true, reviews: { select: { reviewedAt: true } } },
        },
        applicant: { select: { fullName: true } },
      },
    });
    return rows.map((row) => {
      const verifiedCount = row.documents.filter(
        (document) => document.status === "VERIFIED",
      ).length;
      const needsRevision = row.documents.some(
        (document) =>
          document.status === "NEEDS_REVISION" || document.status === "REJECTED",
      );
      const reviewedAt = row.documents
        .flatMap((document) => document.reviews.map((review) => review.reviewedAt))
        .sort((left, right) => right.getTime() - left.getTime())[0];
      return {
        registrationNumber: row.registrationNumber,
        name: row.applicant.fullName,
        verifiedDocuments: verifiedCount,
        status: needsRevision
          ? "Perlu revisi"
          : verifiedCount === 5
            ? "Terverifikasi"
            : "Menunggu",
        reviewedAt: reviewedAt ?? null,
      };
    });
  }

  if (reportType === "TEST") {
    const rows = await prisma.eligibilityAssessment.findMany({
      where: {
        registration: cohortWhere,
        calculatedAt: period,
      },
      orderBy: [{ calculatedAt: "asc" }, { id: "asc" }],
      skip: offset,
      take: limit,
      select: {
        finalScore: true,
        calculatedAt: true,
        status: true,
        registration: {
          select: {
            registrationNumber: true,
            applicant: { select: { fullName: true } },
            primaryMajor: { select: { code: true } },
          },
        },
      },
    });
    return rows.map((row) => ({
      registrationNumber: row.registration.registrationNumber,
      name: row.registration.applicant.fullName,
      major: row.registration.primaryMajor.code,
      score: row.finalScore,
      status: row.status === "ELIGIBLE" || row.status === "INELIGIBLE"
        ? "Selesai"
        : row.status,
      submittedAt: row.calculatedAt,
    }));
  }

  if (reportType === "SELECTION") {
    const rows = await prisma.selectionResult.findMany({
      where: {
        registration: cohortWhere,
        publishedAt: period,
      },
      orderBy: [{ major: { code: "asc" } }, { rank: "asc" }],
      skip: offset,
      take: limit,
      select: {
        rank: true,
        finalScore: true,
        status: true,
        publishedAt: true,
        registration: {
          select: {
            registrationNumber: true,
            applicant: { select: { fullName: true } },
          },
        },
        major: { select: { code: true } },
      },
    });
    return rows.map((row) => ({
      rank: row.rank,
      registrationNumber: row.registration.registrationNumber,
      name: row.registration.applicant.fullName,
      major: row.major.code,
      score: row.finalScore,
      result: row.status,
      publishedAt: row.publishedAt,
    }));
  }

  if (reportType === "PAYMENT") {
    const rows = await prisma.payment.findMany({
      where: {
        createdAt: period,
        invoice: { registration: cohortWhere },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: offset,
      take: limit,
      select: {
        amount: true,
        method: true,
        status: true,
        failedReason: true,
        paidAt: true,
        invoice: {
          select: {
            invoiceNumber: true,
            registration: {
              select: {
                registrationNumber: true,
                applicant: { select: { fullName: true } },
              },
            },
          },
        },
      },
    });
    return rows.map((row) => ({
      invoice: row.invoice.invoiceNumber,
      registrationNumber: row.invoice.registration.registrationNumber,
      name: row.invoice.registration.applicant.fullName,
      amount: row.amount,
      method: row.method ?? "—",
      status: row.status,
      failedReason: row.failedReason
        ? paymentFailureReasonLabels[row.failedReason]
        : "—",
      failedCount: row.status === "FAILED" ? 1 : 0,
      failedAmount: row.status === "FAILED" ? row.amount : 0,
      netIncome: row.status === "PAID" ? row.amount : 0,
      paidAt: row.paidAt,
    }));
  }

  const rows = await prisma.announcement.findMany({
    where: { createdAt: period },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: offset,
    take: limit,
    select: {
      id: true,
      title: true,
      category: true,
      targetType: true,
      targetValue: true,
      status: true,
      publishedAt: true,
      _count: { select: { recipients: true } },
    },
  });
  const reads = rows.length
    ? await prisma.announcementRecipient.groupBy({
        by: ["announcementId"],
        where: {
          announcementId: { in: rows.map(({ id }) => id) },
          readAt: { not: null },
        },
        _count: { _all: true },
      })
    : [];
  const readById = new Map(
    reads.map(({ announcementId, _count }) => [announcementId, _count._all]),
  );
  return rows.map((row) => ({
    title: row.title,
    category: row.category,
    target: `${row.targetType}${row.targetValue ? ` · ${row.targetValue}` : ""}`,
    status: row.status,
    publishedAt: row.publishedAt,
    sent: row._count.recipients,
    read: readById.get(row.id) ?? 0,
  }));
}

export async function createReportExport(
  requestedById: string,
  filters: ReportFilters,
  format: "PDF" | "XLSX" | "CSV",
) {
  const report = await prisma.$transaction(async (transaction) => {
    const created = await transaction.reportExport.create({
      data: {
        requestedById,
        reportType: filters.reportType,
        format,
        status: "PROCESSING",
        filters: {
          from: filters.from,
          to: filters.to,
          reportType: filters.reportType,
        },
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: requestedById,
        action: "EXPORT",
        entity: "ReportExport",
        entityId: created.id,
        changes: {
          reportType: filters.reportType,
          format,
          from: filters.from,
          to: filters.to,
        },
      },
    });
    return created;
  });
  return report;
}

export async function finishReportExport(id: string, success: boolean) {
  await prisma.$transaction(async (transaction) => {
    const record = await transaction.reportExport.findUniqueOrThrow({
      where: { id },
      select: { requestedById: true },
    });
    const status = success ? "COMPLETED" : "FAILED";
    await transaction.reportExport.update({
      where: { id },
      data: {
        status,
        completedAt: success ? new Date() : null,
        errorMessage: success ? null : "Proses ekspor gagal.",
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: record.requestedById,
        action: "EXPORT",
        entity: "ReportExport",
        entityId: id,
        changes: { status },
      },
    });
  });
}

export async function findReportExportForDownload(id: string) {
  return prisma.reportExport.findUnique({
    where: { id },
    select: {
      reportType: true,
      format: true,
      filters: true,
    },
  });
}
