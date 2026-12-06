"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { requireRole } from "@/server/auth/access";
import { prisma } from "@/server/db";
import {
  PaymentRuleError,
  assertRefundAmount,
  feeSettingKeys,
  feeSettingsSchema,
  formatRupiah,
  isAwaitingProof,
  nextRefundNumber,
  paymentIdSchema,
  receiptNumberForRegistration,
  refundIdSchema,
  refundRequestSchema,
  rejectProofSchema,
  rejectRefundSchema,
  summarizeRefundState,
  transactionFilterSchema,
} from "@/server/services/payment-rules";
import {
  getReconciliation,
  listTransactions,
} from "@/server/services/payments";

export type PaymentActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

class PaymentActionError extends Error {}

const proofTargetSchema = z.object({ paymentId: paymentIdSchema });

function revalidatePaymentViews() {
  for (const path of [
    "/admin/pembayaran",
    "/admin/dashboard",
    "/admin/laporan",
    "/admin/pendaftaran",
    "/kepala-sekolah/pembayaran",
    "/siswa/pembayaran",
    "/siswa/notifikasi",
  ]) {
    revalidatePath(path);
  }
}

function failure(error: unknown): PaymentActionResult {
  if (error instanceof PaymentActionError || error instanceof PaymentRuleError) {
    return { success: false, message: error.message };
  }
  throw error;
}

function zodMessage(error: z.ZodError, fallback: string) {
  return error.issues[0]?.message ?? fallback;
}

const paymentForReview = {
  include: {
    invoice: {
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        receipts: { select: { id: true } },
        registration: {
          select: {
            registrationNumber: true,
            applicant: { select: { userId: true, fullName: true } },
          },
        },
      },
    },
  },
} satisfies Prisma.PaymentDefaultArgs;

async function issueReceiptIfMissing(
  transaction: Prisma.TransactionClient,
  input: {
    invoiceId: string;
    registrationNumber: string;
    amount: number;
    hasReceipt: boolean;
  },
) {
  if (input.hasReceipt) return null;
  const receiptNumber = receiptNumberForRegistration(input.registrationNumber);
  const duplicate = await transaction.receipt.findUnique({
    where: { receiptNumber },
    select: { id: true },
  });
  if (duplicate) {
    throw new PaymentActionError(
      `Nomor kuitansi ${receiptNumber} sudah dipakai tagihan lain.`,
    );
  }
  return transaction.receipt.create({
    data: {
      receiptNumber,
      invoiceId: input.invoiceId,
      amount: input.amount,
    },
    select: { id: true, receiptNumber: true },
  });
}

