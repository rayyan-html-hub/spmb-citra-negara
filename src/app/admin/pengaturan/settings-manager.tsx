"use client";

import {
  BookOpen,
  Check,
  CircleAlert,
  Copy,
  Plus,
  Save,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useMemo,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { site } from "@/config/site";
import {
  activePaymentMethodLabels,
  activePaymentMethods,
  calculateFeeTotal,
  formatRupiah,
  type ActivePaymentMethod,
} from "@/server/services/payment-rules";
import type {
  MajorInput,
  ProfileInput,
  WaveScheduleInput,
} from "@/server/services/settings-rules";
import type { SettingsPageData } from "@/server/services/settings";
import type { SettingsActionResult } from "./actions";
import {
  addScheduleWave,
  changeFirstAdminPassword,
  editCommitteeMember,
  inviteCommitteeMember,
  resendCommitteeInvitation,
  saveMajorSettings,
  savePaymentSettings,
  saveScheduleSettings,
  saveSchoolProfile,
  setActiveWave,
  setCommitteeMemberStatus,
  setMajorStatus,
} from "./actions";

type Tab = "jurusan" | "jadwal" | "biaya" | "profil" | "akun";
type Notice = { variant: "success" | "error"; title: string; message: string };
type EditorMajor = MajorInput;

const tabs: { id: Tab; label: string }[] = [
  { id: "jurusan", label: "Jurusan & kuota" },
  { id: "jadwal", label: "Gelombang & jadwal" },
  { id: "biaya", label: "Biaya & metode" },
  { id: "profil", label: "Profil sekolah" },
  { id: "akun", label: "Akun panitia" },
];

function parseList(value: string | undefined, fallback: string[] = []) {
  if (!value) return fallback;
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    return value
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return fallback;
}

function lineValues(value: string) {
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium text-ink">
      <span>{label}</span>
      {children}
      {error && (
        <span className="block text-xs font-normal text-red-700">{error}</span>
      )}
    </label>
  );
}

function ErrorMessage({ children }: { children?: string }) {
  return children ? (
    <p className="text-sm text-red-700" role="alert">
      {children}
    </p>
  ) : null;
}

function createMajorDraft(
  major?: SettingsPageData["majors"][number],
): EditorMajor {
  return {
    id: major?.id,
    code: major?.code ?? "",
    name: major?.name ?? "",
    shortDescription: major?.shortDescription ?? "",
    description: major?.description ?? "",
    quota: major?.quota ?? 40,
    learnings: major?.learnings ?? [],
    coreSubjects: major?.coreSubjects ?? [],
    careerProspects: major?.careerProspects ?? [],
    skills: major?.skills ?? "",
    facilities: major?.facilities ?? "",
    icon: major?.icon ?? "graduation-cap",
  };
}

