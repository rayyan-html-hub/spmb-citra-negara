import { describe, expect, it } from "vitest";
import {
  calculateReportMetrics,
  escapeSpreadsheetFormula,
  parseReportPeriod,
} from "./report-rules";

describe("report calculations", () => {
  it("calculates funnel, cohort, quota and major percentages", () => {
    const report = calculateReportMetrics({
      totalRegistrants: 480,
      validDocuments: 360,
      paidRegistrations: 320,
      tkaParticipants: 300,
      passedRegistrations: 240,
      quota: 240,
      previousRegistrants: 400,
      majorCounts: [
        { code: "RPL", name: "Rekayasa Perangkat Lunak", count: 260 },
        { code: "TKJ", name: "Teknik Komputer dan Jaringan", count: 220 },
      ],
    });

    expect(report.growthPercent).toBe(20);
    expect(report.tkaPercent).toBe(62.5);
    expect(report.passPercent).toBe(80);
    expect(report.quotaPercent).toBe(100);
    expect(report.majorCounts.map(({ percentage }) => percentage)).toEqual([
      54.2,
      45.8,
    ]);
    expect(report.unpaidTestCount).toBe(20);
    expect(report.funnel.map(({ value }) => value)).toEqual([
      480,
      360,
      320,
      300,
      240,
    ]);
  });

  it("returns zero percentages for empty denominators", () => {
    const report = calculateReportMetrics({
      totalRegistrants: 0,
      validDocuments: 0,
      paidRegistrations: 0,
      tkaParticipants: 0,
      passedRegistrations: 0,
      quota: 0,
      previousRegistrants: 0,
      majorCounts: [],
    });
    expect(report.tkaPercent).toBe(0);
    expect(report.passPercent).toBe(0);
    expect(report.quotaPercent).toBe(0);
  });

  it("does not recommend a negative number when tests exceed paid registrations", () => {
    const report = calculateReportMetrics({
      totalRegistrants: 10,
      validDocuments: 10,
      paidRegistrations: 4,
      tkaParticipants: 5,
      passedRegistrations: 3,
      quota: 10,
      previousRegistrants: 0,
      majorCounts: [],
    });

    expect(report.unpaidTestCount).toBe(0);
  });

  it("validates date ranges and rejects impossible dates", () => {
    expect(parseReportPeriod({ from: "2027-01-01", to: "2027-01-24" })).toEqual({
      gte: new Date("2026-12-31T17:00:00.000Z"),
      lt: new Date("2027-01-24T17:00:00.000Z"),
    });
    expect(() =>
      parseReportPeriod({ from: "2027-02-30", to: "2027-03-01" }),
    ).toThrow("Periode laporan tidak valid.");
    expect(() =>
      parseReportPeriod({ from: "2027-01-25", to: "2027-01-24" }),
    ).toThrow("Tanggal awal harus sama atau sebelum tanggal akhir.");
  });

  it("escapes formula prefixes in strings without altering ordinary text", () => {
    expect(escapeSpreadsheetFormula("=HYPERLINK(\"x\")")).toBe(
      "'=HYPERLINK(\"x\")",
    );
    expect(escapeSpreadsheetFormula(" +SUM(A1:A2)")).toBe(
      "' +SUM(A1:A2)",
    );
    expect(escapeSpreadsheetFormula("-1+1")).toBe(
      "'-1+1",
    );
    expect(escapeSpreadsheetFormula("Data pendaftaran")).toBe(
      "Data pendaftaran",
    );
  });
});
