DROP TABLE IF EXISTS "Refund";
DROP TYPE IF EXISTS "RefundStatus";

ALTER TYPE "AuditAction" RENAME TO "AuditAction_old";
CREATE TYPE "AuditAction" AS ENUM (
  'CREATE',
  'UPDATE',
  'DELETE',
  'LOGIN',
  'LOGOUT',
  'VERIFY',
  'REJECT',
  'PUBLISH',
  'EXPORT',
  'PAYMENT',
  'PAYMENT_FAILED'
);
ALTER TABLE "AuditLog"
ALTER COLUMN "action" TYPE "AuditAction"
USING (
  CASE "action"::text
    WHEN 'REFUND' THEN 'UPDATE'
    ELSE "action"::text
  END
)::"AuditAction";
DROP TYPE "AuditAction_old";

UPDATE "Payment"
SET "status" = 'PAID'
WHERE "status" IN ('REFUNDED', 'PARTIALLY_REFUNDED');

UPDATE "Invoice"
SET "status" = 'PAID'
WHERE "status" IN ('REFUNDED', 'PARTIALLY_REFUNDED');

ALTER TYPE "PaymentStatus" RENAME TO "PaymentStatus_old";
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED');
ALTER TABLE "Payment" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Payment"
ALTER COLUMN "status" TYPE "PaymentStatus"
USING ("status"::text::"PaymentStatus");
DROP TYPE "PaymentStatus_old";
ALTER TABLE "Payment" ALTER COLUMN "status" SET DEFAULT 'PENDING';

ALTER TYPE "InvoiceStatus" RENAME TO "InvoiceStatus_old";
CREATE TYPE "InvoiceStatus" AS ENUM ('UNPAID', 'PAID', 'OVERDUE', 'CANCELLED');
ALTER TABLE "Invoice" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Invoice"
ALTER COLUMN "status" TYPE "InvoiceStatus"
USING ("status"::text::"InvoiceStatus");
DROP TYPE "InvoiceStatus_old";
ALTER TABLE "Invoice" ALTER COLUMN "status" SET DEFAULT 'UNPAID';

CREATE TYPE "PaymentFailureReason" AS ENUM (
  'PROOF_REJECTED',
  'EXPIRED',
  'CANCELLED',
  'GATEWAY_FAILED',
  'AMOUNT_MISMATCH'
);

ALTER TABLE "Payment"
ADD COLUMN "failedReason" "PaymentFailureReason",
ADD COLUMN "failedNote" TEXT,
ADD COLUMN "failedAt" TIMESTAMP(3);

UPDATE "Payment"
SET
  "failedReason" = 'GATEWAY_FAILED',
  "failedNote" = COALESCE("failureMessage", 'Kegagalan pembayaran sebelumnya.'),
  "failedAt" = "updatedAt"
WHERE "status" = 'FAILED';

CREATE INDEX "Payment_failedReason_idx" ON "Payment"("failedReason");
