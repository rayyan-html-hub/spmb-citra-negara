import { cacheLife, cacheTag } from "next/cache";
import { academicYear as defaultAcademicYear } from "@/config/site";
import { prisma } from "@/server/db";
import {
  calculateFeeTotal,
  defaultFees,
  feeSettingKeys,
} from "@/server/services/payment-rules";

export const LANDING_CACHE_TAG = "landing";
const schedulePlaceholder = "Jadwal akan diumumkan";
const profileSettingKeys = [
  "academic_year",
  "school_name",
  "school_accreditation",
  "school_description",
  "school_vision",
  "school_missions",
  "school_mission",
  "school_values",
  "school_founded_year",
  "school_active_students",
  "school_teacher_count",
  "school_alumni_count",
  "school_address",
  "school_telephone",
  "school_whatsapp",
  "school_email",
  "school_service_hours",
  "schedule_results",
  "schedule_reenrollment",
  "schedule_tka",
] as const;

type Setting = { key: string; value: string };
type LandingSource = {
  majors: {
    code: string;
    name: string;
    shortDescription: string;
    careerProspects: string[];
    learnings: string[];
    coreSubjects: string[];
    skills: string;
    facilities: string;
    icon: string;
    quota: number;
  }[];
  wave: {
    name: string;
    startsAt: Date;
    endsAt: Date;
    status: string;
  } | null;
  settings: Setting[];
  tkaDate: Date | null;
  resultDate: Date | null;
  announcements: {
    id: string;
    title: string;
    body: string;
    status: string;
    publishedAt: Date | null;
  }[];
};

function settingMap(settings: Setting[]) {
  return new Map(settings.map(({ key, value }) => [key, value.trim()]));
}

function readSetting(settings: Map<string, string>, key: string) {
  return settings.get(key) ?? "";
}

function readFee(settings: Map<string, string>, key: string, fallback: number) {
  const raw = readSetting(settings, key);
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseDate(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value: Date | null, includeTime = false) {
  if (!value) return schedulePlaceholder;
  const date = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(value);
  if (!includeTime) return date;
  const time = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta",
  }).format(value);
  return `${date} pukul ${time} WIB`;
}

