"use client";

import {
  Archive,
  Bold,
  CalendarClock,
  Check,
  FileImage,
  Italic,
  Link2,
  List,
  Search,
  Underline,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import type {
  AnnouncementCategory,
  AnnouncementStatus,
  AnnouncementTargetType,
  RegistrationStatus,
} from "@/generated/prisma/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  archiveAnnouncementAction,
  cancelAnnouncementScheduleAction,
  createAnnouncementDraftAction,
  getAnnouncementRecipientCount,
  getAnnouncementRecipients,
  publishAnnouncementNowAction,
  scheduleAnnouncementAction,
  updateAnnouncementAction,
} from "./actions";

type AdminAnnouncement = {
  id: string;
  title: string;
  body: string;
  status: AnnouncementStatus;
  category: AnnouncementCategory;
  targetType: AnnouncementTargetType;
  targetValue: string | null;
  publishAt: Date | null;
  attachmentName: string | null;
  recipientCount: number;
  readCount: number;
};

type WaveOption = { id: string; name: string; sequence: number };
type MajorOption = { code: string; name: string };
type Summary = {
  scheduledAt: string | null;
  targetCount: number;
  sentCount: number;
  readCount: number;
  rizkyReadAt: string | null;
};

const categoryLabels: Record<AnnouncementCategory, string> = {
  GENERAL: "Umum",
  SCHEDULE: "Jadwal",
  PAYMENT: "Pembayaran",
  SELECTION: "Hasil Seleksi",
};

const statusLabels: Record<AnnouncementStatus, string> = {
  DRAFT: "Draf",
  SCHEDULED: "Terjadwal",
  PUBLISHED: "Tayang",
  ARCHIVED: "Diarsipkan",
};

const registrationStatusLabels: Record<RegistrationStatus, string> = {
  DRAFT: "Draf",
  SUBMITTED: "Dikirim",
  UNDER_REVIEW: "Dalam verifikasi",
  NEEDS_REVISION: "Perlu revisi",
  APPROVED: "Terverifikasi",
  REJECTED: "Ditolak",
};

const formatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function formatAnnouncementDate(value: Date | string | null) {
  if (!value) return "Belum dijadwalkan";
  return formatter.format(new Date(value)).replace(".", ":");
}

function formatCompactDate(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(value)
    .replace(".", ":");
}

function formatReadDate(value: Date | string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

function safeHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function MarkdownContent({ value }: { value: string }) {
  const lines = value.split(/\r?\n/);
  return (
    <div className="space-y-2 whitespace-pre-wrap text-sm leading-6 text-ink">
      {lines.map((line, lineIndex) => {
        const parts = line.split(
          /(\[[^\]]+\]\(https:\/\/[^)\s]+\)|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|https:\/\/[^\s]+)/g,
        );
        return (
          <p key={`${lineIndex}-${line}`}>
            {parts.map((part, partIndex) => {
              const key = `${lineIndex}-${partIndex}`;
              const markdownLink = part.match(/^\[([^\]]+)\]\((https:\/\/[^)]+)\)$/);
              if (markdownLink) {
                const href = safeHttpsUrl(markdownLink[2]);
                if (href) {
                  return (
                    <a
                      className="text-green underline"
                      href={href}
                      key={key}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {markdownLink[1]}
                    </a>
                  );
                }
              }
              if (part.startsWith("**") && part.endsWith("**")) {
                return <strong key={key}>{part.slice(2, -2)}</strong>;
              }
              if (part.startsWith("__") && part.endsWith("__")) {
                return <u key={key}>{part.slice(2, -2)}</u>;
              }
              if (
                (part.startsWith("*") && part.endsWith("*")) ||
                (part.startsWith("_") && part.endsWith("_"))
              ) {
                return <em key={key}>{part.slice(1, -1)}</em>;
              }
              if (part.startsWith("https://")) {
                return (
                  <a
                    className="text-green underline"
                    href={part}
                    key={key}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {part}
                  </a>
                );
              }
              return part;
            })}
          </p>
        );
      })}
    </div>
  );
}

function getTargetValueLabel(
  type: AnnouncementTargetType,
  value: string | null,
  waves: WaveOption[],
  majors: MajorOption[],
) {
  if (type === "ALL") return "Semua siswa";
  if (type === "WAVE") {
    const wave = waves.find((option) => option.id === value);
    return wave ? `${wave.name}` : "Gelombang";
  }
  if (type === "MAJOR") {
    return majors.find((option) => option.code === value)?.code ?? value;
  }
  return (
    Object.entries(registrationStatusLabels).find(([status]) => status === value)?.[1] ??
    "Status pendaftaran"
  );
}

