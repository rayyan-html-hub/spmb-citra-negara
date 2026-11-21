"use server";

import { z } from "zod";
import { requireRole } from "@/server/auth/access";
import {
  ReportRuleError,
  reportTypeSchema,
} from "@/server/services/report-rules";
import { getReportSummary } from "@/server/services/reports";

const reportFiltersSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reportType: reportTypeSchema,
});

export async function getReportSummaryAction(input: {
  from: string;
  to: string;
  reportType: string;
}) {
  await requireRole("ADMIN");
  const parsed = reportFiltersSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Filter laporan tidak valid.",
    };
  }
  try {
    return {
      success: true as const,
      summary: await getReportSummary(parsed.data),
    };
  } catch (error) {
    if (error instanceof ReportRuleError) {
      return { success: false as const, message: error.message };
    }
    throw error;
  }
}