function parseStringList(value: string) {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      );
    }
  } catch {
    // Older profile settings store lists as newline-separated text.
  }
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildLandingData(source: LandingSource) {
  const settings = settingMap(source.settings);
  const parsedMissions =
    parseStringList(readSetting(settings, "school_missions")).length > 0
      ? parseStringList(readSetting(settings, "school_missions"))
      : parseStringList(readSetting(settings, "school_mission"));
  const missions = [
    ...parsedMissions.slice(0, 4),
    ...Array.from(
      { length: Math.max(0, 4 - parsedMissions.length) },
      (_, index) => `[Misi ${parsedMissions.length + index + 1}]`,
    ),
  ];
  const registrationFee = readFee(
    settings,
    feeSettingKeys.registrationFee,
    defaultFees.registrationFee,
  );
  const testFee = readFee(
    settings,
    feeSettingKeys.testFee,
    defaultFees.testFee,
  );
  const serviceFee = readFee(
    settings,
    feeSettingKeys.serviceFee,
    defaultFees.serviceFee,
  );
  const metrics = [
    {
      label: "Tahun berdiri",
      value: readSetting(settings, "school_founded_year") || "[Tahun]",
    },
    {
      label: "Siswa aktif",
      value: readSetting(settings, "school_active_students") || "[Jumlah]",
    },
    {
      label: "Guru",
      value: readSetting(settings, "school_teacher_count") || "[Jumlah]",
    },
    {
      label: "Alumni",
      value: readSetting(settings, "school_alumni_count") || "[Jumlah]",
    },
  ];
  const hasPlaceholderMetrics = metrics.some(({ value }) =>
    /^\[(Tahun|Jumlah)\]$/.test(value),
  );
  const tkaDate =
    parseDate(readSetting(settings, "schedule_tka")) ?? source.tkaDate;
  const resultDate =
    parseDate(readSetting(settings, "schedule_results")) ?? source.resultDate;

  return {
    academicYear: readSetting(settings, "academic_year") || defaultAcademicYear,
    wave: source.wave
      ? {
          name: source.wave.name,
          startsAt: formatDate(source.wave.startsAt),
          endsAt: formatDate(source.wave.endsAt),
          status: source.wave.status,
          isOpen: source.wave.status === "OPEN",
        }
      : null,
    majors: source.majors,
    fees: {
      registrationFee,
      testFee,
      serviceFee,
      total: calculateFeeTotal({ registrationFee, testFee, serviceFee }),
    },
    schedule: {
      tka: formatDate(tkaDate),
      results: formatDate(resultDate, true),
      reenrollment: formatDate(
        parseDate(readSetting(settings, "schedule_reenrollment")),
      ),
    },
    profile: {
      name: readSetting(settings, "school_name") || "SMK Citra Negara",
      accreditation: readSetting(settings, "school_accreditation") || "A",
      description:
        readSetting(settings, "school_description") || "[Deskripsi sekolah]",
      vision: readSetting(settings, "school_vision") || "[Visi sekolah]",
      missions,
      values:
        parseStringList(readSetting(settings, "school_values")).length > 0
          ? parseStringList(readSetting(settings, "school_values"))
          : ["[Nilai sekolah]"],
      metrics,
      hasPlaceholderMetrics,
      address: readSetting(settings, "school_address") || "[Alamat sekolah]",
      telephone:
        readSetting(settings, "school_telephone") || "[Telepon sekolah]",
      whatsapp:
        readSetting(settings, "school_whatsapp") || "[WhatsApp sekolah]",
      email: readSetting(settings, "school_email") || "[Email sekolah]",
      serviceHours:
        readSetting(settings, "school_service_hours") || "[Jam layanan]",
    },
    announcements: source.announcements
      .filter(({ status }) => status === "PUBLISHED")
      .sort(
        (a, b) =>
          (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0),
      )
      .slice(0, 3),
  };
}

export async function getLandingData() {
  "use cache";
  cacheLife({ stale: 1, revalidate: 1, expire: 60 });
  cacheTag(LANDING_CACHE_TAG);

  const [majors, wave, settings, tkaSession, publication, announcements] =
    await Promise.all([
      prisma.major.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
        select: {
          code: true,
          name: true,
          shortDescription: true,
          careerProspects: true,
          learnings: true,
          coreSubjects: true,
          skills: true,
          facilities: true,
          icon: true,
          quota: true,
        },
      }),
      prisma.wave.findFirst({
        where: { status: "OPEN" },
        orderBy: { sequence: "asc" },
        select: { name: true, startsAt: true, endsAt: true, status: true },
      }),
      prisma.siteSetting.findMany({
        where: {
          key: {
            in: [
              ...profileSettingKeys,
              feeSettingKeys.registrationFee,
              feeSettingKeys.testFee,
              feeSettingKeys.serviceFee,
            ],
          },
        },
        select: { key: true, value: true },
      }),
      prisma.testSession.findFirst({
        where: { status: { in: ["SCHEDULED", "OPEN"] } },
        orderBy: { startsAt: "asc" },
        select: { startsAt: true },
      }),
      prisma.publication.findFirst({
        where: { status: { in: ["SCHEDULED", "PUBLISHED"] } },
        orderBy: [{ scheduledAt: "desc" }, { publishedAt: "desc" }],
        select: { scheduledAt: true, publishedAt: true },
      }),
      prisma.announcement.findMany({
        where: { status: "PUBLISHED" },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 3,
        select: {
          id: true,
          title: true,
          body: true,
          status: true,
          publishedAt: true,
        },
      }),
    ]);

  return buildLandingData({
    majors,
    wave,
    settings,
    tkaDate: tkaSession?.startsAt ?? null,
    resultDate: publication?.scheduledAt ?? publication?.publishedAt ?? null,
    announcements,
  });
}

export type LandingData = Awaited<ReturnType<typeof getLandingData>>;