function categoryValue(value: string) {
  switch (value) {
    case "SCHEDULE":
      return "SCHEDULE";
    case "PAYMENT":
      return "PAYMENT";
    case "SELECTION":
      return "SELECTION";
    default:
      return "GENERAL";
  }
}

function targetValue(value: string) {
  switch (value) {
    case "WAVE":
      return "WAVE";
    case "MAJOR":
      return "MAJOR";
    case "STATUS":
      return "STATUS";
    default:
      return "ALL";
  }
}

function ActionMessage({
  message,
  success,
}: {
  message: string;
  success: boolean;
}) {
  return (
    <p
      className={cn(
        "rounded-xl px-4 py-3 text-sm",
        success ? "bg-light text-dark" : "bg-red-50 text-red-700",
      )}
      role={success ? "status" : "alert"}
    >
      {message}
    </p>
  );
}

function AnnouncementDetailModal({
  announcement,
  open,
  onOpenChange,
}: {
  announcement: AdminAnnouncement | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof getAnnouncementRecipients>
  > | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!announcement || !open) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      setLoading(true);
      setErrorMessage("");
      void getAnnouncementRecipients({
        announcementId: announcement.id,
        search,
        page,
      })
        .then((response) => {
          if (!active) return;
          setResult(response);
          if (!response.success) setErrorMessage(response.message);
        })
        .catch(() => {
          if (active) setErrorMessage("Daftar penerima gagal dimuat.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, search ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [announcement, open, search, page]);

  if (!announcement) return null;
  const recipients = result?.success ? result.recipients : [];
  const totalPages = result?.success ? result.totalPages : 1;
  return (
    <Modal
      onOpenChange={onOpenChange}
      open={open}
      title="Detail pengumuman dan penerima"
    >
      <div className="space-y-5">
        <div>
          <p className="text-xs font-medium uppercase text-muted">
            {categoryLabels[announcement.category]} · {statusLabels[announcement.status]}
          </p>
          <h3 className="mt-2 text-lg font-semibold text-ink">
            {announcement.title}
          </h3>
          <div className="mt-3 rounded-xl bg-bg p-4">
            <MarkdownContent value={announcement.body} />
          </div>
          <p className="mt-3 text-sm text-muted">
            Terkirim {announcement.recipientCount} · Dibaca {announcement.readCount}
          </p>
        </div>
        <div>
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h4 className="font-semibold text-ink">Daftar penerima</h4>
            <div className="relative w-full sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                size={16}
              />
              <Input
                aria-label="Cari penerima"
                className="pl-9"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama atau nomor pendaftaran"
                value={search}
              />
            </div>
          </div>
          {errorMessage ? (
            <ActionMessage message={errorMessage} success={false} />
          ) : loading ? (
            <div aria-busy="true" className="space-y-2 py-4">
              <div className="h-10 animate-pulse rounded-lg bg-slate-200" />
              <div className="h-10 animate-pulse rounded-lg bg-slate-200" />
            </div>
          ) : recipients.length ? (
            <>
              <div className="max-h-72 overflow-auto rounded-xl border border-line">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Penerima</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recipients.map((recipient) => (
                      <TableRow key={recipient.id}>
                        <TableCell>
                          <p className="font-medium text-ink">{recipient.user.name}</p>
                          <p className="mt-1 text-xs text-muted">
                            {recipient.user.applicant?.registrationNumber ?? recipient.user.email}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p>{recipient.readAt ? "Dibaca" : "Terkirim"}</p>
                          <p className="mt-1 text-xs text-muted">
                            {recipient.readAt
                              ? formatAnnouncementDate(recipient.readAt)
                              : formatAnnouncementDate(recipient.sentAt)}
                          </p>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-muted">
                <span>{result?.success ? result.total : 0} penerima</span>
                <Pagination
                  onPageChange={setPage}
                  page={page}
                  totalPages={totalPages}
                />
              </div>
            </>
          ) : (
            <EmptyState
              className="py-8"
              description="Penerima akan tampil setelah pengumuman diterbitkan."
              title="Belum ada penerima"
            />
          )}
        </div>
      </div>
    </Modal>
  );
}

export function AnnouncementManager({
  initialAnnouncements,
  waves,
  majors,
  defaultWaveId,
  summary,
}: {
  initialAnnouncements: AdminAnnouncement[];
  waves: WaveOption[];
  majors: MajorOption[];
  defaultWaveId: string;
  summary: Summary;
}) {
  const router = useRouter();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState("Persiapan tes TKA gelombang 1");
  const [body, setBody] = useState(
    "Tes TKA dilaksanakan Senin, 18 Januari 2027 pukul 08.00–10.00 WIB.\nPeserta Lab Komputer 2 diminta hadir 30 menit sebelum tes dimulai.\nBawa kartu tes, alat tulis, dan identitas diri.",
  );
  const [category, setCategory] = useState<AnnouncementCategory>("SCHEDULE");
  const [audienceType, setAudienceType] =
    useState<AnnouncementTargetType>("WAVE");
  const [audienceValue, setAudienceValue] = useState(defaultWaveId);
  const [scheduleAt, setScheduleAt] = useState("2027-01-15T10:00");
  const [recipientCount, setRecipientCount] = useState(summary.targetCount);
  const [recipientLoading, setRecipientLoading] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<AdminAnnouncement | null>(null);
  const [search, setSearch] = useState("");
  const [tablePage, setTablePage] = useState(1);
  const [message, setMessage] = useState("");
  const [messageSuccess, setMessageSuccess] = useState(true);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      setRecipientLoading(true);
      void getAnnouncementRecipientCount(
        audienceType,
        audienceType === "ALL" ? null : audienceValue,
      )
        .then((result) => {
          if (!active) return;
          if (result.success) setRecipientCount(result.count);
          else {
            setMessage(result.message);
            setMessageSuccess(false);
          }
        })
        .catch(() => {
          if (active) {
            setMessage("Jumlah penerima gagal dihitung.");
            setMessageSuccess(false);
          }
        })
        .finally(() => {
          if (active) setRecipientLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [audienceType, audienceValue]);

  const visibleAnnouncements = initialAnnouncements.filter((announcement) =>
    announcement.title.toLocaleLowerCase("id-ID").includes(search.toLocaleLowerCase("id-ID")),
  );
  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(visibleAnnouncements.length / pageSize));
  const pagedAnnouncements = visibleAnnouncements.slice(
    (tablePage - 1) * pageSize,
    tablePage * pageSize,
  );

  const formData = useCallback(() => {
    const data = new FormData();
    data.set("title", title);
    data.set("body", body);
    data.set("category", category);
    data.set("targetType", audienceType);
    data.set("targetValue", audienceType === "ALL" ? "" : audienceValue);
    if (attachment) data.set("attachment", attachment);
    return data;
  }, [attachment, audienceType, audienceValue, body, category, title]);

  function showResult(
    result: { success: boolean; message: string; announcementId?: string },
  ) {
    setMessage(result.message);
    setMessageSuccess(result.success);
    if (result.success && result.announcementId) setEditingId(result.announcementId);
    if (result.success) router.refresh();
  }

  function saveDraft() {
    setMessage("");
    startTransition(async () => {
      const data = formData();
      const result = editingId
        ? await updateAnnouncementAction(editingId, data)
        : await createAnnouncementDraftAction(data);
      showResult(result);
    });
  }

  function scheduleAnnouncement() {
    setMessage("");
    if (!scheduleAt || Number.isNaN(new Date(`${scheduleAt}:00+07:00`).getTime())) {
      setMessage("Waktu tayang tidak valid.");
      setMessageSuccess(false);
      return;
    }
    startTransition(async () => {
      const data = formData();
      const saveResult = editingId
        ? await updateAnnouncementAction(editingId, data)
        : await createAnnouncementDraftAction(data);
      if (!saveResult.success) {
        showResult(saveResult);
        return;
      }
      const id = saveResult.announcementId ?? editingId;
      if (!id) {
        showResult({ success: false, message: "ID pengumuman tidak ditemukan." });
        return;
      }
      setEditingId(id);
      const scheduledDate = new Date(`${scheduleAt}:00+07:00`).toISOString();
      showResult(await scheduleAnnouncementAction(id, scheduledDate));
    });
  }

  function publishNow(announcementId?: string) {
    setMessage("");
    startTransition(async () => {
      let id: string | undefined = announcementId ?? editingId ?? undefined;
      if (!announcementId) {
        const saveResult = editingId
          ? await updateAnnouncementAction(editingId, formData())
          : await createAnnouncementDraftAction(formData());
        if (!saveResult.success) {
          showResult(saveResult);
          return;
        }
        id = saveResult.announcementId ?? editingId ?? undefined;
      }
      if (!id) {
        showResult({ success: false, message: "ID pengumuman tidak ditemukan." });
        return;
      }
      showResult(await publishAnnouncementNowAction(id));
    });
  }

  function editAnnouncement(announcement: AdminAnnouncement) {
    setEditingId(announcement.id);
    setTitle(announcement.title);
    setBody(announcement.body);
    setCategory(announcement.category);
    setAudienceType(announcement.targetType);
    setAudienceValue(announcement.targetValue ?? defaultWaveId);
    if (announcement.publishAt) {
      const date = new Date(announcement.publishAt);
      const parts = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
      setScheduleAt(parts.replace(" ", "T"));
    }
    setMessage(`Mengedit: ${announcement.title}`);
    setMessageSuccess(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function insertMarkdown(before: string, after = before) {
    const textarea = bodyRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = body.slice(start, end) || "teks";
    const next = `${body.slice(0, start)}${before}${selected}${after}${body.slice(end)}`;
    setBody(next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
    });
  }

  function runRowAction(
    action: (id: string) => Promise<{ success: boolean; message: string }>,
    id: string,
  ) {
    startTransition(async () => {
      const result = await action(id);
      showResult(result);
    });
  }

  const scheduleLabel = summary.scheduledAt
    ? `${formatAnnouncementDate(summary.scheduledAt)
        .replace(",", " ·")
        .replace(":", ".")} WIB`
    : "15 Jan 2027 · 10.00 WIB";
  const readPercentage = summary.targetCount
    ? ((summary.readCount / summary.targetCount) * 100).toLocaleString("id-ID", {
        maximumFractionDigits: 1,
      })
    : "0";

  return (
    <div className="space-y-6">
      <PageHeader
        description="Informasi terarah, diterima siswa tepat waktu."
        title="Pengumuman"
      />

      <Card>
        <h2 className="mb-5 text-lg font-semibold text-ink">Editor pengumuman</h2>
        <div className="space-y-5">
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-ink">
              Judul pengumuman
            </span>
            <Input
              maxLength={160}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Contoh: Persiapan tes TKA gelombang 1"
              value={title}
            />
          </label>

          <div>
            <div aria-label="Pemformatan isi pengumuman" className="mb-2 flex flex-wrap gap-1">
              <ToolbarButton label="Tebal" onClick={() => insertMarkdown("**")}>
                <Bold size={16} />
              </ToolbarButton>
              <ToolbarButton label="Miring" onClick={() => insertMarkdown("*")}>
                <Italic size={16} />
              </ToolbarButton>
              <ToolbarButton label="Garis bawah" onClick={() => insertMarkdown("__")}>
                <Underline size={16} />
              </ToolbarButton>
              <ToolbarButton
                label="Tautan"
                onClick={() => insertMarkdown("[", "](https://tautan)")}
              >
                <Link2 size={16} /> Tautan
              </ToolbarButton>
              <ToolbarButton label="Daftar" onClick={() => insertMarkdown("\n- ", "")}>
                <List size={16} /> Daftar
              </ToolbarButton>
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm text-muted hover:bg-bg">
                <FileImage aria-hidden="true" size={16} />
                Lampiran
                <input
                  accept="application/pdf,image/jpeg,image/png"
                  className="sr-only"
                  onChange={(event) => setAttachment(event.target.files?.[0] ?? null)}
                  type="file"
                />
              </label>
            </div>
            <label className="block">
              <span className="sr-only">Isi pengumuman</span>
              <Textarea
                className="min-h-36"
                maxLength={10_000}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Tulis informasi yang akan diterima siswa."
                ref={bodyRef}
                value={body}
              />
            </label>
            {attachment && (
              <p className="mt-2 text-xs text-muted">
                Lampiran: {attachment.name} · {(attachment.size / 1024 / 1024).toFixed(2)} MB
              </p>
            )}
            <p className="mt-2 text-xs text-muted">
              Isi disimpan sebagai teks/Markdown sederhana. HTML tidak dirender.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-ink">Kategori</span>
              <Select
                onChange={(event) => setCategory(categoryValue(event.target.value))}
                value={category}
              >
                {Object.entries(categoryLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
            </label>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink">Target penerima</span>
                <Select
                  onChange={(event) => {
                    const nextType = targetValue(event.target.value);
                    setAudienceType(nextType);
                    if (nextType === "WAVE") setAudienceValue(defaultWaveId);
                    else if (nextType === "MAJOR") setAudienceValue(majors[0]?.code ?? "");
                    else if (nextType === "STATUS") setAudienceValue("SUBMITTED");
                    else setAudienceValue("");
                  }}
                  value={audienceType}
                >
                  <option value="ALL">Semua siswa</option>
                  <option value="WAVE">Gelombang</option>
                  <option value="MAJOR">Per jurusan</option>
                  <option value="STATUS">Per status</option>
                </Select>
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink">
                  {audienceType === "WAVE" ? "Pilih gelombang" : "Rincian target"}
                </span>
                <Select
                  disabled={audienceType === "ALL"}
                  onChange={(event) => setAudienceValue(event.target.value)}
                  value={audienceType === "ALL" ? "" : audienceValue}
                >
                  {audienceType === "ALL" ? (
                    <option value="">Semua siswa</option>
                  ) : audienceType === "WAVE" ? (
                    waves.map((wave) => (
                      <option key={wave.id} value={wave.id}>{wave.name}</option>
                    ))
                  ) : audienceType === "MAJOR" ? (
                    majors.map((major) => (
                      <option key={major.code} value={major.code}>{major.code} · {major.name}</option>
                    ))
                  ) : (
                    Object.entries(registrationStatusLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))
                  )}
                </Select>
              </label>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs text-muted">Jumlah penerima terhitung</p>
              <p aria-live="polite" className="mt-1 text-sm font-medium text-ink">
                {audienceType === "WAVE"
                  ? `${waves.find((wave) => wave.id === audienceValue)?.name ?? "Gelombang 1"} · `
                  : ""}
                {recipientLoading ? "Menghitung..." : `${recipientCount} siswa`}
              </p>
            </div>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-ink">Jadwal tayang</span>
              <Input
                onChange={(event) => setScheduleAt(event.target.value)}
                type="datetime-local"
                value={scheduleAt}
              />
            </label>
          </div>

          {message && <ActionMessage message={message} success={messageSuccess} />}
          <div className="flex flex-wrap gap-3">
            <Button disabled={isPending || recipientLoading} onClick={scheduleAnnouncement}>
              <CalendarClock aria-hidden="true" size={16} />
              Jadwalkan tayang
            </Button>
            <Button
              disabled={isPending}
              onClick={saveDraft}
              variant="secondary"
            >
              Simpan draf
            </Button>
            <Button
              disabled={isPending}
              onClick={() => setPreviewOpen(true)}
              variant="ghost"
            >
              Pratinjau sebagai siswa
            </Button>
            <Button
              disabled={isPending || recipientLoading}
              onClick={() => publishNow()}
              variant="secondary"
            >
              <Check aria-hidden="true" size={16} />
              Terbitkan sekarang
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Jadwal tayang"
          note="Gelombang 1"
          value={scheduleLabel.replace(" 2027", "").replace(", 2027", " 2027")}
        />
        <SummaryCard
          label="Target penerima"
          note="Portal siswa & email"
          value={summary.targetCount.toLocaleString("id-ID")}
        />
        <SummaryCard
          label="Terkirim"
          note={summary.targetCount ? "100% berhasil terkirim" : "Belum ada penerima"}
          value={summary.sentCount.toLocaleString("id-ID")}
        />
        <SummaryCard
          label="Sudah dibaca"
          note={`${readPercentage}% penerima`}
          value={summary.readCount.toLocaleString("id-ID")}
        />
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-ink">Riwayat & laporan pengiriman</h2>
          <div className="relative w-full sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              size={16}
            />
            <Input
              aria-label="Cari pengumuman"
              className="pl-9"
              onChange={(event) => {
                setSearch(event.target.value);
                setTablePage(1);
              }}
              placeholder="Cari pengumuman"
              value={search}
            />
          </div>
        </div>
        {pagedAnnouncements.length ? (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pengumuman</TableHead>
                  <TableHead>Tayang</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Terkirim / Dibaca</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedAnnouncements.map((announcement) => (
                  <TableRow key={announcement.id}>
                    <TableCell>
                      <button
                        className="text-left font-medium text-ink hover:text-green"
                        onClick={() => setSelectedAnnouncement(announcement)}
                        type="button"
                      >
                        {announcement.title}
                      </button>
                      <p className="mt-1 text-xs text-muted">
                        {categoryLabels[announcement.category]}
                        {" · "}
                        {getTargetValueLabel(
                          announcement.targetType,
                          announcement.targetValue,
                          waves,
                          majors,
                        )}
                        {announcement.attachmentName
                          ? ` · Lampiran ${announcement.attachmentName}`
                          : ""}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted">
                      {formatCompactDate(announcement.publishAt)}
                    </TableCell>
                    <TableCell>
                      <span className={cn(
                        "inline-flex rounded-full px-3 py-1 text-xs font-medium",
                        announcement.status === "PUBLISHED"
                          ? "bg-light text-dark"
                          : announcement.status === "SCHEDULED"
                            ? "bg-amber-100 text-amber-800"
                            : announcement.status === "ARCHIVED"
                              ? "bg-slate-100 text-slate-600"
                              : "bg-bg text-muted",
                      )}>
                        {statusLabels[announcement.status]}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {announcement.recipientCount} / {announcement.readCount}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          onClick={() => setSelectedAnnouncement(announcement)}
                          size="sm"
                          variant="ghost"
                        >
                          Detail
                        </Button>
                        {["DRAFT", "SCHEDULED"].includes(announcement.status) && (
                          <Button
                            onClick={() => editAnnouncement(announcement)}
                            size="sm"
                            variant="secondary"
                          >
                            Edit
                          </Button>
                        )}
                        {announcement.status === "SCHEDULED" && (
                          <Button
                            disabled={isPending}
                            onClick={() =>
                              runRowAction(cancelAnnouncementScheduleAction, announcement.id)
                            }
                            size="sm"
                            variant="ghost"
                          >
                            Batalkan jadwal
                          </Button>
                        )}
                        {announcement.status !== "ARCHIVED" && (
                          <Button
                            aria-label={`Arsipkan ${announcement.title}`}
                            disabled={isPending}
                            onClick={() => runRowAction(archiveAnnouncementAction, announcement.id)}
                            size="sm"
                            variant="ghost"
                          >
                            <Archive aria-hidden="true" size={15} />
                            Arsipkan
                          </Button>
                        )}
                        {announcement.status === "DRAFT" && (
                          <Button
                            disabled={isPending}
                            onClick={() => publishNow(announcement.id)}
                            size="sm"
                          >
                            Terbitkan
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex flex-col gap-3 border-t border-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted">
                Menampilkan {pagedAnnouncements.length} dari {visibleAnnouncements.length} pengumuman
              </p>
              <Pagination onPageChange={setTablePage} page={tablePage} totalPages={totalPages} />
            </div>
          </>
        ) : (
          <EmptyState
            description={
              search
                ? "Coba kata kunci lain."
                : "Simpan draf pertama untuk mulai membuat pengumuman."
            }
            title={search ? "Pengumuman tidak ditemukan" : "Belum ada pengumuman"}
          />
        )}
      </Card>

      <div className="rounded-xl bg-slate-200 px-5 py-4 text-sm text-ink">
        Admin terbitkan pengumuman → Pengumuman & notifikasi siswa.{" "}
        {summary.rizkyReadAt
          ? `Dibaca Rizky: ${formatReadDate(summary.rizkyReadAt)} WIB.`
          : "Status baca disinkronkan dari portal siswa."}
      </div>

      <Modal onOpenChange={setPreviewOpen} open={previewOpen} title="Pratinjau sebagai siswa">
        <div className="space-y-4 rounded-2xl bg-bg p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-light px-3 py-1 text-xs font-medium text-dark">
              {categoryLabels[category]}
            </span>
            <span className="text-xs text-muted">Pengumuman · SPMB 2027/2028</span>
          </div>
          <h3 className="text-xl font-semibold text-ink">{title || "Judul pengumuman"}</h3>
          <MarkdownContent value={body || "Isi pengumuman tampil di sini."} />
          {attachment && (
            <p className="rounded-xl border border-line bg-white p-3 text-sm">
              Lampiran: {attachment.name}
            </p>
          )}
          <p className="text-xs text-muted">Dijadwalkan {scheduleLabel}</p>
        </div>
      </Modal>

      <AnnouncementDetailModal
        announcement={selectedAnnouncement}
        onOpenChange={(open) => {
          if (!open) setSelectedAnnouncement(null);
        }}
        open={selectedAnnouncement !== null}
      />
    </div>
  );
}

function SummaryCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-3 text-3xl font-bold tracking-tight text-ink">{value}</p>
      <p className="mt-3 text-xs text-muted">{note}</p>
    </Card>
  );
}

function ToolbarButton({
  children,
  label,
  onClick,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      aria-label={label}
      className="min-h-9"
      onClick={onClick}
      size="sm"
      type="button"
      variant="ghost"
    >
      {children}
    </Button>
  );
}
