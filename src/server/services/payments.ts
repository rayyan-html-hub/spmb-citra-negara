import type { Prisma } from "@/generated/prisma/client";
import { createReconciliationNumber } from "@/config/site";
import { prisma } from "@/server/db";
import {
  PaymentRuleError,
  PROOF_REFERENCE_PREFIX,
  activePaymentMethods,
  calculateFeeTotal,
  defaultFees,
  deriveTransactionStatus,
  feeSettingKeys,
  formatRupiah,
  isAwaitingProof,
  paymentFailureReasonLabels,
  paymentMethodLabel,
  reconcilePayments,
  type ActivePaymentMethod,
  type PaymentFailureReason,
  type TransactionFilters,
  type TransactionStatusKey,
} from "@/server/services/payment-rules";

export const TRANSACTION_PAGE_SIZE = 10;

export type TransactionRow = {
  paymentId: string;
  invoiceId: string;
  invoiceNumber: string;
  registrationNumber: string;
  name: string;
  majorCode: string | null;
  methodLabel: string;
  amount: number;
  status: TransactionStatusKey;
  providerReference: string | null;
  dueAt: Date | null;
  paidAt: Date | null;
  failedReason: PaymentFailureReason | null;
  failedNote: string | null;
  failedAt: Date | null;
  receiptId: string | null;
  receiptNumber: string | null;
};

export type AwaitingProof = {
  paymentId: string;
  invoiceNumber: string;
  registrationNumber: string;
  name: string;
  amount: number;
  reference: string;
  submittedAt: Date;
  fileName: string | null;
  fileSizeLabel: string | null;
};

export async function failPayment(input: {
  actorId: string;
  paymentId: string;
  reason: PaymentFailureReason;
  note: string;
  requireAwaitingProof?: boolean;
}) {
  await prisma.$transaction(
    async (transaction) => {
      const payment = await transaction.payment.findUnique({
        where: { id: input.paymentId },
        include: {
          invoice: {
            select: {
              invoiceNumber: true,
              registration: {
                select: {
                  registrationNumber: true,
                  applicant: { select: { userId: true } },
                },
              },
            },
          },
        },
      });
      if (!payment) throw new PaymentRuleError("Pembayaran tidak ditemukan.");
      if (
        input.requireAwaitingProof &&
        !isAwaitingProof(payment)
      ) {
        throw new PaymentRuleError(
          "Pembayaran ini tidak lagi menunggu verifikasi bukti.",
        );
      }
      if (payment.status === "PAID") {
        throw new PaymentRuleError(
          "Pembayaran lunas tidak dapat ditandai gagal.",
        );
      }
      if (payment.status === "FAILED") {
        throw new PaymentRuleError("Pembayaran ini sudah berstatus gagal.");
      }

      const now = new Date();
      const updated = await transaction.payment.updateMany({
        where: { id: payment.id, status: payment.status },
        data: {
          status: "FAILED",
          failedReason: input.reason,
          failedNote: input.note,
          failedAt: now,
          failureMessage: input.note,
          providerReference: null,
        },
      });
      if (updated.count !== 1) {
        throw new PaymentRuleError(
          "Pembayaran telah berubah. Muat ulang halaman sebelum mencoba lagi.",
        );
      }

      await transaction.auditLog.create({
        data: {
          actorId: input.actorId,
          action: "PAYMENT_FAILED",
          entity: "Payment",
          entityId: payment.id,
          changes: {
            reason: input.reason,
            invoiceNumber: payment.invoice.invoiceNumber,
            registrationNumber: payment.invoice.registration.registrationNumber,
            amount: payment.amount,
            note: input.note,
          },
        },
      });
      await transaction.notification.create({
        data: {
          userId: payment.invoice.registration.applicant.userId,
          type: "PAYMENT",
          title:
            input.reason === "PROOF_REJECTED"
              ? "Bukti pembayaran ditolak"
              : "Pembayaran gagal",
          message: `Pembayaran ${formatRupiah(payment.amount)} untuk tagihan ${payment.invoice.invoiceNumber} gagal karena ${paymentFailureReasonLabels[input.reason]}. ${input.note} Silakan buat pembayaran baru untuk tagihan ini.`,
          href: "/siswa/pembayaran",
          metadata: {
            invoiceNumber: payment.invoice.invoiceNumber,
            status: "FAILED",
            reason: input.reason,
          },
        },
      });
    },
    { isolationLevel: "Serializable" },
  );
}

const transactionInclude = {
  invoice: {
    select: {
      invoiceNumber: true,
      status: true,
      dueAt: true,
      receipts: {
        orderBy: { issuedAt: "desc" as const },
        take: 1,
        select: { id: true, receiptNumber: true },
      },
      registration: {
        select: {
          registrationNumber: true,
          applicant: { select: { fullName: true } },
          primaryMajor: { select: { code: true } },
        },
      },
    },
  },
} satisfies Prisma.PaymentInclude;

type PaymentWithInvoice = Prisma.PaymentGetPayload<{
  include: typeof transactionInclude;
}>;

