import { describe, expect, it } from "vitest";
import {
  PaymentRuleError,
  assertRefundAmount,
  calculateFeeTotal,
  deriveTransactionStatus,
  feeSettingsSchema,
  formatCompactRupiah,
  formatRupiah,
  isAwaitingProof,
  nextRefundNumber,
  receiptNumberForRegistration,
  reconcilePayments,
  refundRequestSchema,
  rejectProofSchema,
  summarizeRefundState,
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
  const base = { amount: 350_000, refundedAmount: 0, providerReference: null };

  it("membedakan belum dibayar, perlu verifikasi, lunas, dan refund", () => {
    expect(deriveTransactionStatus({ ...base, invoiceStatus: "UNPAID", paymentStatus: "PENDING" })).toBe("UNPAID");
    expect(
      deriveTransactionStatus({
        ...base,
        invoiceStatus: "UNPAID",
        paymentStatus: "PENDING",
        providerReference: "TRF-20270116-0129",
      }),
    ).toBe("AWAITING");
    expect(deriveTransactionStatus({ ...base, invoiceStatus: "PAID", paymentStatus: "PAID" })).toBe("PAID");
    expect(
      deriveTransactionStatus({ ...base, invoiceStatus: "PAID", paymentStatus: "PAID", refundedAmount: 350_000 }),
    ).toBe("REFUNDED");
    expect(
      deriveTransactionStatus({ ...base, invoiceStatus: "PAID", paymentStatus: "PAID", refundedAmount: 100_000 }),
    ).toBe("PARTIALLY_REFUNDED");
    expect(deriveTransactionStatus({ ...base, invoiceStatus: "UNPAID", paymentStatus: "EXPIRED" })).toBe("EXPIRED");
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

describe("refund", () => {
  it("menolak nominal melebihi sisa yang bisa direfund", () => {
    expect(() =>
      assertRefundAmount({ paidAmount: 350_000, committedRefunds: 0, requestedAmount: 350_000 }),
    ).not.toThrow();
    expect(() =>
      assertRefundAmount({ paidAmount: 350_000, committedRefunds: 350_000, requestedAmount: 1 }),
    ).toThrow(PaymentRuleError);
    expect(() =>
      assertRefundAmount({ paidAmount: 350_000, committedRefunds: 100_000, requestedAmount: 300_000 }),
    ).toThrow(PaymentRuleError);
  });

  it("menentukan status setelah refund selesai", () => {
    expect(summarizeRefundState({ paidAmount: 350_000, succeededRefunds: 0 })).toBe("PAID");
    expect(summarizeRefundState({ paidAmount: 350_000, succeededRefunds: 100_000 })).toBe("PARTIALLY_REFUNDED");
    expect(summarizeRefundState({ paidAmount: 350_000, succeededRefunds: 350_000 })).toBe("REFUNDED");
  });

  it("mewajibkan alasan minimal 10 karakter dan nominal positif", () => {
    const valid = { invoiceNumber: "INV/CN/2027/00131", amount: 350_000, reason: "Pembayaran ganda" };
    expect(refundRequestSchema.safeParse(valid).success).toBe(true);
    expect(refundRequestSchema.safeParse({ ...valid, reason: "ganda" }).success).toBe(false);
    expect(refundRequestSchema.safeParse({ ...valid, amount: 0 }).success).toBe(false);
    expect(rejectProofSchema.safeParse({ paymentId: "p1", note: "pendek" }).success).toBe(false);
  });

  it("membuat nomor refund berikutnya", () => {
    expect(nextRefundNumber([])).toBe("RF-2027-001");
    expect(nextRefundNumber(["RF-2027-001", null, "midtrans-xyz"])).toBe("RF-2027-002");
    expect(nextRefundNumber(["RF-2027-009", "RF-2027-003"])).toBe("RF-2027-010");
  });
});

describe("kuitansi dan rekonsiliasi", () => {
  it("membuat nomor kuitansi dari nomor pendaftaran", () => {
    expect(receiptNumberForRegistration("CN-2027-00129")).toBe("KWT-2027-00129");
    expect(() => receiptNumberForRegistration("tanpa-angka")).toThrow(PaymentRuleError);
  });

  it("menandai pembayaran direfund atau tanpa ID transaksi sebagai selisih", () => {
    const result = reconcilePayments([
      { amount: 350_000, hasTransactionId: true, refundedAmount: 0 },
      { amount: 350_000, hasTransactionId: true, refundedAmount: 0 },
      { amount: 350_000, hasTransactionId: true, refundedAmount: 350_000 },
    ]);
    expect(result).toMatchObject({ matchedCount: 2, mismatchCount: 1, mismatchAmount: 350_000, status: "NEEDS_REVIEW" });
    expect(reconcilePayments([{ amount: 1, hasTransactionId: true, refundedAmount: 0 }]).status).toBe("MATCHED");
    expect(reconcilePayments([{ amount: 5, hasTransactionId: false, refundedAmount: 0 }]).mismatchAmount).toBe(5);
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
