"use client";

import { Check, Download, Eye, FileText, RefreshCw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import {
  PAYMENT_SNAPSHOT_LABEL,
  activePaymentMethodLabels,
  activePaymentMethods,
  calculateFeeTotal,
  formatCompactRupiah,
  formatRupiah,
  paymentFailureReasonLabels,
  paymentFailureReasons,
  transactionStatusLabels,
  transactionStatusTone,
  type ActivePaymentMethod,
  type PaymentFailureReason,
  type TransactionFilters,
} from "@/server/services/payment-rules";
import type { PaymentsPageData, TransactionRow } from "@/server/services/payments";
import {
  issueReceipt,
  loadTransactionsAction,
  markPaymentFailed,
  rejectPaymentProof,
  runReconciliation,
  saveFeeSettings,
  validatePaymentProof,
  type PaymentActionResult,
} from "./actions";

type Notice = { variant: "success" | "error"; title: string; message?: string };

const statusFilterOptions: { value: TransactionFilters["status"]; label: string }[] = [
  { value: "ALL", label: "Semua status" },
  { value: "UNPAID", label: "Belum dibayar" },
  { value: "AWAITING", label: "Perlu verifikasi" },
  { value: "PAID", label: "Lunas" },
  { value: "FAILED", label: "Gagal" },
];

function formatDateTime(value: Date | string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(value))
    .replace(".", ":");
}

function parseRupiahInput(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

function SectionAnchorButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      className="inline-flex min-h-9 items-center rounded-lg border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-bg"
      href={href}
    >
      {children}
    </a>
  );
}