function toTransactionRow(payment: PaymentWithInvoice): TransactionRow {
  const receipt = payment.invoice.receipts[0] ?? null;
  return {
    paymentId: payment.id,
    invoiceId: payment.invoiceId,
    invoiceNumber: payment.invoice.invoiceNumber,
    registrationNumber: payment.invoice.registration.registrationNumber,
    name: payment.invoice.registration.applicant.fullName,
    majorCode: payment.invoice.registration.primaryMajor.code,
    methodLabel: paymentMethodLabel(payment.method, payment.provider),
    amount: payment.amount,
    status: deriveTransactionStatus({
      invoiceStatus: payment.invoice.status,
      paymentStatus: payment.status,
      providerReference: payment.providerReference,
      failedReason: payment.failedReason,
    }),
    providerReference: payment.providerReference,
    dueAt: payment.invoice.dueAt,
    paidAt: payment.paidAt,
    failedReason: payment.failedReason,
    failedNote: payment.failedNote,
    failedAt: payment.failedAt,
    receiptId: receipt?.id ?? null,
    receiptNumber: receipt?.receiptNumber ?? null,
  };
}

function awaitingWhere(): Prisma.PaymentWhereInput {
  return {
    status: "PENDING",
    providerReference: { startsWith: PROOF_REFERENCE_PREFIX },
  };
}

function buildTransactionWhere(
  filters: TransactionFilters,
): Prisma.PaymentWhereInput {
  const and: Prisma.PaymentWhereInput[] = [];

  if (filters.search) {
    and.push({
      OR: [
        {
          invoice: {
            invoiceNumber: { contains: filters.search, mode: "insensitive" },
          },
        },
        {
          invoice: {
            registration: {
              registrationNumber: {
                contains: filters.search,
                mode: "insensitive",
              },
            },
          },
        },
        {
          invoice: {
            registration: {
              applicant: {
                fullName: { contains: filters.search, mode: "insensitive" },
              },
            },
          },
        },
      ],
    });
  }

  if (filters.method !== "ALL") {
    and.push({ method: filters.method });
  }

  switch (filters.status) {
    case "AWAITING":
      and.push(awaitingWhere());
      break;
    case "UNPAID":
      and.push({
        status: "PENDING",
        OR: [
          { providerReference: null },
          { NOT: { providerReference: { startsWith: PROOF_REFERENCE_PREFIX } } },
        ],
      });
      break;
    case "PAID":
      and.push({ status: "PAID" });
      break;
    case "FAILED":
      and.push({ status: "FAILED" });
      break;
    default:
      break;
  }

  return and.length > 0 ? { AND: and } : {};
}

export async function listTransactions(filters: TransactionFilters) {
  const where = buildTransactionWhere(filters);
  const [total, payments] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: transactionInclude,
      orderBy: [{ updatedAt: "desc" }, { invoice: { invoiceNumber: "asc" } }],
      skip: (filters.page - 1) * TRANSACTION_PAGE_SIZE,
      take: TRANSACTION_PAGE_SIZE,
    }),
  ]);
  return {
    rows: payments.map(toTransactionRow),
    total,
    page: filters.page,
    pageSize: TRANSACTION_PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / TRANSACTION_PAGE_SIZE)),
  };
}

function readProofMeta(payload: unknown) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { fileName: null, fileSizeLabel: null };
  }
  const record = payload as Record<string, unknown>;
  const fileName =
    typeof record.proofFileName === "string" ? record.proofFileName : null;
  const sizeBytes =
    typeof record.proofFileSize === "number" ? record.proofFileSize : null;
  return {
    fileName,
    fileSizeLabel:
      sizeBytes !== null ? `${Math.max(1, Math.round(sizeBytes / 1024))} KB` : null,
  };
}

