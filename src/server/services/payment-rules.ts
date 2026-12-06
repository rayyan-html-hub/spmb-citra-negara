import { z } from "zod";
import { createReceiptNumber, year } from "@/config/site";

/**
 * Aturan murni (tanpa database) untuk halaman Pembayaran admin.
 *
 * Konvensi bukti transfer: ketika siswa mengunggah bukti transfer, referensi
 * pembayaran diawali "TRF-" dan status Payment tetap PENDING. Admin lalu
 * memvalidasi atau menolak bukti tersebut.
 */
export const PROOF_REFERENCE_PREFIX = "TRF-";

export const PAYMENT_SNAPSHOT_LABEL = `16 Januari ${year}, 10.30 WIB`;

export const activePaymentMethods = [
  "VIRTUAL_ACCOUNT",
  "QRIS",
  "E_WALLET",
  "BANK_TRANSFER",
] as const;
export type ActivePaymentMethod = (typeof activePaymentMethods)[number];

export const activePaymentMethodLabels: Record<ActivePaymentMethod, string> = {
  VIRTUAL_ACCOUNT: "BNI Virtual Account",
  QRIS: "QRIS",
  E_WALLET: "E-wallet",
  BANK_TRANSFER: "Transfer bank",
};

export const feeSettingKeys = {
  registrationFee: "fee_registration",
  testFee: "fee_test",
  serviceFee: "fee_service",
  methods: "payment_active_methods",
} as const;

export const defaultFees = {
  registrationFee: 250_000,
  testFee: 100_000,
  serviceFee: 0,
} as const;

export class PaymentRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentRuleError";
  }
}

const MAX_FEE = 10_000_000;
const feeValue = z
  .number({ error: "Biaya harus berupa angka." })
  .int("Biaya harus bilangan bulat.")
  .min(0, "Biaya tidak boleh negatif.")
  .max(MAX_FEE, "Biaya terlalu besar.");

export const feeSettingsSchema = z
  .object({
    registrationFee: feeValue,
    testFee: feeValue,
    serviceFee: feeValue,
    methods: z
      .array(z.enum(activePaymentMethods))
      .min(1, "Aktifkan minimal satu metode pembayaran.")
      .refine(
        (items) => new Set(items).size === items.length,
        "Metode pembayaran tidak boleh duplikat.",
      ),
  })
  .refine(
    (value) => value.registrationFee + value.testFee + value.serviceFee > 0,
    { message: "Total tagihan harus lebih dari Rp0.", path: ["registrationFee"] },
  );
export type FeeSettingsInput = z.infer<typeof feeSettingsSchema>;

export const paymentIdSchema = z.string().trim().min(1).max(64);

export const paymentFailureReasons = [
  "PROOF_REJECTED",
  "EXPIRED",
  "CANCELLED",
  "GATEWAY_FAILED",
  "AMOUNT_MISMATCH",
] as const;
export type PaymentFailureReason = (typeof paymentFailureReasons)[number];

export const paymentFailureReasonLabels: Record<PaymentFailureReason, string> = {
  PROOF_REJECTED: "Bukti ditolak",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
  GATEWAY_FAILED: "Gangguan gateway",
  AMOUNT_MISMATCH: "Nominal tidak sesuai",
};

export const rejectProofSchema = z.object({
  paymentId: paymentIdSchema,
  note: z
    .string()
    .trim()
    .min(10, "Catatan penolakan minimal 10 karakter.")
    .max(500, "Catatan penolakan maksimal 500 karakter."),
});

export const markPaymentFailedSchema = z.object({
  paymentId: paymentIdSchema,
  reason: z.enum(paymentFailureReasons),
  note: z
    .string()
    .trim()
    .min(10, "Catatan minimal 10 karakter.")
    .max(500, "Catatan maksimal 500 karakter."),
});

export const transactionFilterSchema = z.object({
  search: z.string().trim().max(80).default(""),
  status: z
    .enum(["ALL", "UNPAID", "AWAITING", "PAID", "FAILED"])
    .default("ALL"),
  method: z.enum(["ALL", ...activePaymentMethods]).default("ALL"),
  page: z.number().int().min(1).max(10_000).default(1),
});
export type TransactionFilters = z.infer<typeof transactionFilterSchema>;

export function isAwaitingProof(payment: {
  status: string;
  providerReference: string | null;
}) {
  return (
    payment.status === "PENDING" &&
    typeof payment.providerReference === "string" &&
    payment.providerReference.startsWith(PROOF_REFERENCE_PREFIX)
  );
}