export async function validatePaymentProof(
  input: unknown,
): Promise<PaymentActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = proofTargetSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "Data pembayaran tidak valid." };
  }

  try {
    const receiptNumber = await prisma.$transaction(
      async (transaction) => {
        const payment = await transaction.payment.findUnique({
          where: { id: parsed.data.paymentId },
          ...paymentForReview,
        });
        if (!payment) throw new PaymentActionError("Pembayaran tidak ditemukan.");
        if (!isAwaitingProof(payment)) {
          throw new PaymentActionError(
            "Pembayaran ini tidak lagi menunggu verifikasi bukti.",
          );
        }

        const now = new Date();
        const updated = await transaction.payment.updateMany({
          where: { id: payment.id, status: "PENDING" },
          data: {
            status: "PAID",
            paidAt: now,
            providerTransactionId:
              payment.providerTransactionId ?? `manual-${payment.id}`,
            failureMessage: null,
            expiresAt: null,
          },
        });
        if (updated.count !== 1) {
          throw new PaymentActionError(
            "Pembayaran telah berubah. Muat ulang halaman sebelum mencoba lagi.",
          );
        }
        await transaction.invoice.update({
          where: { id: payment.invoiceId },
          data: { status: "PAID", paidAt: now },
        });

        const receipt = await issueReceiptIfMissing(transaction, {
          invoiceId: payment.invoiceId,
          registrationNumber: payment.invoice.registration.registrationNumber,
          amount: payment.amount,
          hasReceipt: payment.invoice.receipts.length > 0,
        });

        await transaction.auditLog.create({
          data: {
            actorId: access.user.id,
            action: "PAYMENT",
            entity: "Payment",
            entityId: payment.id,
            changes: {
              decision: "VALIDATED",
              invoiceNumber: payment.invoice.invoiceNumber,
              registrationNumber: payment.invoice.registration.registrationNumber,
              amount: payment.amount,
              reference: payment.providerReference,
              receiptNumber: receipt?.receiptNumber ?? null,
            },
          },
        });
        await transaction.notification.create({
          data: {
            userId: payment.invoice.registration.applicant.userId,
            type: "PAYMENT",
            title: "Pembayaran terverifikasi",
            message: `Pembayaran ${formatRupiah(payment.amount)} untuk tagihan ${payment.invoice.invoiceNumber} telah diverifikasi. Kuitansi tersedia.`,
            href: "/siswa/pembayaran",
            metadata: {
              invoiceNumber: payment.invoice.invoiceNumber,
              status: "PAID",
            },
          },
        });
        return receipt?.receiptNumber ?? null;
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePaymentViews();
    return {
      success: true,
      message: receiptNumber
        ? `Bukti pembayaran divalidasi. Kuitansi ${receiptNumber} diterbitkan.`
        : "Bukti pembayaran divalidasi.",
    };
  } catch (error) {
    return failure(error);
  }
}

export async function rejectPaymentProof(
  input: unknown,
): Promise<PaymentActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = rejectProofSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: zodMessage(parsed.error, "Catatan penolakan tidak valid."),
    };
  }

  try {
    await prisma.$transaction(
      async (transaction) => {
        const payment = await transaction.payment.findUnique({
          where: { id: parsed.data.paymentId },
          ...paymentForReview,
        });
        if (!payment) throw new PaymentActionError("Pembayaran tidak ditemukan.");
        if (!isAwaitingProof(payment)) {
          throw new PaymentActionError(
            "Pembayaran ini tidak lagi menunggu verifikasi bukti.",
          );
        }

        const updated = await transaction.payment.updateMany({
          where: { id: payment.id, status: "PENDING" },
          data: {
            providerReference: null,
            failureMessage: `Bukti ditolak: ${parsed.data.note}`,
          },
        });
        if (updated.count !== 1) {
          throw new PaymentActionError(
            "Pembayaran telah berubah. Muat ulang halaman sebelum mencoba lagi.",
          );
        }
        await transaction.auditLog.create({
          data: {
            actorId: access.user.id,
            action: "REJECT",
            entity: "Payment",
            entityId: payment.id,
            changes: {
              decision: "REJECTED",
              invoiceNumber: payment.invoice.invoiceNumber,
              registrationNumber: payment.invoice.registration.registrationNumber,
              previousReference: payment.providerReference,
              note: parsed.data.note,
            },
          },
        });
        await transaction.notification.create({
          data: {
            userId: payment.invoice.registration.applicant.userId,
            type: "PAYMENT",
            title: "Bukti pembayaran ditolak",
            message: `${parsed.data.note} Silakan unggah ulang bukti pembayaran.`,
            href: "/siswa/pembayaran",
            metadata: {
              invoiceNumber: payment.invoice.invoiceNumber,
              status: "PROOF_REJECTED",
            },
          },
        });
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePaymentViews();
    return {
      success: true,
      message: "Bukti ditolak dan catatan dikirim ke siswa.",
    };
  } catch (error) {
    return failure(error);
  }
}

export async function issueReceipt(input: unknown): Promise<PaymentActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = proofTargetSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "Data pembayaran tidak valid." };
  }

  try {
    const receiptNumber = await prisma.$transaction(
      async (transaction) => {
        const payment = await transaction.payment.findUnique({
          where: { id: parsed.data.paymentId },
          ...paymentForReview,
        });
        if (!payment) throw new PaymentActionError("Pembayaran tidak ditemukan.");
        if (
          payment.status !== "PAID" &&
          payment.status !== "PARTIALLY_REFUNDED"
        ) {
          throw new PaymentActionError(
            "Kuitansi hanya dapat diterbitkan untuk pembayaran lunas.",
          );
        }
        const receipt = await issueReceiptIfMissing(transaction, {
          invoiceId: payment.invoiceId,
          registrationNumber: payment.invoice.registration.registrationNumber,
          amount: payment.amount,
          hasReceipt: payment.invoice.receipts.length > 0,
        });
        if (!receipt) {
          throw new PaymentActionError("Kuitansi sudah pernah diterbitkan.");
        }
        await transaction.auditLog.create({
          data: {
            actorId: access.user.id,
            action: "CREATE",
            entity: "Receipt",
            entityId: receipt.id,
            changes: {
              receiptNumber: receipt.receiptNumber,
              invoiceNumber: payment.invoice.invoiceNumber,
              amount: payment.amount,
            },
          },
        });
        return receipt.receiptNumber;
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePaymentViews();
    return { success: true, message: `Kuitansi ${receiptNumber} diterbitkan.` };
  } catch (error) {
    return failure(error);
  }
}

export async function saveFeeSettings(
  input: unknown,
): Promise<PaymentActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = feeSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: zodMessage(parsed.error, "Pengaturan biaya tidak valid."),
    };
  }

  const entries: {
    key: string;
    value: string;
    type: "NUMBER" | "JSON";
    description: string;
  }[] = [
    {
      key: feeSettingKeys.registrationFee,
      value: String(parsed.data.registrationFee),
      type: "NUMBER",
      description: "Biaya pendaftaran (Rp)",
    },
    {
      key: feeSettingKeys.testFee,
      value: String(parsed.data.testFee),
      type: "NUMBER",
      description: "Biaya tes TKA (Rp)",
    },
    {
      key: feeSettingKeys.serviceFee,
      value: String(parsed.data.serviceFee),
      type: "NUMBER",
      description: "Biaya layanan (Rp)",
    },
    {
      key: feeSettingKeys.methods,
      value: JSON.stringify(parsed.data.methods),
      type: "JSON",
      description: "Metode pembayaran aktif",
    },
  ];

  try {
    await prisma.$transaction(async (transaction) => {
      for (const entry of entries) {
        await transaction.siteSetting.upsert({
          where: { key: entry.key },
          update: {
            value: entry.value,
            type: entry.type,
            updatedById: access.user.id,
          },
          create: { ...entry, updatedById: access.user.id },
        });
      }
      await transaction.auditLog.create({
        data: {
          actorId: access.user.id,
          action: "UPDATE",
          entity: "SiteSetting",
          entityId: "payment-fees",
          changes: {
            registrationFee: parsed.data.registrationFee,
            testFee: parsed.data.testFee,
            serviceFee: parsed.data.serviceFee,
            methods: parsed.data.methods,
            appliesTo: "tagihan baru",
          },
        },
      });
    });
    revalidatePaymentViews();
    return {
      success: true,
      message: "Pengaturan biaya disimpan. Berlaku untuk tagihan baru.",
    };
  } catch (error) {
    return failure(error);
  }
}

