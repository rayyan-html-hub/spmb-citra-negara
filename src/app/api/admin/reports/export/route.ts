import { once } from "node:events";
import { PassThrough, Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import ExcelJS from "exceljs";
import { z } from "zod";
import { renderToStream } from "@react-pdf/renderer";
import {
  AuthorizationError,
  requireRole,
} from "@/server/auth/access";
import { buildReportPdfDocument } from "@/server/reports/report-pdf";
import {
  escapeSpreadsheetFormula,
  parseReportPeriod,
  reportTypeLabels,
  ReportRuleError,
  reportTypeSchema,
} from "@/server/services/report-rules";
import {
  createReportExport,
  findReportExportForDownload,
  finishReportExport,
  getReportRowsPage,
  reportColumns,
  type ReportFilters,
  type ReportRow,
  type ReportValue,
} from "@/server/services/reports";

const pageSize = 500;
const reportFormatSchema = z.enum(["PDF", "XLSX", "CSV"]);

function authorizationResponse(error: unknown) {
  if (!(error instanceof AuthorizationError)) return null;
  const status = error.reason === "UNAUTHENTICATED" ? 401 : 403;
  return Response.json(
    { message: "Anda tidak memiliki akses." },
    { status },
  );
}

function readSavedFilters(value: unknown): ReportFilters | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const filter = value as Record<string, unknown>;
  const reportType = reportTypeSchema.safeParse(filter.reportType);
  if (
    !reportType.success ||
    typeof filter.from !== "string" ||
    typeof filter.to !== "string"
  ) {
    return null;
  }
  return {
    reportType: reportType.data,
    from: filter.from,
    to: filter.to,
  };
}

function displayValue(value: ReportValue) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "short",
      timeStyle: "short",
    }).format(value);
  }
  return String(value);
}

function csvCell(value: ReportValue) {
  const text =
    typeof value === "string" ? escapeSpreadsheetFormula(value) : displayValue(value);
  return `"${text.replaceAll('"', '""')}"`;
}

async function forEachReportRow(
  filters: ReportFilters,
  callback: (row: ReportRow) => Promise<void>,
) {
  let offset = 0;
  while (true) {
    const rows = await getReportRowsPage(
      filters.reportType,
      filters,
      offset,
      pageSize,
    );
    if (!rows.length) return;
    for (const row of rows) await callback(row);
    offset += rows.length;
    if (rows.length < pageSize) return;
  }
}

async function writeCsv(output: PassThrough, filters: ReportFilters) {
  const write = async (value: string) => {
    if (!output.write(Buffer.from(value, "utf8"))) await once(output, "drain");
  };
  const columns = reportColumns[filters.reportType];
  await write("\uFEFF");
  await write(`${columns.map(({ label }) => csvCell(label)).join(",")}\r\n`);
  await forEachReportRow(filters, async (row) => {
    await write(
      `${columns.map(({ key }) => csvCell(row[key] ?? null)).join(",")}\r\n`,
    );
  });
  const finished = once(output, "finish");
  output.end();
  await finished;
}

async function writeExcel(output: PassThrough, filters: ReportFilters, actorName: string) {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: false,
  });
  workbook.creator = actorName;
  workbook.created = new Date();
  const columns = reportColumns[filters.reportType];
  const sheet = workbook.addWorksheet(reportTypeLabels[filters.reportType]);
  sheet.columns = columns.map((column) => ({
    key: column.key,
    header: column.label,
    width: column.width,
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FF166534" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFDCFCE7" },
  };
  header.commit();
  await forEachReportRow(filters, async (row) => {
    const values = columns.map(({ key }) => {
      const value = row[key] ?? null;
      return typeof value === "string"
        ? escapeSpreadsheetFormula(value)
        : value;
    });
    const excelRow = sheet.addRow(values);
    excelRow.eachCell((cell) => {
      if (cell.value instanceof Date) {
        cell.numFmt = "dd mmm yyyy hh:mm";
      } else if (typeof cell.value === "number") {
        cell.numFmt = Number.isInteger(cell.value) ? "#,##0" : "#,##0.0";
      }
    });
    excelRow.commit();
  });
  const finished = once(output, "finish");
  await workbook.commit();
  await finished;
}

async function writePdf(output: PassThrough, filters: ReportFilters) {
  const rows: ReportRow[] = [];
  await forEachReportRow(filters, async (row) => {
    rows.push(row);
  });
  const pdfStream = await renderToStream(
    buildReportPdfDocument({
      reportType: filters.reportType,
      filters,
      columns: reportColumns[filters.reportType],
      rows,
      generatedAt: new Date(),
    }),
  );
  await pipeline(pdfStream, output);
}

export async function GET(request: Request) {
  let access;
  try {
    access = await requireRole("ADMIN");
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }

  const url = new URL(request.url);
  const historyId = url.searchParams.get("historyId");
  let format: "PDF" | "XLSX" | "CSV";
  let filters: ReportFilters | null;
  if (historyId) {
    if (historyId.length > 64) {
      return Response.json({ message: "Riwayat ekspor tidak valid." }, { status: 400 });
    }
    const prior = await findReportExportForDownload(historyId);
    if (!prior) {
      return Response.json({ message: "Riwayat ekspor tidak ditemukan." }, { status: 404 });
    }
    format = prior.format;
    filters = readSavedFilters(prior.filters);
  } else {
    const parsedFormat = reportFormatSchema.safeParse(
      url.searchParams.get("format"),
    );
    const reportType = reportTypeSchema.safeParse(
      url.searchParams.get("reportType"),
    );
    if (!parsedFormat.success || !reportType.success) {
      return Response.json({ message: "Parameter ekspor tidak valid." }, { status: 400 });
    }
    format = parsedFormat.data;
    filters = {
      reportType: reportType.data,
      from: url.searchParams.get("from") ?? "",
      to: url.searchParams.get("to") ?? "",
    };
  }
  if (!filters) {
    return Response.json({ message: "Filter laporan tersimpan tidak valid." }, { status: 400 });
  }
  try {
    parseReportPeriod(filters);
  } catch (error) {
    if (!(error instanceof ReportRuleError)) throw error;
    return Response.json(
      { message: error.message },
      { status: 400 },
    );
  }

  const exportRecord = await createReportExport(access.user.id, filters, format);
  const output = new PassThrough({ highWaterMark: 64 * 1024 });
  void (async () => {
    try {
      if (format === "CSV") await writeCsv(output, filters);
      else if (format === "XLSX") await writeExcel(output, filters, access.user.name);
      else await writePdf(output, filters);
      await finishReportExport(exportRecord.id, true);
    } catch {
      try {
        await finishReportExport(exportRecord.id, false);
      } finally {
        output.destroy(new Error("Proses ekspor laporan gagal."));
      }
    }
  })().catch(() => {
    output.destroy(new Error("Proses ekspor laporan gagal."));
  });

  const extension = format === "XLSX" ? "xlsx" : format.toLowerCase();
  const contentType =
    format === "PDF"
      ? "application/pdf"
      : format === "XLSX"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv; charset=utf-8";
  const filename = `laporan-${filters.reportType.toLowerCase()}-${filters.from}-${filters.to}.${extension}`;
  return new Response(
    Readable.toWeb(output) as ReadableStream<Uint8Array>,
    {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
