import { describe, expect, it } from "vitest";
import {
  PaymentRuleError,
  calculateFeeTotal,
  deriveTransactionStatus,
  feeSettingsSchema,
  formatCompactRupiah,
  formatRupiah,
  isAwaitingProof,
  markPaymentFailedSchema,
  receiptNumberForRegistration,
  reconcilePayments,
  rejectProofSchema,
  transactionFilterSchema,
  transactionStatusTone,
} from "./payment-rules";

describe("isAwaitingProof", () => {
  it("hanya true untuk pembayaran PENDING dengan referensi TRF-", () => {
    expect(isAwaitingProof({ status: "PENDING", providerReference: "TRF-20270116-0129" })).toBe(true);
    expect(isAwaitingProof({ status: "PENDING", providerReference: "BNI VA 8808 2027 00128" })).toBe(false);
    expect(isAwaitingProof({ status: "PENDING", providerReference: null })).toBe(false);
    expect(isAwaitingProof({ status: "PAID", providerReference: "TRF-1" })).toBe(false);
  });
});

describe("deriveTransactionStatus", () => {
  const base = { providerReference: null, invoiceStatus: "UNPAID" };

  it("membedakan belum dibayar, perlu verifikasi, lunas, dan gagal", () => {
    expect(deriveTransactionStatus({ ...base, paymentStatus: "PENDING" })).toBe("UNPAID");
    expect(
      deriveTransactionStatus({
        ...base,
        paymentStatus: "PENDING",
        providerReference: "TRF-20270116-0129",
      }),
    ).toBe("AWAITING");
    expect(deriveTransactionStatus({ ...base, invoiceStatus: "PAID", paymentStatus: "PAID" })).toBe("PAID");
    expect(
      deriveTransactionStatus({
        ...base,
        paymentStatus: "FAILED",
        failedReason: "PROOF_REJECTED",
      }),
    ).toBe("FAILED");
    expect(
      deriveTransactionStatus({
        ...base,
        paymentStatus: "PAID",
        failedReason: "AMOUNT_MISMATCH",
      }),
    ).toBe("FAILED");
    expect(
      deriveTransactionStatus({
        ...base,
        paymentStatus: "FAILED",
        failedReason: "GATEWAY_FAILED",
      }),
    ).toBe("FAILED");
    expect(deriveTransactionStatus({ ...base, paymentStatus: "EXPIRED" })).toBe("EXPIRED");
    expect(transactionStatusTone("FAILED")).toBe("red");
  });

  it("menerima filter status pembayaran gagal", () => {
    expect(
      transactionFilterSchema.safeParse({
        search: "",
        status: "FAILED",
        method: "ALL",
        page: 1,
      }).success,
    ).toBe(true);
  });
});

describe("biaya", () => {
  it("menghitung total Rp350.000 dari biaya bawaan", () => {
    expect(calculateFeeTotal({ registrationFee: 250_000, testFee: 100_000, serviceFee: 0 })).toBe(350_000);
  });

  it("menolak total Rp0, biaya negatif, dan tanpa metode", () => {
    const valid = { registrationFee: 250_000, testFee: 100_000, serviceFee: 0, methods: ["QRIS"] };
    expect(feeSettingsSchema.safeParse(valid).success).toBe(true);
    expect(feeSettingsSchema.safeParse({ ...valid, registrationFee: 0, testFee: 0 }).success).toBe(false);
    expect(feeSettingsSchema.safeParse({ ...valid, serviceFee: -1 }).success).toBe(false);
    expect(feeSettingsSchema.safeParse({ ...valid, methods: [] }).success).toBe(false);
    expect(feeSettingsSchema.safeParse({ ...valid, methods: ["QRIS", "QRIS"] }).success).toBe(false);
  });
});

describe("validasi pembayaran gagal", () => {
  const valid = {
    paymentId: "payment-1",
    reason: "PROOF_REJECTED",
    note: "Nominal pada bukti tidak sesuai tagihan.",
  };

  it("mewajibkan alasan yang dikenal dan catatan 10 sampai 500 karakter", () => {
    expect(markPaymentFailedSchema.safeParse(valid).success).toBe(true);
    expect(markPaymentFailedSchema.safeParse({ ...valid, reason: "OTHER" }).success).toBe(false);
    expect(markPaymentFailedSchema.safeParse({ ...valid, note: "pendek" }).success).toBe(false);
    expect(markPaymentFailedSchema.safeParse({ ...valid, note: "x".repeat(501) }).success).toBe(false);
    expect(rejectProofSchema.safeParse({ paymentId: "p1", note: "pendek" }).success).toBe(false);
  });
});

describe("kuitansi dan rekonsiliasi", () => {
  it("membuat nomor kuitansi dari nomor pendaftaran", () => {
    expect(receiptNumberForRegistration("CN-2027-00129")).toBe("KWT-2027-00129");
    expect(() => receiptNumberForRegistration("tanpa-angka")).toThrow(PaymentRuleError);
  });

  it("mencocokkan pembayaran lunas dengan ID dan menandai pembayaran tanpa ID atau beda nominal", () => {
    const result = reconcilePayments([
      { status: "PAID", amount: 350_000, hasTransactionId: true, failedReason: null },
      { status: "PAID", amount: 250_000, hasTransactionId: false, failedReason: null },
      { status: "PAID", amount: 100_000, hasTransactionId: true, failedReason: "AMOUNT_MISMATCH" },
      { status: "FAILED", amount: 100_000, hasTransactionId: false, failedReason: "AMOUNT_MISMATCH" },
      { status: "FAILED", amount: 100_000, hasTransactionId: false, failedReason: "PROOF_REJECTED" },
    ]);
    expect(result).toMatchObject({
      matchedCount: 1,
      mismatchCount: 3,
      mismatchAmount: 450_000,
      status: "NEEDS_REVIEW",
    });
    expect(
      reconcilePayments([
        { status: "PAID", amount: 1, hasTransactionId: true, failedReason: null },
      ]).status,
    ).toBe("MATCHED");
  });
});

describe("format rupiah", () => {
  it("memformat nominal penuh dan ringkas", () => {
    expect(formatRupiah(350_000)).toBe("Rp350.000");
    expect(formatCompactRupiah(112_000_000)).toBe("Rp112 jt");
    expect(formatCompactRupiah(111_650_000)).toBe("Rp111,65 jt");
    expect(formatCompactRupiah(350_000)).toBe("Rp350 rb");
    expect(formatCompactRupiah(500)).toBe("Rp500");
  });
});
