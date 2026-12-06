import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { academicYear, site } from "@/config/site";
import { AuthorizationError, requireRole } from "@/server/auth/access";
import { prisma } from "@/server/db";
import {
  formatRupiah,
  paymentMethodLabel,
} from "@/server/services/payment-rules";

const styles = StyleSheet.create({
  page: { padding: 48, fontSize: 11, color: "#0F172A", fontFamily: "Helvetica" },
  brand: { fontSize: 16, fontWeight: 700, color: "#166534" },
  subtitle: { fontSize: 10, color: "#64748B", marginTop: 4 },
  title: { fontSize: 20, fontWeight: 700, marginTop: 28 },
  number: { fontSize: 11, color: "#64748B", marginTop: 4 },
  box: {
    marginTop: 24,
    padding: 16,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: 0.5,
    borderBottomColor: "#E2E8F0",
  },
  label: { color: "#64748B" },
  value: { fontWeight: 700, textAlign: "right" },
  total: {
    marginTop: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 14,
    backgroundColor: "#DCFCE7",
    borderRadius: 8,
  },
  totalText: { fontSize: 14, fontWeight: 700, color: "#166534" },
  note: { marginTop: 24, fontSize: 9, color: "#64748B", lineHeight: 1.5 },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 48,
    right: 48,
    fontSize: 8,
    color: "#64748B",
    textAlign: "center",
  },
});

type ReceiptData = {
  receiptNumber: string;
  issuedAt: Date;
  amount: number;
  invoiceNumber: string;
  name: string;
  registrationNumber: string;
  majorName: string | null;
  methodLabel: string;
  registrationFee: number;
  testFee: number;
  serviceFee: number;
};

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(value)
    .replace(".", ":");
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function ReceiptDocument({ receipt }: { receipt: ReceiptData }) {
  return (
    <Document title={`Kuitansi ${receipt.receiptNumber}`}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>{site.name}</Text>
        <Text style={styles.subtitle}>
          SPMB {academicYear} · {site.contact.address}
        </Text>

        <Text style={styles.title}>Kuitansi Pembayaran</Text>
        <Text style={styles.number}>
          {receipt.receiptNumber} · {formatDate(receipt.issuedAt)} WIB
        </Text>

        <View style={styles.box}>
          <Line label="Diterima dari" value={receipt.name} />
          <Line label="Nomor pendaftaran" value={receipt.registrationNumber} />
          <Line label="Program keahlian" value={receipt.majorName ?? "—"} />
          <Line label="Nomor tagihan" value={receipt.invoiceNumber} />
          <Line label="Metode pembayaran" value={receipt.methodLabel} />
          <Line label="Biaya pendaftaran" value={formatRupiah(receipt.registrationFee)} />
          <Line label="Tes TKA" value={formatRupiah(receipt.testFee)} />
          <Line label="Biaya layanan" value={formatRupiah(receipt.serviceFee)} />
        </View>

        <View style={styles.total}>
          <Text style={styles.totalText}>Total dibayar</Text>
          <Text style={styles.totalText}>{formatRupiah(receipt.amount)}</Text>
        </View>

        <Text style={styles.note}>
          Kuitansi ini dibuat otomatis oleh sistem SPMB dan sah tanpa tanda
          tangan basah. Simpan sebagai bukti pembayaran formulir pendaftaran.
        </Text>

        <Text style={styles.footer}>
          {site.contact.email} · {site.contact.telephone}
        </Text>
      </Page>
    </Document>
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ receiptId: string }> },
) {
  try {
    await requireRole("ADMIN");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "Anda tidak memiliki akses." },
        { status: error.reason === "UNAUTHENTICATED" ? 401 : 403 },
      );
    }
    throw error;
  }

  const { receiptId } = await context.params;
  if (!receiptId || receiptId.length > 64) {
    return Response.json({ message: "ID kuitansi tidak valid." }, { status: 400 });
  }

  const receipt = await prisma.receipt.findUnique({
    where: { id: receiptId },
    select: {
      receiptNumber: true,
      issuedAt: true,
      amount: true,
      invoice: {
        select: {
          invoiceNumber: true,
          registrationFee: true,
          testFee: true,
          serviceFee: true,
          major: { select: { name: true } },
          registration: {
            select: {
              registrationNumber: true,
              applicant: { select: { fullName: true } },
            },
          },
          payments: {
            where: { status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } },
            orderBy: { paidAt: "desc" },
            take: 1,
            select: { method: true, provider: true },
          },
        },
      },
    },
  });
  if (!receipt) {
    return Response.json({ message: "Kuitansi tidak ditemukan." }, { status: 404 });
  }

  const payment = receipt.invoice.payments[0];
  const pdf = await renderToBuffer(
    <ReceiptDocument
      receipt={{
        receiptNumber: receipt.receiptNumber,
        issuedAt: receipt.issuedAt,
        amount: receipt.amount,
        invoiceNumber: receipt.invoice.invoiceNumber,
        name: receipt.invoice.registration.applicant.fullName,
        registrationNumber: receipt.invoice.registration.registrationNumber,
        majorName: receipt.invoice.major?.name ?? null,
        methodLabel: paymentMethodLabel(payment?.method ?? null, payment?.provider),
        registrationFee: receipt.invoice.registrationFee,
        testFee: receipt.invoice.testFee,
        serviceFee: receipt.invoice.serviceFee,
      }}
    />,
  );

  const safeName = receipt.receiptNumber.replace(/[^A-Za-z0-9-]/g, "_");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="kuitansi-${safeName}.pdf"`,
      "Content-Type": "application/pdf",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
