import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type {
  ReportColumn,
  ReportFilters,
  ReportRow,
} from "@/server/services/reports";
import { reportTypeLabels, type ReportType } from "@/server/services/report-rules";

const styles = StyleSheet.create({
  page: {
    padding: 28,
    fontFamily: "Helvetica",
    fontSize: 8,
    color: "#0F172A",
  },
  title: { fontSize: 16, fontWeight: 700, marginBottom: 4 },
  subtitle: { color: "#64748B", marginBottom: 16 },
  table: { width: "100%", borderTop: "1px solid #E2E8F0" },
  row: {
    flexDirection: "row",
    borderBottom: "1px solid #E2E8F0",
    minHeight: 24,
    alignItems: "center",
  },
  head: { backgroundColor: "#DCFCE7", fontWeight: 700 },
  cell: { padding: 5, flexGrow: 1, flexBasis: 0, overflow: "hidden" },
  footer: { position: "absolute", bottom: 14, left: 28, color: "#64748B" },
});

function displayValue(value: unknown) {
  if (value === null || value === undefined) return "—";
  if (value instanceof Date) {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "short",
      timeStyle: "short",
    }).format(value);
  }
  return String(value);
}

export function buildReportPdfDocument({
  reportType,
  filters,
  columns,
  rows,
  generatedAt,
}: {
  reportType: ReportType;
  filters: ReportFilters;
  columns: ReportColumn[];
  rows: ReportRow[];
  generatedAt: Date;
}) {
  const pages = Array.from(
    { length: Math.max(1, Math.ceil(rows.length / 24)) },
    (_, index) => rows.slice(index * 24, (index + 1) * 24),
  );
  return (
    <Document title={`${reportTypeLabels[reportType]} SPMB 2027/2028`}>
      {pages.map((pageRows, pageIndex) => (
        <Page key={pageIndex} orientation="landscape" size="A4" style={styles.page}>
          <Text style={styles.title}>
            Laporan {reportTypeLabels[reportType]} · SPMB 2027/2028
          </Text>
          <Text style={styles.subtitle}>
            Periode {filters.from}–{filters.to} · Halaman {pageIndex + 1}/{pages.length}
          </Text>
          <View style={styles.table}>
            <View style={[styles.row, styles.head]}>
              {columns.map((column) => (
                <Text key={column.key} style={styles.cell}>
                  {column.label}
                </Text>
              ))}
            </View>
            {pageRows.map((row, rowIndex) => (
              <View key={rowIndex} style={styles.row}>
                {columns.map((column) => (
                  <Text key={column.key} style={styles.cell}>
                    {displayValue(row[column.key])}
                  </Text>
                ))}
              </View>
            ))}
          </View>
          <Text fixed style={styles.footer}>
            Dibuat {new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "long",
              timeStyle: "short",
            }).format(generatedAt)}
          </Text>
        </Page>
      ))}
    </Document>
  );
}