export function PaymentManager({ data }: { data: PaymentsPageData }) {
  const router = useRouter();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isPending, startTransition] = useTransition();

  // Transaksi
  const [transactions, setTransactions] = useState(data.transactions);
  const [filters, setFilters] = useState<TransactionFilters>({
    search: "",
    status: "ALL",
    method: "ALL",
    page: 1,
  });
  const [detailRow, setDetailRow] = useState<TransactionRow | null>(null);
  const [failedDetailId, setFailedDetailId] = useState<string | null>(null);
  const [failTarget, setFailTarget] = useState<{ paymentId: string; name: string } | null>(null);
  const [failureReason, setFailureReason] = useState<PaymentFailureReason>("GATEWAY_FAILED");
  const [failureNote, setFailureNote] = useState("");

  // Bukti transfer
  const [selectedProofId, setSelectedProofId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [showProofFile, setShowProofFile] = useState(false);

  // Biaya & metode
  const [registrationFee, setRegistrationFee] = useState(String(data.fees.registrationFee));
  const [testFee, setTestFee] = useState(String(data.fees.testFee));
  const [serviceFee, setServiceFee] = useState(String(data.fees.serviceFee));
  const [methods, setMethods] = useState<ActivePaymentMethod[]>(data.fees.methods);

  const proofs = data.awaitingProofs;
  const selectedProof = useMemo(
    () => proofs.find((item) => item.paymentId === selectedProofId) ?? proofs[0] ?? null,
    [proofs, selectedProofId],
  );

  // Sinkronkan form biaya saat nilai tersimpan di server berubah. Dilakukan
  // saat render (bukan di useEffect) sesuai panduan React untuk menyesuaikan
  // state dari props.
  const savedFeesKey = [
    data.fees.registrationFee,
    data.fees.testFee,
    data.fees.serviceFee,
    data.fees.methods.join(","),
  ].join("|");
  const [syncedFeesKey, setSyncedFeesKey] = useState(savedFeesKey);
  if (syncedFeesKey !== savedFeesKey) {
    setSyncedFeesKey(savedFeesKey);
    setRegistrationFee(String(data.fees.registrationFee));
    setTestFee(String(data.fees.testFee));
    setServiceFee(String(data.fees.serviceFee));
    setMethods(data.fees.methods);
  }

  const feeTotal = calculateFeeTotal({
    registrationFee: parseRupiahInput(registrationFee),
    testFee: parseRupiahInput(testFee),
    serviceFee: parseRupiahInput(serviceFee),
  });

  function show(result: PaymentActionResult, successTitle: string) {
    setNotice(
      result.success
        ? { variant: "success", title: successTitle, message: result.message }
        : { variant: "error", title: "Aksi gagal", message: result.message },
    );
  }

  function refreshTransactions(next: TransactionFilters) {
    startTransition(async () => {
      const result = await loadTransactionsAction(next);
      if (!result.success) {
        setNotice({ variant: "error", title: "Transaksi gagal dimuat", message: result.message });
        return;
      }
      setTransactions(result.data);
    });
  }

  function updateFilters(patch: Partial<TransactionFilters>) {
    const next = { ...filters, ...patch, page: patch.page ?? 1 };
    setFilters(next);
    refreshTransactions(next);
  }

  function runAction(
    action: () => Promise<PaymentActionResult>,
    successTitle: string,
    after?: () => void,
  ) {
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      show(result, successTitle);
      if (result.success) {
        after?.();
        router.refresh();
        refreshTransactions(filters);
      }
    });
  }

  const awaitingCount = data.summary.awaitingCount;

  return (
    <div className="space-y-6">
      <PageHeader
        description={`Kelola tagihan dan rekonsiliasi · Snapshot ${PAYMENT_SNAPSHOT_LABEL}`}
        title="Pembayaran"
      />

      {notice && (
        <Toast onDismiss={() => setNotice(null)} title={notice.title} variant={notice.variant}>
          {notice.message}
        </Toast>
      )}

      <div className="rounded-card border border-light bg-light px-5 py-4 text-sm font-medium text-dark">
        {awaitingCount > 0
          ? `${awaitingCount.toLocaleString("id-ID")} bukti pembayaran dari siswa menunggu verifikasi. Transaksi yang valid diteruskan ke Laporan Kepala Sekolah.`
          : "Tidak ada bukti pembayaran yang menunggu verifikasi. Transaksi yang valid diteruskan ke Laporan Kepala Sekolah."}
      </div>

      <div className="flex flex-wrap gap-2">
        <SectionAnchorButton href="#transaksi">Transaksi</SectionAnchorButton>
        <SectionAnchorButton href="#verifikasi-bukti">Verifikasi bukti</SectionAnchorButton>
        <SectionAnchorButton href="#biaya-metode">Biaya &amp; metode</SectionAnchorButton>
        <SectionAnchorButton href="#pembayaran-gagal">Pembayaran gagal</SectionAnchorButton>
        <SectionAnchorButton href="#rekonsiliasi">Rekonsiliasi</SectionAnchorButton>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          detail={`${data.summary.paidCount.toLocaleString("id-ID")} × ${formatRupiah(data.fees.total)}`}
          label="Penerimaan bruto"
          value={formatCompactRupiah(data.summary.grossAmount)}
        />
        <StatCard
          detail={`${data.summary.failedCount.toLocaleString("id-ID")} tagihan gagal`}
          label="Pembayaran gagal"
          value={formatCompactRupiah(data.summary.failedAmount)}
        />
        <StatCard
          detail="Hanya pembayaran berstatus lunas"
          label="Penerimaan neto"
          value={formatCompactRupiah(data.summary.netAmount)}
        />
        <StatCard
          detail={`${formatRupiah(data.summary.awaitingAmount)} belum diakui`}
          label="Menunggu bukti"
          value={data.summary.awaitingCount.toLocaleString("id-ID")}
        />
      </div>

      <Card className="overflow-hidden p-0" id="transaksi">
        <div className="flex flex-col gap-4 p-6">
          <h2 className="text-lg font-semibold text-ink">Transaksi terbaru</h2>
          <form
            className="grid gap-3 lg:grid-cols-[1fr_12rem_12rem_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              refreshTransactions({ ...filters, page: 1 });
            }}
          >
            <label className="relative block">
              <span className="sr-only">Cari transaksi</span>
              <Search aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} />
              <Input
                className="pl-11"
                onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
                placeholder="Cari tagihan, nama, atau nomor"
                value={filters.search}
              />
            </label>
            <label className="block">
              <span className="sr-only">Status</span>
              <Select
                onChange={(event) =>
                  updateFilters({ status: event.target.value as TransactionFilters["status"] })
                }
                value={filters.status}
              >
                {statusFilterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="sr-only">Metode</span>
              <Select
                onChange={(event) =>
                  updateFilters({ method: event.target.value as TransactionFilters["method"] })
                }
                value={filters.method}
              >
                <option value="ALL">Semua metode</option>
                {activePaymentMethods.map((method) => (
                  <option key={method} value={method}>
                    {activePaymentMethodLabels[method]}
                  </option>
                ))}
              </Select>
            </label>
            <Button disabled={isPending} type="submit" variant="secondary">
              <RefreshCw aria-hidden="true" size={16} />
              Cari
            </Button>
          </form>
        </div>

        {transactions.rows.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tagihan / siswa</TableHead>
                <TableHead>Metode</TableHead>
                <TableHead>Nominal</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.rows.map((row) => (
                <TableRow key={row.paymentId}>
                  <TableCell>
                    <p className="font-medium text-ink">{row.invoiceNumber}</p>
                    <p className="mt-1 text-xs text-muted">
                      {row.name} · {row.registrationNumber}
                    </p>
                  </TableCell>
                  <TableCell>{row.methodLabel}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatRupiah(row.amount)}</TableCell>
                  <TableCell>
                    <Badge tone={transactionStatusTone(row.status)}>
                      {transactionStatusLabels[row.status]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <RowAction
                      isPending={isPending}
                      onIssueReceipt={() =>
                        runAction(() => issueReceipt({ paymentId: row.paymentId }), "Kuitansi diterbitkan")
                      }
                      onMarkFailed={() => {
                        setFailureReason("GATEWAY_FAILED");
                        setFailureNote("");
                        setFailTarget({ paymentId: row.paymentId, name: row.name });
                      }}
                      onOpenDetail={() => setDetailRow(row)}
                      onSelectProof={() => {
                        setSelectedProofId(row.paymentId);
                        setRejectNote("");
                        document
                          .getElementById("verifikasi-bukti")
                          ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      row={row}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            description="Ubah kata kunci atau filter untuk melihat transaksi lain."
            title="Transaksi tidak ditemukan"
          />
        )}

        <div className="flex flex-col items-center justify-between gap-3 p-6 sm:flex-row">
          <p className="text-sm text-muted">
            {transactions.total.toLocaleString("id-ID")} transaksi · Halaman {transactions.page} dari{" "}
            {transactions.totalPages}
          </p>
          {transactions.totalPages > 1 && (
            <PaginationWindow
              onPageChange={(page) => updateFilters({ page })}
              page={transactions.page}
              totalPages={transactions.totalPages}
            />
          )}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card id="verifikasi-bukti">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink">
              {selectedProof ? `Verifikasi bukti · ${selectedProof.name}` : "Verifikasi bukti"}
            </h2>
            {proofs.length > 1 && selectedProof && (
              <label className="block w-full sm:w-64">
                <span className="sr-only">Pilih bukti</span>
                <Select
                  onChange={(event) => {
                    setSelectedProofId(event.target.value);
                    setRejectNote("");
                  }}
                  value={selectedProof.paymentId}
                >
                  {proofs.map((proof) => (
                    <option key={proof.paymentId} value={proof.paymentId}>
                      {proof.name} · {proof.registrationNumber}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>

          {selectedProof ? (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-dashed border-line bg-bg p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Bukti transfer · contoh
                </p>
                <p className="mt-3 text-3xl font-bold text-ink">{formatRupiah(selectedProof.amount)}</p>
                <p className="mt-2 text-sm text-muted">{formatDateTime(selectedProof.submittedAt)} WIB</p>
                <p className="mt-1 text-sm text-ink">Referensi: {selectedProof.reference}</p>
                <p className="mt-1 text-sm text-muted">
                  Berkas:{" "}
                  {selectedProof.fileName
                    ? `${selectedProof.fileName}${selectedProof.fileSizeLabel ? ` · ${selectedProof.fileSizeLabel}` : ""}`
                    : "belum ada berkas terunggah (data contoh)"}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {selectedProof.invoiceNumber} · {selectedProof.registrationNumber}
                </p>
              </div>
              <Button onClick={() => setShowProofFile(true)} variant="secondary">
                <Eye aria-hidden="true" size={16} />
                Buka bukti transfer
              </Button>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink">
                  Catatan penolakan <span className="text-muted">(wajib jika menolak)</span>
                </span>
                <Textarea
                  maxLength={500}
                  onChange={(event) => setRejectNote(event.target.value)}
                  placeholder="Contoh: Nominal pada bukti tidak sesuai tagihan."
                  value={rejectNote}
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={isPending}
                  onClick={() =>
                    runAction(
                      () => validatePaymentProof({ paymentId: selectedProof.paymentId }),
                      "Bukti divalidasi",
                      () => {
                        setRejectNote("");
                        setSelectedProofId(null);
                      },
                    )
                  }
                >
                  <Check aria-hidden="true" size={16} />
                  Validkan
                </Button>
                <Button
                  disabled={isPending}
                  onClick={() =>
                    runAction(
                      () =>
                        rejectPaymentProof({
                          paymentId: selectedProof.paymentId,
                          note: rejectNote,
                        }),
                      "Bukti ditolak",
                      () => {
                        setRejectNote("");
                        setSelectedProofId(null);
                      },
                    )
                  }
                  variant="secondary"
                >
                  Tolak + catatan
                </Button>
                <Button
                  disabled={isPending}
                  onClick={() => {
                    setFailureReason("GATEWAY_FAILED");
                    setFailureNote("");
                    setFailTarget({
                      paymentId: selectedProof.paymentId,
                      name: selectedProof.name,
                    });
                  }}
                  variant="danger"
                >
                  Tandai gagal
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState
              className="py-10"
              description="Bukti transfer baru dari siswa akan muncul di sini."
              title="Tidak ada bukti menunggu verifikasi"
            />
          )}
        </Card>

        <Card id="biaya-metode">
          <h2 className="text-lg font-semibold text-ink">Biaya &amp; metode pembayaran</h2>
          <form
            className="mt-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              runAction(
                () =>
                  saveFeeSettings({
                    registrationFee: parseRupiahInput(registrationFee),
                    testFee: parseRupiahInput(testFee),
                    serviceFee: parseRupiahInput(serviceFee),
                    methods,
                  }),
                "Pengaturan disimpan",
              );
            }}
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FeeField label="Pendaftaran" onChange={setRegistrationFee} value={registrationFee} />
              <FeeField label="Tes TKA" onChange={setTestFee} value={testFee} />
              <FeeField label="Layanan" onChange={setServiceFee} value={serviceFee} />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-bg px-4 py-3 text-sm">
              <span className="text-muted">Total tagihan</span>
              <strong className="text-ink">{formatRupiah(feeTotal)}</strong>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">Metode aktif</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {activePaymentMethods.map((method) => (
                  <label
                    className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-4 text-sm text-ink"
                    key={method}
                  >
                    <input
                      checked={methods.includes(method)}
                      className="size-4 accent-green"
                      onChange={(event) =>
                        setMethods((current) =>
                          event.target.checked
                            ? [...current, method]
                            : current.filter((item) => item !== method),
                        )
                      }
                      type="checkbox"
                    />
                    {activePaymentMethodLabels[method]}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="text-xs leading-5 text-muted">
              Perubahan hanya berlaku untuk tagihan baru. Tagihan yang sudah terbit tetap menggunakan
              total {formatRupiah(data.fees.total)}.
            </p>
            <Button disabled={isPending || methods.length === 0} type="submit">
              Simpan pengaturan biaya
            </Button>
          </form>
        </Card>
      </div>

      <Card className="space-y-5" id="pembayaran-gagal">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Pembayaran gagal</h2>
            <p className="mt-1 text-sm text-muted">
              {data.failedPayments.count.toLocaleString("id-ID")} tagihan ·{" "}
              {formatRupiah(data.failedPayments.amount)}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            Nominal tidak dihitung sebagai pemasukan.
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.failedPayments.byReason.map((item) => (
            <div className="rounded-xl border border-line bg-bg px-4 py-3" key={item.reason}>
              <p className="font-semibold text-ink">
                {item.label} — {item.count.toLocaleString("id-ID")} tagihan — {formatRupiah(item.amount)}
              </p>
            </div>
          ))}
          {data.failedPayments.byReason.length === 0 && (
            <p className="text-sm text-muted">Belum ada pembayaran gagal.</p>
          )}
        </div>

        {data.failedPayments.payments.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Siswa / pendaftaran</TableHead>
                <TableHead>Nominal</TableHead>
                <TableHead>Metode</TableHead>
                <TableHead>Alasan</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>Detail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.failedPayments.payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell>
                    <p className="font-medium text-ink">{payment.name}</p>
                    <p className="mt-1 text-xs text-muted">
                      {payment.registrationNumber} · {payment.invoiceNumber}
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatRupiah(payment.amount)}</TableCell>
                  <TableCell>{payment.methodLabel}</TableCell>
                  <TableCell>{payment.failedReasonLabel}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateTime(payment.failedAt)} WIB</TableCell>
                  <TableCell>
                    <Button
                      onClick={() => setFailedDetailId(payment.id)}
                      size="sm"
                      variant="secondary"
                    >
                      Lihat
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState description="Pembayaran yang ditandai gagal akan tercatat di sini." title="Belum ada pembayaran gagal" />
        )}

        {data.failedPayments.payments
          .filter((payment) => payment.id === failedDetailId)
          .map((payment) => (
            <div className="rounded-xl border border-line bg-bg p-5" key={payment.id}>
              <h3 className="font-semibold text-ink">
                Detail pembayaran gagal — {payment.name}
              </h3>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <DetailItem label="Nomor pendaftaran" value={payment.registrationNumber} />
                <DetailItem label="Tagihan" value={payment.invoiceNumber} />
                <DetailItem label="Nominal" value={formatRupiah(payment.amount)} />
                <DetailItem label="Metode" value={payment.methodLabel} />
                <DetailItem label="Alasan" value={payment.failedReasonLabel} />
                <DetailItem label="Catatan" value={payment.failedNote ?? "—"} />
                <DetailItem label="Waktu" value={`${formatDateTime(payment.failedAt)} WIB`} />
              </dl>
            </div>
          ))}
      </Card>

      <Card className="overflow-hidden p-0" id="rekonsiliasi">
        <div className="p-6">
          <h2 className="text-lg font-semibold text-ink">Rekonsiliasi &amp; kuitansi</h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Proses</TableHead>
              <TableHead>Referensi</TableHead>
              <TableHead>Ringkasan</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium text-ink">Rekonsiliasi bank</TableCell>
              <TableCell>{data.reconciliation.number}</TableCell>
              <TableCell className="text-muted">
                {data.reconciliation.matchedCount.toLocaleString("id-ID")} cocok ·{" "}
                {data.reconciliation.mismatchCount.toLocaleString("id-ID")} selisih{" "}
                {formatRupiah(data.reconciliation.mismatchAmount)}
              </TableCell>
              <TableCell>
                <Badge tone={data.reconciliation.status === "MATCHED" ? "green" : "yellow"}>
                  {data.reconciliation.status === "MATCHED" ? "Cocok" : "Perlu tinjauan"}
                </Badge>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium text-ink">Kuitansi digital</TableCell>
              <TableCell>{data.latestReceipt?.receiptNumber ?? "—"}</TableCell>
              <TableCell className="text-muted">
                {data.latestReceipt
                  ? `${data.latestReceipt.name} · ${formatRupiah(data.latestReceipt.amount)}`
                  : "Belum ada kuitansi"}
              </TableCell>
              <TableCell>
                <Badge tone={data.latestReceipt ? "green" : "gray"}>
                  {data.latestReceipt ? "Diterbitkan" : "—"}
                </Badge>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <div className="flex flex-wrap gap-3 p-6">
          <Button
            disabled={isPending}
            onClick={() => {
              setNotice(null);
              startTransition(async () => {
                const result = await runReconciliation();
                setNotice(
                  result.success
                    ? { variant: "success", title: "Rekonsiliasi diperbarui", message: result.message }
                    : { variant: "error", title: "Rekonsiliasi gagal", message: result.message },
                );
                if (result.success) router.refresh();
              });
            }}
            variant="secondary"
          >
            <RefreshCw aria-hidden="true" size={16} />
            Cocokkan transaksi
          </Button>
          {data.latestReceipt ? (
            <a
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-bg"
              href={`/api/admin/payments/receipts/${encodeURIComponent(data.latestReceipt.id)}`}
            >
              <Download aria-hidden="true" size={16} />
              Unduh kuitansi
            </a>
          ) : (
            <Button disabled variant="secondary">
              <Download aria-hidden="true" size={16} />
              Unduh kuitansi
            </Button>
          )}
          <a
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-bg"
            href="/api/admin/reports/export?format=XLSX&from=2027-01-01&to=2027-01-24&reportType=PAYMENT"
          >
            <FileText aria-hidden="true" size={16} />
            Ekspor transaksi
          </a>
        </div>
        <p className="px-6 pb-6 text-xs leading-5 text-muted">
          Pemasukan bersih {formatRupiah(data.summary.netAmount)} hanya menghitung pembayaran lunas.
          Rekonsiliasi membandingkan pembayaran lunas dengan ID transaksi.
        </p>
      </Card>

      <p className="text-xs leading-5 text-muted">
        Status pembayaran sama dengan yang dilihat siswa di portal. Setiap keputusan tersimpan di jejak
        audit beserta petugas dan waktunya.
      </p>

      <Modal onOpenChange={(open) => !open && setDetailRow(null)} open={detailRow !== null} title="Detail tagihan">
        {detailRow && (
          <dl className="space-y-3 text-sm">
            <DetailItem label="Tagihan" value={detailRow.invoiceNumber} />
            <DetailItem label="Siswa" value={`${detailRow.name} · ${detailRow.registrationNumber}`} />
            <DetailItem label="Jurusan" value={detailRow.majorCode ?? "—"} />
            <DetailItem label="Metode" value={detailRow.methodLabel} />
            <DetailItem label="Nominal" value={formatRupiah(detailRow.amount)} />
            <DetailItem label="Status" value={transactionStatusLabels[detailRow.status]} />
            <DetailItem label="Referensi" value={detailRow.providerReference ?? "—"} />
            <DetailItem
              label="Batas bayar"
              value={detailRow.dueAt ? `${formatDateTime(detailRow.dueAt)} WIB` : "—"}
            />
            <DetailItem
              label="Dibayar"
              value={detailRow.paidAt ? `${formatDateTime(detailRow.paidAt)} WIB` : "Belum dibayar"}
            />
          </dl>
        )}
      </Modal>

      <Modal onOpenChange={setShowProofFile} open={showProofFile} title="Bukti transfer">
        {selectedProof && (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border border-dashed border-line bg-bg p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Pratinjau contoh</p>
              <p className="mt-3 text-2xl font-bold text-ink">{formatRupiah(selectedProof.amount)}</p>
              <p className="mt-2 text-muted">Referensi {selectedProof.reference}</p>
            </div>
            <p className="text-xs leading-5 text-muted">
              Berkas bukti asli akan tampil di sini setelah unggah bukti dari portal siswa tersambung ke
              penyimpanan privat.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        onOpenChange={(open) => {
          if (!open) setFailTarget(null);
        }}
        open={failTarget !== null}
        title="Tandai pembayaran gagal"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">
            {failTarget ? `Pembayaran ${failTarget.name}` : ""}
          </p>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-ink">Alasan kegagalan</span>
            <Select
              onChange={(event) =>
                setFailureReason(event.target.value as PaymentFailureReason)
              }
              value={failureReason}
            >
              {paymentFailureReasons.map((reason) => (
                <option key={reason} value={reason}>
                  {paymentFailureReasonLabels[reason]}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-ink">Catatan (wajib)</span>
            <Textarea
              minLength={10}
              maxLength={500}
              onChange={(event) => setFailureNote(event.target.value)}
              placeholder="Minimal 10 karakter"
              value={failureNote}
            />
          </label>
          <div className="flex justify-end gap-3">
            <Button onClick={() => setFailTarget(null)} variant="secondary">
              Batal
            </Button>
            <Button
              disabled={isPending || failureNote.trim().length < 10}
              onClick={() => {
                const target = failTarget;
                if (!target) return;
                runAction(
                  () =>
                    markPaymentFailed({
                      paymentId: target.paymentId,
                      reason: failureReason,
                      note: failureNote,
                    }),
                  "Pembayaran ditandai gagal",
                  () => setFailTarget(null),
                );
              }}
              variant="danger"
            >
              Tandai gagal
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function RowAction({
  row,
  isPending,
  onOpenDetail,
  onSelectProof,
  onIssueReceipt,
  onMarkFailed,
}: {
  row: TransactionRow;
  isPending: boolean;
  onOpenDetail: () => void;
  onSelectProof: () => void;
  onIssueReceipt: () => void;
  onMarkFailed: () => void;
}) {
  const linkClass = "text-sm font-medium text-green hover:underline";
  if (row.status === "AWAITING") {
    return (
      <div className="flex flex-col items-start gap-1">
        <button className={linkClass} onClick={onSelectProof} type="button">
          Periksa →
        </button>
        <button className={linkClass} disabled={isPending} onClick={onMarkFailed} type="button">
          Tandai gagal
        </button>
      </div>
    );
  }
  if (row.status === "PAID") {
    if (row.receiptId) {
      return (
        <a className={linkClass} href={`/api/admin/payments/receipts/${encodeURIComponent(row.receiptId)}`}>
          Kuitansi →
        </a>
      );
    }
    return (
      <button className={linkClass} disabled={isPending} onClick={onIssueReceipt} type="button">
        Terbitkan →
      </button>
    );
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <button className={linkClass} onClick={onOpenDetail} type="button">
        Lihat →
      </button>
      {row.status !== "FAILED" && (
        <button className={linkClass} disabled={isPending} onClick={onMarkFailed} type="button">
          Tandai gagal
        </button>
      )}
    </div>
  );
}

function FeeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-ink">{label}</span>
      <Input
        inputMode="numeric"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
    </label>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line pb-2 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

/** Pagination dengan jendela halaman agar tidak merender ratusan tombol. */
function PaginationWindow({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 7) {
    return <Pagination onPageChange={onPageChange} page={page} totalPages={totalPages} />;
  }
  return (
    <nav aria-label="Navigasi halaman" className="flex items-center gap-2">
      <Button
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        size="sm"
        variant="secondary"
      >
        Sebelumnya
      </Button>
      <span className="px-2 text-sm text-muted">
        Halaman {page} dari {totalPages}
      </span>
      <Button
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        size="sm"
        variant="secondary"
      >
        Berikutnya
      </Button>
    </nav>
  );
}