export type TransactionStatusKey =
  | "UNPAID"
  | "AWAITING"
  | "PAID"
  | "FAILED"
  | "EXPIRED"
  | "CANCELLED";

export const transactionStatusLabels: Record<TransactionStatusKey, string> = {
  UNPAID: "Belum dibayar",
  AWAITING: "Perlu verifikasi",
  PAID: "Lunas",
  FAILED: "Gagal",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
};

export function deriveTransactionStatus(input: {
  invoiceStatus: string;
  paymentStatus: string;
  providerReference: string | null;
  failedReason?: PaymentFailureReason | null;
}): TransactionStatusKey {
  if (input.paymentStatus === "FAILED" || input.failedReason) return "FAILED";

  if (input.paymentStatus === "PAID" || input.invoiceStatus === "PAID") {
    return "PAID";
  }
  if (
    isAwaitingProof({
      status: input.paymentStatus,
      providerReference: input.providerReference,
    })
  ) {
    return "AWAITING";
  }
  if (input.paymentStatus === "EXPIRED" || input.invoiceStatus === "OVERDUE") {
    return "EXPIRED";
  }
  if (
    input.paymentStatus === "CANCELLED" ||
    input.invoiceStatus === "CANCELLED"
  ) {
    return "CANCELLED";
  }
  return "UNPAID";
}

export function transactionStatusTone(
  status: TransactionStatusKey,
): "green" | "yellow" | "red" | "gray" {
  if (status === "PAID") return "green";
  if (status === "AWAITING") return "yellow";
  if (status === "FAILED" || status === "EXPIRED" || status === "CANCELLED") {
    return "red";
  }
  return "gray";
}

export function paymentMethodLabel(
  method: string | null,
  provider?: string | null,
) {
  switch (method) {
    case "VIRTUAL_ACCOUNT":
      return provider && provider.toUpperCase().includes("BNI")
        ? "BNI VA"
        : "Virtual Account";
    case "QRIS":
      return "QRIS";
    case "E_WALLET":
      return "E-wallet";
    case "BANK_TRANSFER":
      return "Transfer bank";
    case "CREDIT_CARD":
      return "Kartu kredit";
    case "OTHER":
      return "Lainnya";
    default:
      return "—";
  }
}

export function calculateFeeTotal(fees: {
  registrationFee: number;
  testFee: number;
  serviceFee: number;
}) {
  return fees.registrationFee + fees.testFee + fees.serviceFee;
}

/** KWT-2027-00129 untuk pendaftar CN-2027-00129. */
export function receiptNumberForRegistration(registrationNumber: string) {
  const match = registrationNumber.match(/(\d+)$/);
  if (!match) {
    throw new PaymentRuleError("Nomor pendaftaran tidak valid untuk kuitansi.");
  }
  return createReceiptNumber(Number(match[1]));
}

export type ReconciliationInput = {
  status: "PAID" | "FAILED";
  amount: number;
  hasTransactionId: boolean;
  failedReason: PaymentFailureReason | null;
};

export function reconcilePayments(payments: ReconciliationInput[]) {
  let matchedCount = 0;
  let mismatchCount = 0;
  let mismatchAmount = 0;
  for (const payment of payments) {
    if (payment.failedReason === "AMOUNT_MISMATCH") {
      mismatchCount += 1;
      mismatchAmount += payment.amount;
      continue;
    }
    if (payment.status === "PAID" && payment.hasTransactionId) {
      matchedCount += 1;
      continue;
    }
    if (payment.status === "PAID" && !payment.hasTransactionId) {
      mismatchCount += 1;
      mismatchAmount += payment.amount;
    }
  }
  return {
    matchedCount,
    mismatchCount,
    mismatchAmount,
    status: mismatchCount > 0 ? ("NEEDS_REVIEW" as const) : ("MATCHED" as const),
  };
}

export function formatRupiah(value: number) {
  return `Rp${Math.round(value).toLocaleString("id-ID")}`;
}

export function formatCompactRupiah(value: number) {
  const absolute = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (absolute >= 1_000_000) {
    return `${sign}Rp${(absolute / 1_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 2,
    })} jt`;
  }
  if (absolute >= 1_000) {
    return `${sign}Rp${(absolute / 1_000).toLocaleString("id-ID", {
      maximumFractionDigits: 2,
    })} rb`;
  }
  return `${sign}Rp${absolute.toLocaleString("id-ID")}`;
}