export async function getAwaitingProofs(limit = 20): Promise<AwaitingProof[]> {
  const payments = await prisma.payment.findMany({
    where: awaitingWhere(),
    orderBy: { invoice: { invoiceNumber: "asc" } },
    take: limit,
    select: {
      id: true,
      amount: true,
      providerReference: true,
      updatedAt: true,
      webhookPayload: true,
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
  return payments
    .filter((payment) => isAwaitingProof({ status: "PENDING", ...payment }))
    .map((payment) => {
      const meta = readProofMeta(payment.webhookPayload);
      return {
        paymentId: payment.id,
        invoiceNumber: payment.invoice.invoiceNumber,
        registrationNumber: payment.invoice.registration.registrationNumber,
        name: payment.invoice.registration.applicant.fullName,
        amount: payment.amount,
        reference: payment.providerReference ?? "—",
        submittedAt: payment.updatedAt,
        fileName: meta.fileName,
        fileSizeLabel: meta.fileSizeLabel,
      };
    });
}

export async function getPaymentSummary() {
  const [gross, failed, awaiting] = await Promise.all([
    prisma.payment.aggregate({
      where: { status: "PAID" },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: { status: "FAILED" },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: awaitingWhere(),
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);
  const grossAmount = gross._sum.amount ?? 0;
  return {
    paidCount: gross._count._all,
    grossAmount,
    failedCount: failed._count._all,
    failedAmount: failed._sum.amount ?? 0,
    netAmount: grossAmount,
    awaitingCount: awaiting._count._all,
    awaitingAmount: awaiting._sum.amount ?? 0,
  };
}

export async function getFeeSettings() {
  const rows = await prisma.siteSetting.findMany({
    where: { key: { in: Object.values(feeSettingKeys) } },
    select: { key: true, value: true },
  });
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const readFee = (key: string, fallback: number) => {
    const parsed = Number(byKey.get(key));
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
  };
  const registrationFee = readFee(
    feeSettingKeys.registrationFee,
    defaultFees.registrationFee,
  );
  const testFee = readFee(feeSettingKeys.testFee, defaultFees.testFee);
  const serviceFee = readFee(feeSettingKeys.serviceFee, defaultFees.serviceFee);

  let methods: ActivePaymentMethod[] = [...activePaymentMethods];
  const rawMethods = byKey.get(feeSettingKeys.methods);
  if (rawMethods) {
    try {
      const parsed: unknown = JSON.parse(rawMethods);
      if (Array.isArray(parsed)) {
        const valid = activePaymentMethods.filter((method) =>
          parsed.includes(method),
        );
        if (valid.length > 0) methods = valid;
      }
    } catch {
      // Nilai rusak: pakai semua metode sebagai bawaan aman.
    }
  }
  return {
    registrationFee,
    testFee,
    serviceFee,
    total: calculateFeeTotal({ registrationFee, testFee, serviceFee }),
    methods,
  };
}

export async function getFailedPaymentsOverview() {
  const [summary, payments] = await Promise.all([
    prisma.payment.aggregate({
      where: { status: "FAILED" },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.findMany({
      where: { status: "FAILED" },
      orderBy: [{ failedAt: "desc" }, { updatedAt: "desc" }],
      select: {
        id: true,
        amount: true,
        method: true,
        provider: true,
        failedReason: true,
        failedNote: true,
        failedAt: true,
        updatedAt: true,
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
    }),
  ]);
  const byReasonMap = new Map<
    PaymentFailureReason,
    { count: number; amount: number }
  >();
  for (const payment of payments) {
    const reason = payment.failedReason ?? "GATEWAY_FAILED";
    const current = byReasonMap.get(reason) ?? { count: 0, amount: 0 };
    current.count += 1;
    current.amount += payment.amount;
    byReasonMap.set(reason, current);
  }
  return {
    count: summary._count._all,
    amount: summary._sum.amount ?? 0,
    byReason: [...byReasonMap].map(([reason, values]) => ({
      reason,
      label: paymentFailureReasonLabels[reason],
      ...values,
    })),
    payments: payments.map((payment) => ({
      id: payment.id,
      invoiceNumber: payment.invoice.invoiceNumber,
      registrationNumber: payment.invoice.registration.registrationNumber,
      name: payment.invoice.registration.applicant.fullName,
      amount: payment.amount,
      methodLabel: paymentMethodLabel(payment.method, payment.provider),
      failedReason: payment.failedReason ?? "GATEWAY_FAILED",
      failedReasonLabel:
        paymentFailureReasonLabels[payment.failedReason ?? "GATEWAY_FAILED"],
      failedNote: payment.failedNote,
      failedAt: payment.failedAt ?? payment.updatedAt,
    })),
  };
}

export async function getLatestReceipt() {
  const receipt = await prisma.receipt.findFirst({
    orderBy: [{ issuedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      receiptNumber: true,
      amount: true,
      invoice: {
        select: {
          registration: {
            select: { applicant: { select: { fullName: true } } },
          },
        },
      },
    },
  });
  if (!receipt) return null;
  return {
    id: receipt.id,
    receiptNumber: receipt.receiptNumber,
    amount: receipt.amount,
    name: receipt.invoice.registration.applicant.fullName,
  };
}

export async function getReconciliation() {
  const payments = await prisma.payment.findMany({
    where: { status: { in: ["PAID", "FAILED"] } },
    select: {
      status: true,
      amount: true,
      providerTransactionId: true,
      failedReason: true,
    },
  });
  const result = reconcilePayments(
    payments.map((payment) => ({
      status: payment.status === "PAID" ? "PAID" : "FAILED",
      amount: payment.amount,
      hasTransactionId: Boolean(payment.providerTransactionId),
      failedReason: payment.failedReason,
    })),
  );
  return {
    ...result,
    number: createReconciliationNumber(1, 16),
  };
}

export async function getPaymentsPageData() {
  const [summary, fees, awaitingProofs, failedPayments, latestReceipt, reconciliation, transactions] =
    await Promise.all([
      getPaymentSummary(),
      getFeeSettings(),
      getAwaitingProofs(),
      getFailedPaymentsOverview(),
      getLatestReceipt(),
      getReconciliation(),
      listTransactions({ search: "", status: "ALL", method: "ALL", page: 1 }),
    ]);
  return {
    summary,
    fees,
    awaitingProofs,
    failedPayments,
    latestReceipt,
    reconciliation,
    transactions,
  };
}

export type PaymentsPageData = Awaited<ReturnType<typeof getPaymentsPageData>>;