function parseMoney(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

function toJakartaDate(value: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function formatScheduleDate(value: string) {
  if (!value) return "Jadwal akan diumumkan";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${value}T00:00:00+07:00`));
}

export function SettingsManager({
  actorId,
  data,
  initialTab,
}: {
  actorId: string;
  data: SettingsPageData;
  initialTab?: string | string[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<Tab>(() => {
    const value = Array.isArray(initialTab) ? initialTab[0] : initialTab;
    return tabs.some((item) => item.id === value) ? (value as Tab) : "jurusan";
  });
  const [majorDraft, setMajorDraft] = useState<EditorMajor | null>(null);
  const [selectedWaveId, setSelectedWaveId] = useState(data.waves[0]?.id ?? "");
  const selectedWave =
    data.waves.find((wave) => wave.id === selectedWaveId) ?? data.waves[0];
  const [waveForm, setWaveForm] = useState<WaveScheduleInput>(() => ({
    waveId: data.waves[0]?.id ?? "",
    academicYear: data.settings.academic_year ?? "2027/2028",
    startsAt: data.waves[0]?.startsAtInput ?? "",
    endsAt: data.waves[0]?.endsAtInput ?? "",
    tkaDate: toJakartaDate(data.settings.schedule_tka ?? null),
    resultDate: toJakartaDate(data.settings.schedule_results ?? null),
    reenrollmentDate: toJakartaDate(
      data.settings.schedule_reenrollment ?? null,
    ),
  }));
  const [newWave, setNewWave] = useState({ startsAt: "", endsAt: "" });
  const [registrationFee, setRegistrationFee] = useState(
    String(data.fees.registrationFee),
  );
  const [testFee, setTestFee] = useState(String(data.fees.testFee));
  const [serviceFee, setServiceFee] = useState(String(data.fees.serviceFee));
  const [methods, setMethods] = useState<ActivePaymentMethod[]>(
    data.fees.methods,
  );
  const [profile, setProfile] = useState<ProfileInput>(() => ({
    schoolName: data.settings.school_name ?? site.name,
    accreditation: data.settings.school_accreditation ?? "",
    foundedYear: data.settings.school_founded_year ?? "",
    activeStudents: data.settings.school_active_students ?? "",
    teacherCount: data.settings.school_teacher_count ?? "",
    alumniCount: data.settings.school_alumni_count ?? "",
    description: data.settings.school_description ?? "",
    vision: data.settings.school_vision ?? "",
    missions: parseList(
      data.settings.school_missions ?? data.settings.school_mission,
      [""],
    ),
    values: parseList(data.settings.school_values, [""]),
    telephone: data.settings.school_telephone ?? site.contact.telephone,
    whatsapp: data.settings.school_whatsapp ?? site.contact.whatsapp,
    email: data.settings.school_email ?? site.contact.email,
    address: data.settings.school_address ?? site.contact.address,
    serviceHours: data.settings.school_service_hours ?? site.contact.hours,
  }));
  const [adminDraft, setAdminDraft] = useState<{
    userId: string;
    name: string;
    title: string;
  } | null>(null);
  const [inviteForm, setInviteForm] = useState({
    name: "",
    email: "",
    title: "Admin SPMB",
  });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState("");

  const totalFee = calculateFeeTotal({
    registrationFee: parseMoney(registrationFee),
    testFee: parseMoney(testFee),
    serviceFee: parseMoney(serviceFee),
  });

  const scheduleConflict = useMemo(() => {
    if (!waveForm.tkaDate) return data.scheduledSessions.length > 0;
    return data.scheduledSessions.some(
      (session) => toJakartaDate(session.startsAt) !== waveForm.tkaDate,
    );
  }, [data.scheduledSessions, waveForm.tkaDate]);

  function runAction(
    action: () => Promise<SettingsActionResult>,
    successTitle: string,
    afterSuccess?: (
      result: Extract<SettingsActionResult, { success: true }>,
    ) => void,
  ) {
    setFieldErrors({});
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        setFieldErrors(result.fieldErrors ?? {});
        setNotice({
          variant: "error",
          title: "Tidak dapat menyimpan",
          message: result.message,
        });
        return;
      }
      setNotice({
        variant: "success",
        title: successTitle,
        message: result.message,
      });
      afterSuccess?.(result);
      router.refresh();
    });
  }

  function changeTab(nextTab: Tab) {
    setTab(nextTab);
    router.push(`/admin/pengaturan?tab=${nextTab}`, { scroll: false });
  }

  function submit(
    event: FormEvent<HTMLFormElement>,
    action: () => Promise<SettingsActionResult>,
    title: string,
    afterSuccess?: (
      result: Extract<SettingsActionResult, { success: true }>,
    ) => void,
  ) {
    event.preventDefault();
    runAction(action, title, afterSuccess);
  }

  function majorChange<Key extends keyof EditorMajor>(
    key: Key,
    value: EditorMajor[Key],
  ) {
    setMajorDraft((current) =>
      current ? { ...current, [key]: value } : current,
    );
  }

  function selectWave(waveId: string) {
    const wave = data.waves.find((item) => item.id === waveId);
    if (!wave) return;
    setSelectedWaveId(waveId);
    setWaveForm((current) => ({
      ...current,
      waveId,
      startsAt: wave.startsAtInput,
      endsAt: wave.endsAtInput,
    }));
  }

  function displayInvitationResult(
    result: Extract<SettingsActionResult, { success: true }>,
  ) {
    if (result.temporaryPassword)
      setTemporaryPassword(result.temporaryPassword);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        description="Kelola data publik, jadwal penerimaan, biaya, dan akses panitia."
        title="Pengaturan SPMB"
      />

      {notice && (
        <Toast
          onDismiss={() => setNotice(null)}
          title={notice.title}
          variant={notice.variant}
        >
          {notice.message}
        </Toast>
      )}

      <Card className="p-2">
        <nav
          aria-label="Tab pengaturan SPMB"
          className="flex gap-2 overflow-x-auto"
        >
          {tabs.map((item) => (
            <button
              aria-current={tab === item.id ? "page" : undefined}
              className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold transition ${
                tab === item.id
                  ? "bg-green text-white"
                  : "text-muted hover:bg-bg hover:text-ink"
              }`}
              key={item.id}
              onClick={() => changeTab(item.id)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </Card>

      {tab === "jurusan" && (
        <div className="space-y-6">
          <div className="rounded-card border border-green/20 bg-light px-5 py-4 text-sm text-dark">
            <p className="font-bold">
              {data.majorSummary.activeCount} jurusan aktif ·{" "}
              {data.majorSummary.activeQuota.toLocaleString("id-ID")} kursi
            </p>
            <p className="mt-1">
              Setiap jurusan menyediakan 40 kursi. Pendaftar saat ini:{" "}
              {data.majorSummary.registrantCount.toLocaleString("id-ID")}. Hanya
              jurusan aktif yang tampil di pilihan pendaftaran baru.
            </p>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Daftar jurusan
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Data pendaftar dan kelulusan dihitung langsung dari database.
                </p>
              </div>
              <Button
                onClick={() => setMajorDraft(createMajorDraft())}
                type="button"
              >
                <Plus aria-hidden="true" size={18} />
                Tambah jurusan
              </Button>
            </div>
            {data.majors.length === 0 ? (
              <EmptyState
                description="Tambahkan jurusan agar calon siswa dapat memilih program."
                title="Belum ada jurusan"
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama jurusan</TableHead>
                      <TableHead>Kuota</TableHead>
                      <TableHead>Pendaftar</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.majors.map((major) => (
                      <TableRow key={major.id}>
                        <TableCell className="font-semibold">
                          {major.code}
                        </TableCell>
                        <TableCell className="min-w-52">
                          <span className="block font-medium text-ink">
                            {major.name}
                          </span>
                          <span className="text-xs text-muted">
                            {major.shortDescription}
                          </span>
                        </TableCell>
                        <TableCell>{major.quota}</TableCell>
                        <TableCell>
                          {major.registrantCount.toLocaleString("id-ID")}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${major.isActive ? "bg-light text-dark" : "bg-slate-100 text-slate-600"}`}
                          >
                            {major.isActive ? "Aktif" : "Nonaktif"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-48 flex-wrap gap-2">
                            <Button
                              onClick={() =>
                                setMajorDraft(createMajorDraft(major))
                              }
                              size="sm"
                              type="button"
                              variant="secondary"
                            >
                              Edit
                            </Button>
                            <Button
                              disabled={
                                isPending ||
                                (major.isActive &&
                                  data.majorSummary.activeCount <= 1)
                              }
                              onClick={() =>
                                runAction(
                                  () =>
                                    setMajorStatus({
                                      majorId: major.id,
                                      isActive: !major.isActive,
                                    }),
                                  "Status jurusan diperbarui",
                                )
                              }
                              size="sm"
                              type="button"
                              variant={major.isActive ? "danger" : "secondary"}
                            >
                              {major.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>

          {majorDraft && (
            <Card>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    Edit jurusan · {majorDraft.code || "BARU"}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Kode hanya dapat diubah saat jurusan baru ditambahkan.
                  </p>
                </div>
                <Button
                  onClick={() => setMajorDraft(null)}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  Tutup
                </Button>
              </div>
              <form
                className="mt-5 space-y-5"
                onSubmit={(event) =>
                  submit(
                    event,
                    () =>
                      saveMajorSettings({
                        ...majorDraft,
                        learnings: lineValues(majorDraft.learnings.join("\n")),
                        coreSubjects: lineValues(
                          majorDraft.coreSubjects.join("\n"),
                        ),
                        careerProspects: lineValues(
                          majorDraft.careerProspects.join("\n"),
                        ),
                      }),
                    "Jurusan tersimpan",
                    () => setMajorDraft(null),
                  )
                }
              >
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <Field error={fieldErrors.code} label="Kode jurusan">
                    <Input
                      disabled={Boolean(majorDraft.id)}
                      maxLength={6}
                      onChange={(event) =>
                        majorChange("code", event.target.value.toUpperCase())
                      }
                      placeholder="RPL"
                      value={majorDraft.code}
                    />
                  </Field>
                  <Field error={fieldErrors.name} label="Nama jurusan">
                    <Input
                      onChange={(event) =>
                        majorChange("name", event.target.value)
                      }
                      value={majorDraft.name}
                    />
                  </Field>
                  <Field error={fieldErrors.quota} label="Kuota (1–500)">
                    <Input
                      max={500}
                      min={1}
                      onChange={(event) =>
                        majorChange("quota", Number(event.target.value))
                      }
                      type="number"
                      value={majorDraft.quota}
                    />
                  </Field>
                  <Field
                    error={fieldErrors.shortDescription}
                    label="Deskripsi singkat"
                  >
                    <Input
                      onChange={(event) =>
                        majorChange("shortDescription", event.target.value)
                      }
                      value={majorDraft.shortDescription}
                    />
                  </Field>
                  <Field error={fieldErrors.icon} label="Ikon Lucide">
                    <Input
                      onChange={(event) =>
                        majorChange("icon", event.target.value)
                      }
                      value={majorDraft.icon}
                    />
                  </Field>
                  <Field
                    error={fieldErrors.description}
                    label="Deskripsi untuk landing page"
                  >
                    <Textarea
                      onChange={(event) =>
                        majorChange("description", event.target.value)
                      }
                      rows={2}
                      value={majorDraft.description}
                    />
                  </Field>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    error={fieldErrors.learnings}
                    label="Yang dipelajari · satu butir per baris"
                  >
                    <Textarea
                      onChange={(event) =>
                        majorChange(
                          "learnings",
                          event.target.value.split(/\r?\n/),
                        )
                      }
                      rows={5}
                      value={majorDraft.learnings.join("\n")}
                    />
                  </Field>
                  <Field
                    error={fieldErrors.coreSubjects}
                    label="Mata pelajaran inti · satu butir per baris"
                  >
                    <Textarea
                      onChange={(event) =>
                        majorChange(
                          "coreSubjects",
                          event.target.value.split(/\r?\n/),
                        )
                      }
                      rows={5}
                      value={majorDraft.coreSubjects.join("\n")}
                    />
                  </Field>
                  <Field
                    error={fieldErrors.careerProspects}
                    label="Prospek karier · satu butir per baris"
                  >
                    <Textarea
                      onChange={(event) =>
                        majorChange(
                          "careerProspects",
                          event.target.value.split(/\r?\n/),
                        )
                      }
                      rows={4}
                      value={majorDraft.careerProspects.join("\n")}
                    />
                  </Field>
                  <Field error={fieldErrors.skills} label="Keterampilan">
                    <Textarea
                      onChange={(event) =>
                        majorChange("skills", event.target.value)
                      }
                      rows={4}
                      value={majorDraft.skills}
                    />
                  </Field>
                  <Field error={fieldErrors.facilities} label="Fasilitas">
                    <Textarea
                      onChange={(event) =>
                        majorChange("facilities", event.target.value)
                      }
                      rows={3}
                      value={majorDraft.facilities}
                    />
                  </Field>
                </div>
                <ErrorMessage>{fieldErrors._form}</ErrorMessage>
                <div className="flex flex-wrap gap-3">
                  <Button disabled={isPending} type="submit">
                    <Save aria-hidden="true" size={16} />
                    Simpan jurusan
                  </Button>
                  <Button
                    disabled={isPending}
                    onClick={() => setMajorDraft(null)}
                    type="button"
                    variant="secondary"
                  >
                    Batal
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      )}

      {tab === "jadwal" && (
        <div className="space-y-6">
          <div className="rounded-card border border-light bg-light px-5 py-4 text-sm font-medium text-dark">
            Tampil di landing page · Jadwal &amp; Biaya. Jadwal tanpa tanggal
            publik ditampilkan sebagai “Jadwal akan diumumkan”.
          </div>
          <Card>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <Field label="Gelombang">
                <select
                  className="h-12 min-w-52 rounded-xl border border-line bg-white px-4 text-sm text-ink"
                  onChange={(event) => selectWave(event.target.value)}
                  value={selectedWave?.id ?? ""}
                >
                  {data.waves.map((wave) => (
                    <option key={wave.id} value={wave.id}>
                      {wave.name}
                    </option>
                  ))}
                </select>
              </Field>
              {selectedWave && (
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${selectedWave.status === "OPEN" ? "bg-light text-dark" : "bg-slate-100 text-slate-600"}`}
                  >
                    {selectedWave.status === "OPEN"
                      ? "Aktif"
                      : selectedWave.status === "UPCOMING"
                        ? "Mendatang"
                        : "Ditutup"}
                  </span>
                  {selectedWave.status !== "OPEN" && (
                    <Button
                      disabled={isPending}
                      onClick={() =>
                        runAction(
                          () => setActiveWave({ waveId: selectedWave.id }),
                          "Gelombang aktif diperbarui",
                        )
                      }
                      size="sm"
                      type="button"
                      variant="secondary"
                    >
                      Jadikan aktif
                    </Button>
                  )}
                </div>
              )}
            </div>
            {!selectedWave ? (
              <EmptyState
                description="Buat gelombang penerimaan untuk mengatur tanggal pendaftaran."
                title="Belum ada gelombang"
              />
            ) : (
              <>
                <h2 className="mt-6 text-lg font-semibold text-ink">
                  {selectedWave.name}
                </h2>
                <form
                  className="mt-4 space-y-5"
                  onSubmit={(event) =>
                    submit(
                      event,
                      () => saveScheduleSettings(waveForm),
                      "Jadwal tersimpan",
                    )
                  }
                >
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field
                      error={fieldErrors.academicYear}
                      label="Tahun ajaran"
                    >
                      <Input
                        onChange={(event) =>
                          setWaveForm({
                            ...waveForm,
                            academicYear: event.target.value,
                          })
                        }
                        value={waveForm.academicYear}
                      />
                    </Field>
                    <Field
                      error={fieldErrors.startsAt}
                      label="Mulai pendaftaran"
                    >
                      <Input
                        onChange={(event) =>
                          setWaveForm({
                            ...waveForm,
                            startsAt: event.target.value,
                          })
                        }
                        type="date"
                        value={waveForm.startsAt}
                      />
                    </Field>
                    <Field error={fieldErrors.endsAt} label="Tutup pendaftaran">
                      <Input
                        onChange={(event) =>
                          setWaveForm({
                            ...waveForm,
                            endsAt: event.target.value,
                          })
                        }
                        type="date"
                        value={waveForm.endsAt}
                      />
                    </Field>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Tahap</TableHead>
                          <TableHead>Jadwal</TableHead>
                          <TableHead>Atur jadwal</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <TableRow>
                          <TableCell>Pendaftaran</TableCell>
                          <TableCell>
                            {waveForm.startsAt && waveForm.endsAt
                              ? `${formatScheduleDate(waveForm.startsAt)} – ${formatScheduleDate(waveForm.endsAt)}`
                              : "Jadwal akan diumumkan"}
                          </TableCell>
                          <TableCell className="text-sm text-muted">
                            Gunakan tanggal mulai dan tutup di atas
                          </TableCell>
                        </TableRow>
                        {(
                          [
                            ["Tes TKA", "tkaDate"],
                            ["Pengumuman hasil seleksi", "resultDate"],
                            ["Daftar ulang", "reenrollmentDate"],
                          ] as const
                        ).map(([label, key]) => (
                          <TableRow key={key}>
                            <TableCell>{label}</TableCell>
                            <TableCell>
                              {formatScheduleDate(waveForm[key])}
                            </TableCell>
                            <TableCell>
                              <label
                                className="sr-only"
                                htmlFor={`setting-${key}`}
                              >
                                Atur jadwal {label}
                              </label>
                              <Input
                                className="min-w-44"
                                id={`setting-${key}`}
                                onChange={(event) =>
                                  setWaveForm({
                                    ...waveForm,
                                    [key]: event.target.value,
                                  })
                                }
                                type="date"
                                value={waveForm[key]}
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {scheduleConflict && (
                    <p
                      className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                      role="status"
                    >
                      <CircleAlert
                        aria-hidden="true"
                        className="mt-0.5 shrink-0"
                        size={17}
                      />
                      Tanggal TKA berbeda dengan jadwal sesi tes yang sudah
                      dibuat di Manajemen Tes
                      {data.scheduledSessions.length > 0
                        ? ` (${data.scheduledSessions.map((session) => session.name).join(", ")})`
                        : ""}
                      . Periksa dan sesuaikan kedua jadwal sebelum
                      dipublikasikan.
                    </p>
                  )}
                  <ErrorMessage>{fieldErrors._form}</ErrorMessage>
                  <Button disabled={isPending} type="submit">
                    <Save aria-hidden="true" size={16} />
                    Simpan jadwal
                  </Button>
                </form>
              </>
            )}
          </Card>
          <Card>
            <h2 className="text-lg font-semibold text-ink">Tambah gelombang</h2>
            <p className="mt-1 text-sm text-muted">
              Gelombang baru dibuat sebagai mendatang. Aktivasi menutup
              gelombang aktif sebelumnya.
            </p>
            <form
              className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto]"
              onSubmit={(event) =>
                submit(
                  event,
                  () => addScheduleWave(newWave),
                  "Gelombang ditambahkan",
                  () => setNewWave({ startsAt: "", endsAt: "" }),
                )
              }
            >
              <Field error={fieldErrors.startsAt} label="Mulai pendaftaran">
                <Input
                  onChange={(event) =>
                    setNewWave({ ...newWave, startsAt: event.target.value })
                  }
                  type="date"
                  value={newWave.startsAt}
                />
              </Field>
              <Field error={fieldErrors.endsAt} label="Tutup pendaftaran">
                <Input
                  onChange={(event) =>
                    setNewWave({ ...newWave, endsAt: event.target.value })
                  }
                  type="date"
                  value={newWave.endsAt}
                />
              </Field>
              <div className="flex items-end">
                <Button disabled={isPending} type="submit">
                  <Plus aria-hidden="true" size={16} />
                  Tambah gelombang
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {tab === "biaya" && (
        <div className="space-y-6">
          <div className="rounded-card border border-light bg-light px-5 py-4 text-sm text-dark">
            <p className="font-semibold">
              Rumus biaya: pendaftaran + Tes TKA + layanan
            </p>
            <p className="mt-1">
              Pengaturan ini sama dengan Pembayaran → Biaya &amp; metode.
            </p>
          </div>
          <Card>
            <h2 className="text-lg font-semibold text-ink">
              Biaya dan metode pembayaran
            </h2>
            <form
              className="mt-5 space-y-5"
              onSubmit={(event) =>
                submit(
                  event,
                  () =>
                    savePaymentSettings({
                      registrationFee: parseMoney(registrationFee),
                      testFee: parseMoney(testFee),
                      serviceFee: parseMoney(serviceFee),
                      methods,
                    }),
                  "Pengaturan biaya tersimpan",
                )
              }
            >
              <div className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    [
                      "Pendaftaran",
                      "registrationFee",
                      registrationFee,
                      setRegistrationFee,
                    ],
                    ["Tes TKA", "testFee", testFee, setTestFee],
                    ["Layanan", "serviceFee", serviceFee, setServiceFee],
                  ] as const
                ).map(([label, key, value, setValue]) => (
                  <Field
                    error={fieldErrors[key]}
                    key={label}
                    label={`${label} · Rp`}
                  >
                    <Input
                      inputMode="numeric"
                      onChange={(event) =>
                        setValue(
                          parseMoney(event.target.value)
                            ? String(parseMoney(event.target.value))
                            : "",
                        )
                      }
                      value={value}
                    />
                  </Field>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-xl bg-bg px-4 py-4">
                <span className="text-sm text-muted">
                  Total tagihan saat ini
                </span>
                <strong className="text-lg text-ink">
                  {formatRupiah(totalFee)}
                </strong>
              </div>
              <fieldset>
                <legend className="mb-3 text-sm font-semibold text-ink">
                  Metode aktif
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {activePaymentMethods.map((method) => (
                    <label
                      className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-4 text-sm text-ink"
                      key={method}
                    >
                      <input
                        checked={methods.includes(method)}
                        className="size-4 accent-green"
                        onChange={(event) =>
                          setMethods((current) =>
                            event.target.checked
                              ? [...current, method]
                              : current.filter((value) => value !== method),
                          )
                        }
                        type="checkbox"
                      />
                      {activePaymentMethodLabels[method]}
                    </label>
                  ))}
                </div>
                <ErrorMessage>
                  {fieldErrors.methods ??
                    (methods.length === 0
                      ? "Aktifkan minimal satu metode pembayaran."
                      : undefined)}
                </ErrorMessage>
              </fieldset>
              <p className="text-sm leading-6 text-muted">
                Hanya tagihan baru yang memakai biaya baru. Tagihan{" "}
                {formatRupiah(350_000)} yang sudah terbit tidak berubah.
              </p>
              <ErrorMessage>{fieldErrors._form}</ErrorMessage>
              <Button disabled={isPending} type="submit">
                <Save aria-hidden="true" size={16} />
                Simpan pengaturan biaya
              </Button>
            </form>
          </Card>
        </div>
      )}

      {tab === "profil" && (
        <div className="space-y-6">
          <div className="rounded-card border border-light bg-light px-5 py-4 text-sm font-medium text-dark">
            Konten publik · Landing page. Pastikan sesuai dokumen resmi sebelum
            disimpan.
          </div>
          <form
            className="space-y-6"
            onSubmit={(event) =>
              submit(
                event,
                () => saveSchoolProfile(profile),
                "Profil sekolah tersimpan",
              )
            }
          >
            <Card>
              <h2 className="text-lg font-semibold text-ink">
                Profil dan identitas
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Field error={fieldErrors.schoolName} label="Nama sekolah">
                  <Input
                    onChange={(event) =>
                      setProfile({ ...profile, schoolName: event.target.value })
                    }
                    value={profile.schoolName}
                  />
                </Field>
                <Field error={fieldErrors.accreditation} label="Akreditasi">
                  <Input
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        accreditation: event.target.value,
                      })
                    }
                    value={profile.accreditation}
                  />
                </Field>
                <Field error={fieldErrors.foundedYear} label="Tahun berdiri">
                  <Input
                    maxLength={4}
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        foundedYear: event.target.value,
                      })
                    }
                    value={profile.foundedYear}
                  />
                </Field>
                <Field
                  error={fieldErrors.activeStudents}
                  label="Jumlah siswa aktif"
                >
                  <Input
                    inputMode="numeric"
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        activeStudents: event.target.value,
                      })
                    }
                    value={profile.activeStudents}
                  />
                </Field>
                <Field error={fieldErrors.teacherCount} label="Guru & pendidik">
                  <Input
                    inputMode="numeric"
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        teacherCount: event.target.value,
                      })
                    }
                    value={profile.teacherCount}
                  />
                </Field>
                <Field error={fieldErrors.alumniCount} label="Alumni">
                  <Input
                    inputMode="numeric"
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        alumniCount: event.target.value,
                      })
                    }
                    value={profile.alumniCount}
                  />
                </Field>
                <div className="sm:col-span-2 xl:col-span-3">
                  <Field
                    error={fieldErrors.description}
                    label="Ringkasan profil"
                  >
                    <Textarea
                      onChange={(event) =>
                        setProfile({
                          ...profile,
                          description: event.target.value,
                        })
                      }
                      rows={3}
                      value={profile.description}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <Field error={fieldErrors.vision} label="Visi">
                    <Textarea
                      onChange={(event) =>
                        setProfile({ ...profile, vision: event.target.value })
                      }
                      rows={2}
                      value={profile.vision}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field
                    error={fieldErrors.missions}
                    label="Misi · satu butir per baris"
                  >
                    <Textarea
                      onChange={(event) =>
                        setProfile({
                          ...profile,
                          missions: event.target.value.split(/\r?\n/),
                        })
                      }
                      rows={5}
                      value={profile.missions.join("\n")}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field
                    error={fieldErrors.values}
                    label="Nilai-nilai · satu butir per baris"
                  >
                    <Textarea
                      onChange={(event) =>
                        setProfile({
                          ...profile,
                          values: event.target.value.split(/\r?\n/),
                        })
                      }
                      rows={5}
                      value={profile.values.join("\n")}
                    />
                  </Field>
                </div>
              </div>
            </Card>
            <Card>
              <h2 className="text-lg font-semibold text-ink">
                Kontak dan lokasi publik
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field error={fieldErrors.telephone} label="Telepon">
                  <Input
                    onChange={(event) =>
                      setProfile({ ...profile, telephone: event.target.value })
                    }
                    value={profile.telephone}
                  />
                </Field>
                <Field error={fieldErrors.whatsapp} label="WhatsApp">
                  <Input
                    onChange={(event) =>
                      setProfile({ ...profile, whatsapp: event.target.value })
                    }
                    value={profile.whatsapp}
                  />
                </Field>
                <Field error={fieldErrors.email} label="Email">
                  <Input
                    onChange={(event) =>
                      setProfile({ ...profile, email: event.target.value })
                    }
                    type="email"
                    value={profile.email}
                  />
                </Field>
                <Field error={fieldErrors.serviceHours} label="Jam layanan">
                  <Input
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        serviceHours: event.target.value,
                      })
                    }
                    value={profile.serviceHours}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field
                    error={fieldErrors.address}
                    label="Alamat (maksimal 255 karakter)"
                  >
                    <Textarea
                      maxLength={255}
                      onChange={(event) =>
                        setProfile({ ...profile, address: event.target.value })
                      }
                      rows={3}
                      value={profile.address}
                    />
                  </Field>
                </div>
              </div>
              <div className="mt-5">
                <ErrorMessage>{fieldErrors._form}</ErrorMessage>
                <Button disabled={isPending} type="submit">
                  <Save aria-hidden="true" size={16} />
                  Simpan profil sekolah
                </Button>
              </div>
            </Card>
          </form>
        </div>
      )}

      {tab === "akun" && (
        <div className="space-y-6">
          <div className="rounded-card border border-light bg-light px-5 py-4 text-sm font-medium text-dark">
            Khusus internal. Data akun tidak ditampilkan di landing page.
          </div>
          {temporaryPassword && (
            <Card className="border-green/30 bg-light">
              <div className="flex items-start gap-3">
                <Check
                  aria-hidden="true"
                  className="mt-0.5 text-green"
                  size={20}
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-dark">
                    Password sementara · tampil satu kali
                  </h2>
                  <p className="mt-1 text-sm text-dark">
                    Salin dan berikan secara aman kepada panitia. Panitia wajib
                    menggantinya saat login pertama. Password ini tidak disimpan
                    dalam riwayat audit.
                  </p>
                  <code className="mt-3 block break-all rounded-lg border border-green/20 bg-white p-3 font-mono text-sm text-ink">
                    {temporaryPassword}
                  </code>
                  <Button
                    className="mt-3"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(temporaryPassword);
                        setNotice({
                          variant: "success",
                          title: "Password disalin",
                          message:
                            "Password sementara telah disalin ke clipboard.",
                        });
                      } catch {
                        setNotice({
                          variant: "error",
                          title: "Tidak dapat menyalin",
                          message: "Salin password sementara secara manual.",
                        });
                      }
                    }}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    <Copy aria-hidden="true" size={15} />
                    Salin password
                  </Button>
                </div>
                <Button
                  onClick={() => setTemporaryPassword("")}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  Tutup
                </Button>
              </div>
            </Card>
          )}
          <Card className="overflow-hidden p-0">
            <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink">Akun panitia</h2>
                <p className="mt-1 text-sm text-muted">
                  Semua akun tetap menggunakan peran ADMIN.
                </p>
              </div>
              <Button
                onClick={() => setInviteOpen((open) => !open)}
                type="button"
              >
                <UserPlus aria-hidden="true" size={17} />
                {inviteOpen ? "Tutup formulir" : "Undang panitia"}
              </Button>
            </div>
            {data.admins.length === 0 ? (
              <EmptyState
                description="Undang admin pertama untuk mengelola penerimaan siswa."
                title="Belum ada akun panitia"
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Peran</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.admins.map((admin) => {
                      const status = !admin.isActive
                        ? "Nonaktif"
                        : admin.forcePasswordChange
                          ? "Undangan"
                          : "Aktif";
                      return (
                        <TableRow key={admin.id}>
                          <TableCell className="font-medium">
                            {admin.name}
                          </TableCell>
                          <TableCell>{admin.email}</TableCell>
                          <TableCell>
                            {admin.adminTitle ?? "Admin SPMB"}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${status === "Aktif" ? "bg-light text-dark" : status === "Undangan" ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-600"}`}
                            >
                              {status}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex min-w-52 flex-wrap gap-2">
                              <Button
                                onClick={() => {
                                  setAdminDraft({
                                    userId: admin.id,
                                    name: admin.name,
                                    title: admin.adminTitle ?? "Admin SPMB",
                                  });
                                }}
                                size="sm"
                                type="button"
                                variant="secondary"
                              >
                                Edit akses
                              </Button>
                              {admin.forcePasswordChange && admin.isActive ? (
                                <Button
                                  disabled={isPending}
                                  onClick={() =>
                                    runAction(
                                      () =>
                                        resendCommitteeInvitation({
                                          userId: admin.id,
                                        }),
                                      "Undangan diperbarui",
                                      displayInvitationResult,
                                    )
                                  }
                                  size="sm"
                                  type="button"
                                  variant="secondary"
                                >
                                  Kirim ulang undangan
                                </Button>
                              ) : (
                                <Button
                                  disabled={
                                    isPending ||
                                    (admin.isActive &&
                                      (data.activeAdminCount <= 1 ||
                                        admin.id === actorId))
                                  }
                                  onClick={() =>
                                    runAction(
                                      () =>
                                        setCommitteeMemberStatus({
                                          userId: admin.id,
                                          isActive: !admin.isActive,
                                        }),
                                      "Status akun diperbarui",
                                    )
                                  }
                                  size="sm"
                                  type="button"
                                  variant={
                                    admin.isActive ? "danger" : "secondary"
                                  }
                                >
                                  {admin.isActive ? "Nonaktifkan" : "Aktifkan"}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>

          {adminDraft && (
            <Card>
              <h2 className="text-lg font-semibold text-ink">
                Edit akses panitia
              </h2>
              <form
                className="mt-4 grid gap-4 sm:grid-cols-3"
                onSubmit={(event) =>
                  submit(
                    event,
                    () => editCommitteeMember(adminDraft),
                    "Akses panitia tersimpan",
                    () => setAdminDraft(null),
                  )
                }
              >
                <Field error={fieldErrors.name} label="Nama">
                  <Input
                    onChange={(event) =>
                      setAdminDraft({ ...adminDraft, name: event.target.value })
                    }
                    value={adminDraft.name}
                  />
                </Field>
                <Field error={fieldErrors.title} label="Label jabatan">
                  <select
                    className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm"
                    onChange={(event) =>
                      setAdminDraft({
                        ...adminDraft,
                        title: event.target.value,
                      })
                    }
                    value={adminDraft.title}
                  >
                    <option>Admin SPMB</option>
                    <option>Tim Verifikasi</option>
                    <option>Tim Pembayaran</option>
                  </select>
                </Field>
                <div className="flex items-end gap-2">
                  <Button disabled={isPending} type="submit">
                    Simpan akses
                  </Button>
                  <Button
                    onClick={() => setAdminDraft(null)}
                    type="button"
                    variant="secondary"
                  >
                    Batal
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {inviteOpen && (
            <Card>
              <h2 className="text-lg font-semibold text-ink">Undang panitia</h2>
              <form
                className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
                onSubmit={(event) =>
                  submit(
                    event,
                    () => inviteCommitteeMember(inviteForm),
                    "Undangan panitia dibuat",
                    (result) => {
                      displayInvitationResult(result);
                      setInviteForm({
                        name: "",
                        email: "",
                        title: "Admin SPMB",
                      });
                      setInviteOpen(false);
                    },
                  )
                }
              >
                <Field error={fieldErrors.name} label="Nama">
                  <Input
                    onChange={(event) =>
                      setInviteForm({ ...inviteForm, name: event.target.value })
                    }
                    value={inviteForm.name}
                  />
                </Field>
                <Field error={fieldErrors.email} label="Email">
                  <Input
                    onChange={(event) =>
                      setInviteForm({
                        ...inviteForm,
                        email: event.target.value,
                      })
                    }
                    type="email"
                    value={inviteForm.email}
                  />
                </Field>
                <Field error={fieldErrors.title} label="Label jabatan">
                  <select
                    className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm"
                    onChange={(event) =>
                      setInviteForm({
                        ...inviteForm,
                        title: event.target.value,
                      })
                    }
                    value={inviteForm.title}
                  >
                    <option>Admin SPMB</option>
                    <option>Tim Verifikasi</option>
                    <option>Tim Pembayaran</option>
                  </select>
                </Field>
                <div className="flex items-end">
                  <Button disabled={isPending} type="submit">
                    <UserPlus aria-hidden="true" size={16} />
                    Undang panitia
                  </Button>
                </div>
              </form>
              <ErrorMessage>{fieldErrors._form}</ErrorMessage>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

export function FirstAdminPasswordForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (password !== confirmation) {
      setError("Konfirmasi password tidak sama.");
      return;
    }
    startTransition(async () => {
      const result = await changeFirstAdminPassword({ password });
      if (!result.success) {
        setError(result.message);
        return;
      }
      setSuccess(result.message);
      router.replace("/admin/dashboard");
      router.refresh();
    });
  }

  return (
    <Card className="mx-auto mt-10 w-full max-w-xl">
      <div className="flex items-start gap-3">
        <BookOpen aria-hidden="true" className="mt-1 text-green" size={22} />
        <div>
          <h1 className="text-2xl font-bold text-ink">Buat password baru</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Demi keamanan, password sementara harus diganti sebelum menggunakan
            portal admin. Gunakan minimal 12 karakter.
          </p>
        </div>
      </div>
      <form className="mt-6 space-y-4" onSubmit={submitPassword}>
        <Field label="Password baru">
          <Input
            autoComplete="new-password"
            minLength={12}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </Field>
        <Field label="Ulangi password baru">
          <Input
            autoComplete="new-password"
            onChange={(event) => setConfirmation(event.target.value)}
            required
            type="password"
            value={confirmation}
          />
        </Field>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {success && (
          <p className="text-sm text-dark" role="status">
            {success}
          </p>
        )}
        <Button className="w-full" disabled={isPending} type="submit">
          <Check aria-hidden="true" size={17} />
          Simpan password baru
        </Button>
      </form>
    </Card>
  );
}
