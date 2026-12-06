import type { Prisma } from "@/generated/prisma/client";
import { createReconciliationNumber } from "@/config/site";
import { prisma } from "@/server/db";
import {
  PROOF_REFERENCE_PREFIX,
  activePaymentMethods,
  calculateFeeTotal,
  defaultFees,
  deriveTransactionStatus,
  feeSettingKeys,
  isAwaitingProof,
  paymentMethodLabel,
  reconcilePayments,
  type ActivePaymentMethod,
  type TransactionFilters,
  type TransactionStatusKey,
} from "@/server/services/payment-rules";

export const TRANSACTION_PAGE_SIZE = 10;

const PAID_PAYMENT_STATUSES = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] as const;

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
  refundedAmount: number;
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

const transactionInclude = {
  invoice: {
    select: {
      invoiceNumber: true,
      status: true,
      dueAt: true,
      refunds: {
        where: { status: "SUCCEEDED" as const },
        select: { amount: true },
      },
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
  const refundedAmount = payment.invoice.refunds.reduce(
    (total, refund) => total + refund.amount,
    0,
  );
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
      amount: payment.amount,
      refundedAmount,
    }),
    providerReference: payment.providerReference,
    dueAt: payment.invoice.dueAt,
    paidAt: payment.paidAt,
    refundedAmount,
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
      and.push({ invoice: { refunds: { none: { status: "SUCCEEDED" } } } });
      break;
    case "REFUNDED":
      and.push({ invoice: { refunds: { some: { status: "SUCCEEDED" } } } });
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
  const [gross, refunds, awaiting] = await Promise.all([
    prisma.payment.aggregate({
      where: { status: { in: [...PAID_PAYMENT_STATUSES] } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.refund.aggregate({
      where: { status: "SUCCEEDED" },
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
  const refundedAmount = refunds._sum.amount ?? 0;
  return {
    paidCount: gross._count._all,
    grossAmount,
    refundCount: refunds._count._all,
    refundedAmount,
    netAmount: grossAmount - refundedAmount,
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

export async function getRefundsOverview() {
  const refunds = await prisma.refund.findMany({
    orderBy: [{ requestedAt: "desc" }],
    take: 10,
    select: {
      id: true,
      providerId: true,
      status: true,
      amount: true,
      reason: true,
      requestedAt: true,
      processedAt: true,
      invoice: {
        select: {
          invoiceNumber: true,
          registration: {
            select: { applicant: { select: { fullName: true } } },
          },
        },
      },
    },
  });
  return refunds.map((refund) => ({
    id: refund.id,
    number: refund.providerId ?? "—",
    status: refund.status,
    amount: refund.amount,
    reason: refund.reason,
    requestedAt: refund.requestedAt,
    processedAt: refund.processedAt,
    invoiceNumber: refund.invoice.invoiceNumber,
    name: refund.invoice.registration.applicant.fullName,
  }));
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
    where: { status: { in: [...PAID_PAYMENT_STATUSES] } },
    select: {
      amount: true,
      providerTransactionId: true,
      refunds: {
        where: { status: "SUCCEEDED" },
        select: { amount: true },
      },
    },
  });
  const result = reconcilePayments(
    payments.map((payment) => ({
      amount: payment.amount,
      hasTransactionId: Boolean(payment.providerTransactionId),
      refundedAmount: payment.refunds.reduce(
        (total, refund) => total + refund.amount,
        0,
      ),
    })),
  );
  return {
    ...result,
    number: createReconciliationNumber(1, 16),
  };
}

export async function getPaymentsPageData() {
  const [summary, fees, awaitingProofs, refunds, latestReceipt, reconciliation, transactions] =
    await Promise.all([
      getPaymentSummary(),
      getFeeSettings(),
      getAwaitingProofs(),
      getRefundsOverview(),
      getLatestReceipt(),
      getReconciliation(),
      listTransactions({ search: "", status: "ALL", method: "ALL", page: 1 }),
    ]);
  return {
    summary,
    fees,
    awaitingProofs,
    refunds,
    latestReceipt,
    reconciliation,
    transactions,
  };
}

export type PaymentsPageData = Awaited<ReturnType<typeof getPaymentsPageData>>;