export async function requestRefund(
  input: unknown,
): Promise<PaymentActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = refundRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: zodMessage(parsed.error, "Data refund tidak valid."),
    };
  }

  try {
    const refundNumber = await prisma.$transaction(
      async (transaction) => {
        const invoice = await transaction.invoice.findUnique({
          where: { invoiceNumber: parsed.data.invoiceNumber },
          select: {
            id: true,
            invoiceNumber: true,
            payments: {
              where: { status: { in: ["PAID", "PARTIALLY_REFUNDED"] } },
              orderBy: { paidAt: "desc" },
              select: { id: true, amount: true },
            },
            refunds: {
              where: { status: { in: ["REQUESTED", "PROCESSING", "SUCCEEDED"] } },
              select: { amount: true },
            },
          },
        });
        if (!invoice) throw new PaymentActionError("Nomor tagihan tidak ditemukan.");
        const payment = invoice.payments[0];
        if (!payment) {
          throw new PaymentActionError(
            "Tagihan ini belum lunas, jadi tidak bisa direfund.",
          );
        }
        assertRefundAmount({
          paidAmount: invoice.payments.reduce(
            (total, item) => total + item.amount,
            0,
          ),
          committedRefunds: invoice.refunds.reduce(
            (total, item) => total + item.amount,
            0,
          ),
          requestedAmount: parsed.data.amount,
        });

        const existingNumbers = await transaction.refund.findMany({
          where: { providerId: { startsWith: "RF-" } },
          select: { providerId: true },
        });
        const refundNumber = nextRefundNumber(
          existingNumbers.map((item) => item.providerId),
        );
        const refund = await transaction.refund.create({
          data: {
            invoiceId: invoice.id,
            paymentId: payment.id,
            status: "REQUESTED",
            amount: parsed.data.amount,
            reason: parsed.data.reason,
            providerId: refundNumber,
          },
          select: { id: true },
        });
        await transaction.auditLog.create({
          data: {
            actorId: access.user.id,
            action: "REFUND",
            entity: "Refund",
            entityId: refund.id,
            changes: {
              step: "REQUESTED",
              refundNumber,
              invoiceNumber: invoice.invoiceNumber,
              amount: parsed.data.amount,
              reason: parsed.data.reason,
              evidence: parsed.data.evidence ?? null,
            },
          },
        });
        return refundNumber;
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePaymentViews();
    return {
      success: true,
      message: `Pengajuan refund ${refundNumber} dibuat. Tandai selesai setelah dana dikembalikan.`,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function completeRefund(
  input: unknown,
): Promise<PaymentActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = refundIdSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "Data refund tidak valid." };
  }

  try {
    await prisma.$transaction(
      async (transaction) => {
        const refund = await transaction.refund.findUnique({
          where: { id: parsed.data.refundId },
          select: {
            id: true,
            status: true,
            amount: true,
            providerId: true,
            invoiceId: true,
            paymentId: true,
            invoice: {
              select: {
                invoiceNumber: true,
                registration: {
                  select: { applicant: { select: { userId: true } } },
                },
                payments: {
                  where: { status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } },
                  select: { id: true, amount: true },
                },
              },
            },
          },
        });
        if (!refund) throw new PaymentActionError("Refund tidak ditemukan.");
        if (refund.status !== "REQUESTED" && refund.status !== "PROCESSING") {
          throw new PaymentActionError("Refund ini sudah diproses.");
        }

        const updated = await transaction.refund.updateMany({
          where: { id: refund.id, status: { in: ["REQUESTED", "PROCESSING"] } },
          data: { status: "SUCCEEDED", processedAt: new Date() },
        });
        if (updated.count !== 1) {
          throw new PaymentActionError(
            "Refund telah berubah. Muat ulang halaman sebelum mencoba lagi.",
          );
        }

        const succeeded = await transaction.refund.aggregate({
          where: { invoiceId: refund.invoiceId, status: "SUCCEEDED" },
          _sum: { amount: true },
        });
        const paidAmount = refund.invoice.payments.reduce(
          (total, item) => total + item.amount,
          0,
        );
        const state = summarizeRefundState({
          paidAmount,
          succeededRefunds: succeeded._sum.amount ?? 0,
        });
        if (state !== "PAID") {
          await transaction.invoice.update({
            where: { id: refund.invoiceId },
            data: { status: state },
          });
          if (refund.paymentId) {
            await transaction.payment.update({
              where: { id: refund.paymentId },
              data: { status: state },
            });
          }
        }
        await transaction.auditLog.create({
          data: {
            actorId: access.user.id,
            action: "REFUND",
            entity: "Refund",
            entityId: refund.id,
            changes: {
              step: "COMPLETED",
              refundNumber: refund.providerId,
              invoiceNumber: refund.invoice.invoiceNumber,
              amount: refund.amount,
            },
          },
        });
        await transaction.notification.create({
          data: {
            userId: refund.invoice.registration.applicant.userId,
            type: "PAYMENT",
            title: "Refund selesai",
            message: `Refund ${formatRupiah(refund.amount)} untuk tagihan ${refund.invoice.invoiceNumber} telah diproses.`,
            href: "/siswa/pembayaran",
            metadata: {
              refundNumber: refund.providerId,
              status: "REFUND_COMPLETED",
            },
          },
        });
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePaymentViews();
    return { success: true, message: "Refund ditandai selesai." };
  } catch (error) {
    return failure(error);
  }
}

export async function rejectRefund(input: unknown): Promise<PaymentActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = rejectRefundSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: zodMessage(parsed.error, "Catatan penolakan tidak valid."),
    };
  }

  try {
    await prisma.$transaction(
      async (transaction) => {
        const refund = await transaction.refund.findUnique({
          where: { id: parsed.data.refundId },
          select: { id: true, status: true, providerId: true, amount: true },
        });
        if (!refund) throw new PaymentActionError("Refund tidak ditemukan.");
        const updated = await transaction.refund.updateMany({
          where: { id: refund.id, status: { in: ["REQUESTED", "PROCESSING"] } },
          data: { status: "REJECTED", processedAt: new Date() },
        });
        if (updated.count !== 1) {
          throw new PaymentActionError("Refund ini sudah diproses.");
        }
        await transaction.auditLog.create({
          data: {
            actorId: access.user.id,
            action: "REFUND",
            entity: "Refund",
            entityId: refund.id,
            changes: {
              step: "REJECTED",
              refundNumber: refund.providerId,
              amount: refund.amount,
              note: parsed.data.note,
            },
          },
        });
      },
      { isolationLevel: "Serializable" },
    );
    revalidatePaymentViews();
    return { success: true, message: "Pengajuan refund ditolak." };
  } catch (error) {
    return failure(error);
  }
}

export async function runReconciliation(): Promise<
  | {
      success: true;
      message: string;
      matchedCount: number;
      mismatchCount: number;
    }
  | { success: false; message: string }
> {
  const access = await requireRole("ADMIN");
  try {
    const result = await getReconciliation();
    await prisma.auditLog.create({
      data: {
        actorId: access.user.id,
        action: "UPDATE",
        entity: "Reconciliation",
        entityId: result.number,
        changes: {
          matchedCount: result.matchedCount,
          mismatchCount: result.mismatchCount,
          mismatchAmount: result.mismatchAmount,
          status: result.status,
        },
      },
    });
    revalidatePaymentViews();
    return {
      success: true,
      message: `${result.matchedCount} transaksi cocok, ${result.mismatchCount} selisih.`,
      matchedCount: result.matchedCount,
      mismatchCount: result.mismatchCount,
    };
  } catch (error) {
    const result = failure(error);
    return { success: false, message: result.message };
  }
}

export async function loadTransactionsAction(input: unknown) {
  await requireRole("ADMIN");
  const parsed = transactionFilterSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, message: "Filter transaksi tidak valid." };
  }
  return {
    success: true as const,
    data: await listTransactions(parsed.data),
  };
}
