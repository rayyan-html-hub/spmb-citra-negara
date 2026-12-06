import { config } from "dotenv";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDemoSeedAllowed } from "./seed-demo-guard";
import {
  createInvoiceNumber,
  createReceiptNumber,
  createReconciliationNumber,
  createRegistrationNumber,
  year,
} from "../src/config/site";
import { averageTkaScore } from "../src/lib/tka-scoring";

const REGISTRATION_COUNT = 480;
const PAID_COUNT = 320;
const PENDING_PAYMENT_COUNT = 8;
const FAILED_PAYMENT_COUNT = 4;
const TEST_PARTICIPANT_COUNT = 300;
const IDR_TOTAL = 350_000;
const DEMO_MAJOR_DISTRIBUTION = [
  ["RPL", 130],
  ["TKJ", 110],
  ["DKV", 90],
  ["BDR", 70],
  ["MPLB", 45],
  ["PH", 35],
] as const;
type DemoMajorCode = (typeof DEMO_MAJOR_DISTRIBUTION)[number][0];
const TEST_PARTICIPANT_LIMITS = new Map<DemoMajorCode, number>([
  ["RPL", 60],
  ["TKJ", 60],
  ["DKV", 55],
  ["BDR", 50],
  ["MPLB", 40],
  ["PH", 35],
]);
const FIXED_EXAMPLE_MAJORS = new Map<number, DemoMajorCode>([
  [128, "RPL"],
  [129, "TKJ"],
  [130, "RPL"],
  [131, "TKJ"],
  [132, "RPL"],
]);

config({ path: ".env.local" });
config();
assertDemoSeedAllowed();

const TEST_SUBJECTS = [
  {
    key: "LITERASI_BAHASA_INDONESIA",
    code: "BIN",
    name: "Literasi Bahasa Indonesia",
  },
  {
    key: "PENALARAN_MATEMATIKA",
    code: "MTK",
    name: "Penalaran Matematika",
  },
  {
    key: "LITERASI_BAHASA_INGGRIS",
    code: "BIG",
    name: "Literasi Bahasa Inggris",
  },
  {
    key: "PENGETAHUAN_UMUM",
    code: "PUM",
    name: "Pengetahuan Umum",
  },
] as const;

const DOCUMENT_TYPES = [
  {
    key: "BIRTH_CERTIFICATE",
    filename: "akta_kelahiran",
    label: "Akta kelahiran",
    mimeType: "application/pdf",
    extension: "pdf",
  },
  {
    key: "FAMILY_CARD",
    filename: "kartu_keluarga",
    label: "Kartu keluarga",
    mimeType: "application/pdf",
    extension: "pdf",
  },
  {
    key: "REPORT_CARD",
    filename: "rapor_semester_1-5",
    label: "Rapor semester 1-5",
    mimeType: "application/pdf",
    extension: "pdf",
  },
  {
    key: "PAS_PHOTO",
    filename: "pas_foto",
    label: "Pas foto 3x4",
    mimeType: "image/jpeg",
    extension: "jpg",
  },
  {
    key: "GRADUATION_LETTER",
    filename: "surat_keterangan_lulus",
    label: "Surat keterangan lulus",
    mimeType: "application/pdf",
    extension: "pdf",
  },
] as const;

const SCHOOL_NAMES = [
  "SMP Negeri 1 Depok",
  "SMP Negeri 2 Depok",
  "SMP Negeri 3 Depok",
  "SMP Negeri 4 Depok",
  "SMP Negeri 5 Depok",
  "SMP Negeri 6 Depok",
  "SMP Negeri 7 Depok",
  "SMP Negeri 8 Depok",
  "SMP Negeri 9 Depok",
  "SMP Negeri 10 Depok",
  "SMP Negeri 11 Depok",
  "SMP Negeri 12 Depok",
  "SMP Negeri 13 Depok",
  "SMP Negeri 14 Depok",
  "SMP Negeri 15 Depok",
  "SMP Negeri 16 Depok",
  "SMP Negeri 17 Depok",
  "SMP Negeri 18 Depok",
  "SMP Negeri 19 Depok",
  "SMP Negeri 20 Depok",
  "SMP Negeri 21 Depok",
  "SMP Negeri 22 Depok",
  "SMP Negeri 23 Depok",
  "SMP Negeri 24 Depok",
  "SMP Negeri 25 Depok",
  "SMP Negeri 26 Depok",
  "SMP Negeri 27 Depok",
  "SMP Negeri 28 Depok",
  "SMP Negeri 29 Depok",
  "SMP Negeri 30 Depok",
  "SMP Negeri 31 Depok",
  "SMP Negeri 32 Depok",
];

const EXAMPLE_NAMES = new Map<number, string>([
  [128, "Rizky Aditya Pratama"],
  [129, "Nadia Putri"],
  [130, "Fajar Ramadhan"],
  [131, "Alya Safitri"],
  [132, "Dimas Saputra"],
]);

const EXAMPLE_GENDERS = new Map<number, "MALE" | "FEMALE">([
  [128, "MALE"],
  [129, "FEMALE"],
  [130, "MALE"],
  [131, "FEMALE"],
  [132, "MALE"],
]);

const EXAMPLE_SCHOOLS = new Map<number, string>([
  [128, "SMP Negeri 12 Depok"],
  [129, "SMP Negeri 3 Depok"],
  [130, "SMP Negeri 5 Depok"],
  [131, "SMP Negeri 1 Depok"],
  [132, "SMP Negeri 8 Depok"],
]);

const EXAMPLE_SCORES = new Map<number, [number, number, number, number]>([
  [128, [90, 85, 88, 91]],
  [129, [88, 84, 86, 86]],
  [130, [70, 64, 68, 70]],
  [131, [86, 82, 84, 88]],
  [132, [75, 72, 73, 76]],
]);

const EXAMPLE_RANKS = new Map<string, number>([
  [createRegistrationNumber(128), 12],
  [createRegistrationNumber(129), 18],
  [createRegistrationNumber(130), 60],
  [createRegistrationNumber(132), 41],
]);

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set before seeding.`);
  }
  return value;
}

function wib(value: string, dateYear = year) {
  return new Date(`${dateYear}-${value}+07:00`);
}

function pad(value: number, width = 5) {
  return String(value).padStart(width, "0");
}

function applicantId(index: number) {
  return `seed-applicant-${pad(index)}`;
}

function userId(index: number) {
  return `seed-student-${pad(index)}`;
}

function registrationId(index: number) {
  return `seed-registration-${pad(index)}`;
}

function registrationNumber(index: number) {
  return createRegistrationNumber(index);
}

function registrationDate(index: number) {
  const dailyCounts = [60, 72, 84, 120, 144];
  let firstIndex = 1;
  for (let day = 0; day < dailyCounts.length; day += 1) {
    const lastIndex = firstIndex + dailyCounts[day] - 1;
    if (index <= lastIndex) {
      const dayNumber = 12 + day;
      const hour = 8 + ((index * 7) % 10);
      const minute = (index * 13) % 60;
      return wib(
        `01-${pad(dayNumber, 2)}T${pad(hour, 2)}:${pad(minute, 2)}:00`,
      );
    }
    firstIndex = lastIndex + 1;
  }
  throw new Error(`No registration date configured for applicant ${index}.`);
}

function buildGenderByIndex() {
  const result = new Map<number, "MALE" | "FEMALE">(EXAMPLE_GENDERS);
  const remaining = Array.from(
    { length: REGISTRATION_COUNT },
    (_, index) => index + 1,
  ).filter((index) => !result.has(index));
  const maleCount =
    288 - [...result.values()].filter((value) => value === "MALE").length;
  let assignedMale = 0;
  for (const index of remaining) {
    const gender = assignedMale < maleCount ? "MALE" : "FEMALE";
    result.set(index, gender);
    if (gender === "MALE") {
      assignedMale += 1;
    }
  }
  return result;
}

function buildCityByIndex() {
  const result = new Map<number, string>();
  const fixedDepok = [128, 129, 130, 131, 132];
  for (const index of fixedDepok) {
    result.set(index, "Depok");
  }

  const remaining = Array.from(
    { length: REGISTRATION_COUNT },
    (_, index) => index + 1,
  ).filter((index) => !result.has(index));
  const assignments = [
    ...Array(336 - fixedDepok.length).fill("Depok"),
    ...Array(72).fill("Bogor"),
    ...Array(48).fill("Jakarta"),
    ...Array(24).fill("Lainnya"),
  ];

  if (remaining.length !== assignments.length) {
    throw new Error(
      "The residence distribution does not total 480 applicants.",
    );
  }
  remaining.forEach((index, offset) => result.set(index, assignments[offset]));
  return result;
}

function buildDocumentStatusByIndex() {
  const result = new Map<number, "VALID" | "WAITING" | "REVISION">();
  const specialStatuses = new Map<number, "VALID" | "WAITING" | "REVISION">([
    [128, "REVISION"],
    [129, "VALID"],
    [130, "WAITING"],
    [131, "VALID"],
    [132, "VALID"],
  ]);
  for (const [index, status] of specialStatuses) {
    result.set(index, status);
  }

  const targets = { VALID: 360, WAITING: 96, REVISION: 24 };
  const counts = {
    VALID: [...result.values()].filter((value) => value === "VALID").length,
    WAITING: [...result.values()].filter((value) => value === "WAITING").length,
    REVISION: [...result.values()].filter((value) => value === "REVISION")
      .length,
  };
  for (let index = 1; index <= REGISTRATION_COUNT; index += 1) {
    if (result.has(index)) {
      continue;
    }
    const status = (["VALID", "WAITING", "REVISION"] as const).find(
      (candidate) => counts[candidate] < targets[candidate],
    );
    if (!status) {
      throw new Error("Could not allocate document review statuses.");
    }
    result.set(index, status);
    counts[status] += 1;
  }
  return result;
}

function buildPaymentStatusByIndex() {
  const result = new Map<number, "PAID" | "WAITING" | "UNPAID" | "FAILED">();
  for (const index of [129, 133, 134, 135, 136, 137, 138, 139]) {
    result.set(index, "WAITING");
  }
  result.set(128, "UNPAID");
  result.set(130, "UNPAID");
  for (const index of [140, 141, 142, 143]) {
    result.set(index, "FAILED");
  }

  let paidCount = 0;
  for (let index = 1; index <= REGISTRATION_COUNT; index += 1) {
    if (
      result.get(index) === "WAITING" ||
      result.get(index) === "UNPAID" ||
      result.get(index) === "FAILED"
    ) {
      continue;
    }
    if (paidCount < PAID_COUNT) {
      result.set(index, "PAID");
      paidCount += 1;
    } else {
      result.set(index, "UNPAID");
    }
  }
  if (paidCount !== PAID_COUNT || result.size !== REGISTRATION_COUNT) {
    throw new Error("Could not allocate payment statuses.");
  }
  return result;
}

function roundToThree(value: number) {
  return Number(value.toFixed(3));
}

function rankScore(rank: number) {
  const anchors = [
    [1, 99],
    [11, 90.5],
    [12, 88.5],
    [18, 86],
    [21, 84.5],
    [41, 74],
    [50, 70.5],
    [51, 69.8],
    [60, 68],
  ];
  const upper = anchors.findIndex(([anchorRank]) => rank <= anchorRank);
  if (upper <= 0) return anchors[0][1];
  const [lowerRank, lowerScore] = anchors[upper - 1];
  const [upperRank, upperScore] = anchors[upper];
  return (
    lowerScore +
    ((rank - lowerRank) * (upperScore - lowerScore)) / (upperRank - lowerRank)
  );
}

function buildMajorCodeByIndex(): Map<number, DemoMajorCode> {
  const remaining = new Map<DemoMajorCode, number>(
    DEMO_MAJOR_DISTRIBUTION.map(([code, count]) => [code, count] as const),
  );
  for (const code of FIXED_EXAMPLE_MAJORS.values()) {
    remaining.set(code, remaining.get(code)! - 1);
  }
  const assigned = new Map(FIXED_EXAMPLE_MAJORS);
  let nextMajorIndex = 0;
  for (let index = 1; index <= REGISTRATION_COUNT; index += 1) {
    if (assigned.has(index)) continue;
    while (
      (remaining.get(DEMO_MAJOR_DISTRIBUTION[nextMajorIndex][0]) ?? 0) === 0
    ) {
      nextMajorIndex += 1;
    }
    const [code] = DEMO_MAJOR_DISTRIBUTION[nextMajorIndex];
    assigned.set(index, code);
    remaining.set(code, remaining.get(code)! - 1);
  }
  return assigned;
}

function setApplicantRank(
  candidates: Candidate[],
  number: string,
  rank: number,
) {
  const currentIndex = candidates.findIndex(
    (candidate) => candidate.registrationNumber === number,
  );
  if (currentIndex < 0 || rank > candidates.length) {
    throw new Error(`Could not assign rank ${rank} to ${number}.`);
  }
  [candidates[rank - 1], candidates[currentIndex]] = [
    candidates[currentIndex],
    candidates[rank - 1],
  ];
}

function assertCount(label: string, actual: number, expected: number) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, found ${actual}.`);
  }
}

type Candidate = {
  index: number;
  applicantId: string;
  userId: string;
  registrationId: string;
  registrationNumber: string;
  fullName: string;
  majorCode: DemoMajorCode;
  registrationAt: Date;
};

type SeedAnswer = {
  id: string;
  testAttemptId: string;
  questionId: string;
  selectedOptionId: string | null;
  isCorrect: boolean | null;
  pointsAwarded: number | null;
  answeredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const connectionString = requireEnv("DATABASE_URL");

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString }),
});

async function main() {
  const wave = await prisma.wave.findUnique({ where: { sequence: 1 } });
  const majors = await prisma.major.findMany({
    where: { code: { in: DEMO_MAJOR_DISTRIBUTION.map(([code]) => code) } },
    select: { id: true, code: true },
  });
  const admin = await prisma.user.findFirst({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "asc" },
  });
  if (!wave || majors.length !== DEMO_MAJOR_DISTRIBUTION.length || !admin) {
    throw new Error("Run db:seed:base before seeding development demo data.");
  }
  const majorIds = new Map(majors.map((major) => [major.code, major.id]));

  const genders = buildGenderByIndex();
  const cities = buildCityByIndex();
  const documentStatuses = buildDocumentStatusByIndex();
  const paymentStatuses = buildPaymentStatusByIndex();

  const majorCodeByIndex = buildMajorCodeByIndex();
  const candidates: Candidate[] = Array.from(
    { length: REGISTRATION_COUNT },
    (_, offset) => {
      const index = offset + 1;
      const exampleName = EXAMPLE_NAMES.get(index);
      const firstNames = [
        "Aditya",
        "Putri",
        "Ramadhan",
        "Safitri",
        "Saputra",
        "Naufal",
        "Intan",
        "Rafi",
        "Aulia",
        "Bagas",
        "Nabila",
        "Rizal",
      ];
      const lastNames = [
        "Pratama",
        "Permata",
        "Wijaya",
        "Lestari",
        "Nugraha",
        "Pertiwi",
        "Firmansyah",
        "Rahmawati",
      ];
      const fullName =
        exampleName ??
        `${firstNames[(index * 7) % firstNames.length]} ${lastNames[(index * 3) % lastNames.length]} ${pad(index)}`;
      const primaryMajorCode = majorCodeByIndex.get(index);
      if (!primaryMajorCode)
        throw new Error(`No major assigned for applicant ${index}.`);

      return {
        index,
        applicantId: applicantId(index),
        userId: userId(index),
        registrationId: registrationId(index),
        registrationNumber: registrationNumber(index),
        fullName,
        majorCode: primaryMajorCode,
        registrationAt: registrationDate(index),
      };
    },
  );
  for (const [code, expected] of DEMO_MAJOR_DISTRIBUTION) {
    assertCount(
      `Pendaftar ${code}`,
      candidates.filter((candidate) => candidate.majorCode === code).length,
      expected,
    );
  }
  assertCount(
    "Pendaftar laki-laki",
    [...genders.values()].filter((gender) => gender === "MALE").length,
    288,
  );
  assertCount(
    "Pendaftar perempuan",
    [...genders.values()].filter((gender) => gender === "FEMALE").length,
    192,
  );
  for (const [city, expected] of [
    ["Depok", 336],
    ["Bogor", 72],
    ["Jakarta", 48],
    ["Lainnya", 24],
  ] as const) {
    assertCount(
      `Domisili ${city}`,
      [...cities.values()].filter((value) => value === city).length,
      expected,
    );
  }
  assertCount(
    "Sekolah asal",
    new Set(
      candidates.map(
        (candidate) =>
          EXAMPLE_SCHOOLS.get(candidate.index) ??
          SCHOOL_NAMES[(candidate.index - 1) % SCHOOL_NAMES.length],
      ),
    ).size,
    32,
  );
  const expectedDailyCounts = [60, 72, 84, 120, 144];
  for (const [dayOffset, expected] of expectedDailyCounts.entries()) {
    const day = 12 + dayOffset;
    const startOfDay = wib(`01-${pad(day, 2)}T00:00:00`);
    const startOfNextDay = wib(`01-${pad(day + 1, 2)}T00:00:00`);
    assertCount(
      `Pendaftar ${year}-01-${pad(day, 2)}`,
      candidates.filter(
        (candidate) =>
          candidate.registrationAt >= startOfDay &&
          candidate.registrationAt < startOfNextDay,
      ).length,
      expected,
    );
  }

  const timestamps = {
    createdAt: wib("01-06T00:00:00"),
    updatedAt: wib("01-16T10:30:00"),
  };
  await prisma.user.createMany({
    data: candidates.map((candidate) => ({
      id: candidate.userId,
      name: candidate.fullName,
      email: `siswa-${pad(candidate.index)}@example.invalid`,
      role: "SISWA" as const,
      emailVerified: true,
      ...timestamps,
    })),
    skipDuplicates: true,
  });

  await prisma.applicant.createMany({
    data: candidates.map((candidate) => {
      const city = cities.get(candidate.index);
      return {
        id: candidate.applicantId,
        userId: candidate.userId,
        registrationNumber: candidate.registrationNumber,
        fullName: candidate.fullName,
        birthPlace: city,
        birthDate: wib(
          `01-${pad(1 + ((candidate.index * 11) % 28), 2)}T00:00:00`,
          year - 15,
        ),
        gender: genders.get(candidate.index),
        phone: `08${String(100000000 + candidate.index).padStart(9, "0")}`,
        email: `siswa-${pad(candidate.index)}@example.invalid`,
        address: `Jl. Melati No. ${candidate.index}, ${city}`,
        postalCode: `16${String(400 + (candidate.index % 100)).padStart(3, "0")}`,
        city,
        province: city === "Jakarta" ? "DKI Jakarta" : "Jawa Barat",
        createdAt: candidate.registrationAt,
        updatedAt: candidate.registrationAt,
      };
    }),
    skipDuplicates: true,
  });

  await prisma.parentData.createMany({
    data: candidates.map((candidate) => ({
      id: `seed-parent-${pad(candidate.index)}`,
      applicantId: candidate.applicantId,
      fatherName:
        candidate.index === 128
          ? "Budi Pratama"
          : `Bapak ${candidate.fullName}`,
      fatherPhone: `08${String(200000000 + candidate.index).padStart(9, "0")}`,
      fatherJob: "Wiraswasta",
      motherName:
        candidate.index === 128
          ? "Siti Rahmawati"
          : `Ibu ${candidate.fullName}`,
      motherPhone: `08${String(300000000 + candidate.index).padStart(9, "0")}`,
      motherJob: "Ibu rumah tangga",
      familyIncome: 3_000_000 + (candidate.index % 5) * 500_000,
      address: `Jl. Melati No. ${candidate.index}, ${cities.get(candidate.index)}`,
      createdAt: candidate.registrationAt,
      updatedAt: candidate.registrationAt,
    })),
    skipDuplicates: true,
  });

  await prisma.schoolOrigin.createMany({
    data: candidates.map((candidate) => {
      const schoolName =
        EXAMPLE_SCHOOLS.get(candidate.index) ??
        SCHOOL_NAMES[(candidate.index - 1) % SCHOOL_NAMES.length];
      return {
        id: `seed-school-${pad(candidate.index)}`,
        applicantId: candidate.applicantId,
        schoolName,
        schoolNpsn: `2020${String(SCHOOL_NAMES.indexOf(schoolName) + 1).padStart(4, "0")}`,
        schoolAddress: `${schoolName}, Jawa Barat`,
        graduationYear: year,
        studentNumber: `SMP-${year}-${pad(candidate.index, 4)}`,
        createdAt: candidate.registrationAt,
        updatedAt: candidate.registrationAt,
      };
    }),
    skipDuplicates: true,
  });

  const registrationRows = candidates.map((candidate) => {
    const majorCodes = DEMO_MAJOR_DISTRIBUTION.map(([code]) => code);
    const alternateMajorCode =
      majorCodes[
        (majorCodes.indexOf(candidate.majorCode) + 1) % majorCodes.length
      ];
    return {
      id: candidate.registrationId,
      applicantId: candidate.applicantId,
      waveId: wave.id,
      registrationNumber: candidate.registrationNumber,
      status: "SUBMITTED" as const,
      admissionPath: "REGULER" as const,
      primaryMajorId: majorIds.get(candidate.majorCode)!,
      alternateMajorId: majorIds.get(alternateMajorCode)!,
      submittedAt: candidate.registrationAt,
      createdAt: candidate.registrationAt,
      updatedAt: candidate.registrationAt,
    };
  });
  await prisma.registration.createMany({
    data: registrationRows,
    skipDuplicates: true,
  });

  const documents = [];
  const documentReviews = [];
  const documentIdsByRegistration = new Map<string, Map<string, string>>();
  for (const candidate of candidates) {
    const statusGroup = documentStatuses.get(candidate.index);
    if (!statusGroup) {
      throw new Error(
        `No document status configured for ${candidate.registrationNumber}.`,
      );
    }
    const perTypeIds = new Map<string, string>();
    for (const documentType of DOCUMENT_TYPES) {
      const id = `seed-document-${pad(candidate.index)}-${documentType.key.toLowerCase()}`;
      perTypeIds.set(documentType.key, id);
      let status: "VERIFIED" | "UNDER_REVIEW" | "NEEDS_REVISION";
      if (statusGroup === "WAITING") {
        status = "UNDER_REVIEW";
      } else if (
        statusGroup === "REVISION" &&
        documentType.key === "PAS_PHOTO"
      ) {
        status = "NEEDS_REVISION";
      } else {
        status = "VERIFIED";
      }

      const originalName = `${documentType.filename}_${pad(candidate.index)}.${documentType.extension}`;
      documents.push({
        id,
        registrationId: candidate.registrationId,
        type: documentType.key,
        status,
        storageKey: `seed/private/${candidate.registrationNumber}/${originalName}`,
        originalName,
        mimeType: documentType.mimeType,
        sizeBytes: 120_000 + ((candidate.index * 97) % 1_500_000),
        uploadedAt: candidate.registrationAt,
        createdAt: candidate.registrationAt,
        updatedAt: wib("01-16T10:20:00"),
      });

      if (status !== "UNDER_REVIEW") {
        documentReviews.push({
          id: `seed-document-review-${pad(candidate.index)}-${documentType.key.toLowerCase()}`,
          documentId: id,
          reviewerId: admin.id,
          status,
          note:
            status === "NEEDS_REVISION"
              ? "Latar foto belum sesuai. Unggah ulang pas foto 3x4 dengan latar merah."
              : "Dokumen sesuai.",
          reviewedAt: wib(
            candidate.index === 128 && documentType.key === "PAS_PHOTO"
              ? "01-16T10:20:00"
              : "01-15T09:40:00",
          ),
          createdAt: wib(
            candidate.index === 128 && documentType.key === "PAS_PHOTO"
              ? "01-16T10:20:00"
              : "01-15T09:40:00",
          ),
        });
      }
    }
    documentIdsByRegistration.set(candidate.registrationId, perTypeIds);
  }
  await prisma.document.createMany({ data: documents, skipDuplicates: true });
  for (const status of [
    "VERIFIED",
    "UNDER_REVIEW",
    "NEEDS_REVISION",
  ] as const) {
    const ids = documents
      .filter((document) => document.status === status)
      .map((document) => document.id);
    await prisma.document.updateMany({
      where: { id: { in: ids } },
      data: { status, updatedAt: wib("01-16T10:30:00") },
    });
  }
  await prisma.documentReview.createMany({
    data: documentReviews,
    skipDuplicates: true,
  });

  const pendingVerification = new Set(
    [...paymentStatuses.entries()]
      .filter(([, status]) => status === "WAITING")
      .map(([index]) => index),
  );
  if (pendingVerification.size !== PENDING_PAYMENT_COUNT) {
    throw new Error("The pending payment count must be exactly eight.");
  }
  if (
    [...paymentStatuses.entries()].filter(([, status]) => status === "FAILED")
      .length !== FAILED_PAYMENT_COUNT
  ) {
    throw new Error("The failed payment count must be exactly four.");
  }
  const invoiceRows = candidates.map((candidate) => {
    const state = paymentStatuses.get(candidate.index);
    if (!state) {
      throw new Error(
        `No payment status configured for ${candidate.registrationNumber}.`,
      );
    }
    return {
      id: `seed-invoice-${pad(candidate.index)}`,
      invoiceNumber: createInvoiceNumber(candidate.index),
      registrationId: candidate.registrationId,
      majorId: majorIds.get(candidate.majorCode)!,
      status: state === "PAID" ? ("PAID" as const) : ("UNPAID" as const),
      registrationFee: 250_000,
      testFee: 100_000,
      serviceFee: 0,
      totalAmount: IDR_TOTAL,
      issuedAt: candidate.registrationAt,
      dueAt: wib("01-16T23:59:00"),
      paidAt: state === "PAID" ? wib("01-13T10:15:00") : null,
      createdAt: candidate.registrationAt,
      updatedAt: wib("01-16T10:30:00"),
    };
  });
  await prisma.invoice.createMany({ data: invoiceRows, skipDuplicates: true });

  const paymentMethods = [
    "VIRTUAL_ACCOUNT",
    "QRIS",
    "E_WALLET",
    "BANK_TRANSFER",
  ] as const;
  const paymentRows = candidates.map((candidate) => {
    const state = paymentStatuses.get(candidate.index);
    if (!state) {
      throw new Error(
        `No payment status configured for ${candidate.registrationNumber}.`,
      );
    }
    const isRizky = candidate.index === 128;
    const isNadia = candidate.index === 129;
    const isAlya = candidate.index === 131;
    const isFailed = state === "FAILED";
    const failureReason =
      candidate.index === 140 || candidate.index === 141
        ? ("PROOF_REJECTED" as const)
        : candidate.index === 142
          ? ("EXPIRED" as const)
          : candidate.index === 143
            ? ("GATEWAY_FAILED" as const)
            : null;
    const failureNote =
      candidate.index === 140
        ? "Nominal pada bukti tidak sesuai tagihan."
        : candidate.index === 141
          ? "Nama pemilik rekening tidak sesuai data pendaftar."
          : candidate.index === 142
            ? "Batas waktu pembayaran telah berakhir."
            : candidate.index === 143
              ? "Transaksi tidak dapat diproses oleh penyedia pembayaran."
              : null;
    const method = isRizky
      ? "VIRTUAL_ACCOUNT"
      : isNadia
        ? "BANK_TRANSFER"
        : isAlya
          ? "QRIS"
          : paymentMethods[(candidate.index - 1) % paymentMethods.length];
    const isWaiting = state === "WAITING";
    const paidAt = state === "PAID" ? wib("01-13T10:15:00") : null;

    return {
      id: `seed-payment-${pad(candidate.index)}`,
      invoiceId: `seed-invoice-${pad(candidate.index)}`,
      status:
        state === "PAID"
          ? ("PAID" as const)
          : isFailed
            ? ("FAILED" as const)
            : ("PENDING" as const),
      method,
      amount: isFailed ? 100_000 : IDR_TOTAL,
      provider: method === "VIRTUAL_ACCOUNT" ? "BNI VA" : "midtrans",
      providerOrderId: `seed-order-${pad(candidate.index)}`,
      providerTransactionId:
        state === "PAID" ? `seed-transaction-${pad(candidate.index)}` : null,
      providerReference: isRizky
        ? `BNI VA 8808 ${year} 00128`
        : isNadia
          ? `TRF-${year}0116-0129`
          : isWaiting
            ? `TRF-${year}0116-${pad(candidate.index, 4)}`
            : state === "PAID"
              ? `PAY-${year}0113-${pad(candidate.index, 4)}`
              : null,
      paidAt,
      expiresAt: state === "PAID" || isFailed ? null : wib("01-16T23:59:00"),
      failureMessage: isWaiting
        ? "Bukti transfer diunggah; menunggu verifikasi admin."
        : failureNote,
      failedReason: failureReason,
      failedNote: failureNote,
      failedAt: isFailed ? wib("01-16T09:30:00") : null,
      createdAt: candidate.registrationAt,
      updatedAt: wib("01-16T10:30:00"),
    };
  });
  await prisma.payment.createMany({ data: paymentRows, skipDuplicates: true });

  const alya = candidates.find((candidate) => candidate.index === 131);
  if (!alya) {
    throw new Error("Required payment examples could not be resolved.");
  }
  await prisma.receipt.createMany({
    data: [
      {
        id: `seed-receipt-${year}-00131`,
        receiptNumber: createReceiptNumber(131),
        invoiceId: "seed-invoice-00131",
        amount: IDR_TOTAL,
        issuedAt: wib("01-13T10:15:00"),
        createdAt: wib("01-13T10:15:00"),
      },
    ],
    skipDuplicates: true,
  });
  const questionBankRows = [];
  const questionRows = [];
  const questionOptionRows = [];
  const publishedQuestionIdsBySubject = new Map<string, string[]>();
  const correctOptionIdsByQuestion = new Map<string, string>();
  for (const subject of TEST_SUBJECTS) {
    for (const bankType of ["PUBLISHED", "DRAFT"] as const) {
      const bankId = `seed-question-bank-${subject.code.toLowerCase()}-${bankType.toLowerCase()}`;
      questionBankRows.push({
        id: bankId,
        name: `TKA Gelombang 1 · ${subject.name} · ${bankType === "PUBLISHED" ? "Aktif" : "Draf"}`,
        subject: subject.key,
        description: `Bank soal contoh ${subject.name}.`,
        status: bankType,
        createdAt: wib("01-06T00:00:00"),
        updatedAt: wib("01-16T10:30:00"),
      });
      const questionCount = bankType === "PUBLISHED" ? 25 : 5;
      const publishedIds = publishedQuestionIdsBySubject.get(subject.key) ?? [];
      for (let order = 1; order <= questionCount; order += 1) {
        const questionId = `seed-question-${subject.code.toLowerCase()}-${bankType.toLowerCase()}-${pad(order, 3)}`;
        const codeSequence = bankType === "PUBLISHED" ? order : 25 + order;
        const code = `${subject.code}-${pad(codeSequence, 3)}`;
        const isSampleQuestion = bankType === "PUBLISHED" && order === 1;
        const isEnglishExample =
          subject.key === "LITERASI_BAHASA_INGGRIS" && order === 1;
        const isPublished =
          bankType === "PUBLISHED" ? !isEnglishExample : isEnglishExample;
        const sampleData: Record<
          string,
          {
            prompt: string;
            options: [string, string, string, string];
            answer: number;
          }
        > = {
          PENALARAN_MATEMATIKA: {
            prompt: "Jika 3x + 7 = 22, nilai x adalah …",
            options: ["3", "4", "5", "6"],
            answer: 2,
          },
          LITERASI_BAHASA_INDONESIA: {
            prompt: "Ide pokok paragraf terletak pada …",
            options: [
              "Kalimat penjelas",
              "Kalimat utama",
              "Judul bacaan",
              "Catatan kaki",
            ],
            answer: 1,
          },
          LITERASI_BAHASA_INGGRIS: {
            prompt: "Choose the correct sentence.",
            options: [
              "She goes to school every day.",
              "She go to school every day.",
              "She going to school every day.",
              "She gone to school every day.",
            ],
            answer: 0,
          },
        };
        const sample = sampleData[subject.key];
        questionRows.push({
          id: questionId,
          code,
          questionBankId: bankId,
          type: "SINGLE_CHOICE" as const,
          difficulty: isSampleQuestion
            ? subject.key === "PENALARAN_MATEMATIKA"
              ? ("EASY" as const)
              : ("MEDIUM" as const)
            : order % 3 === 0
              ? ("HARD" as const)
              : order % 2 === 0
                ? ("MEDIUM" as const)
                : ("EASY" as const),
          status: isPublished ? ("PUBLISHED" as const) : ("DRAFT" as const),
          prompt:
            isSampleQuestion && sample
              ? sample.prompt
              : `${subject.name}: soal contoh ${pad(order, 3)}.`,
          explanation: "Soal contoh untuk data demonstrasi.",
          points: 10,
          order,
          isActive: isPublished,
          createdAt: wib("01-06T00:00:00"),
          updatedAt: wib("01-16T10:30:00"),
        });
        if (isPublished) {
          publishedIds.push(questionId);
        }
        for (const [optionIndex, optionText] of [
          "Pilihan A",
          "Pilihan B",
          "Pilihan C",
          "Pilihan D",
        ].entries()) {
          const optionId = `${questionId}-option-${optionIndex + 1}`;
          const text =
            isSampleQuestion && sample
              ? sample.options[optionIndex]
              : optionText;
          questionOptionRows.push({
            id: optionId,
            questionId,
            text,
            isCorrect:
              isSampleQuestion && sample
                ? optionIndex === sample.answer
                : optionIndex === 2,
            order: optionIndex + 1,
          });
          if (
            isSampleQuestion && sample
              ? optionIndex === sample.answer
              : optionIndex === 2
          ) {
            correctOptionIdsByQuestion.set(questionId, optionId);
          }
        }
      }
      if (bankType === "PUBLISHED") {
        publishedQuestionIdsBySubject.set(subject.key, publishedIds);
      }
    }
  }
  await prisma.questionBank.createMany({
    data: questionBankRows,
    skipDuplicates: true,
  });
  await prisma.question.createMany({
    data: questionRows,
    skipDuplicates: true,
  });
  for (const question of questionRows) {
    await prisma.question.update({
      where: { id: question.id },
      data: {
        code: question.code,
        difficulty: question.difficulty,
        status: question.status,
        prompt: question.prompt,
        isActive: question.isActive,
      },
    });
  }
  await prisma.questionOption.createMany({
    data: questionOptionRows,
    skipDuplicates: true,
  });
  for (const option of questionOptionRows) {
    await prisma.questionOption.update({
      where: { id: option.id },
      data: { text: option.text, isCorrect: option.isCorrect },
    });
  }

  const featuredByMajor = new Map<string, number[]>();
  for (const [index, code] of FIXED_EXAMPLE_MAJORS) {
    featuredByMajor.set(code, [...(featuredByMajor.get(code) ?? []), index]);
  }
  const rankOrderByMajor = new Map(
    DEMO_MAJOR_DISTRIBUTION.map(([code]) => {
      const majorCandidates = candidates.filter(
        (candidate) => candidate.majorCode === code,
      );
      const limit = TEST_PARTICIPANT_LIMITS.get(code) ?? 0;
      const selected = majorCandidates.slice(0, limit);
      let replacementIndex = selected.length - 1;
      for (const featuredIndex of featuredByMajor.get(code) ?? []) {
        const featuredCandidate = majorCandidates.find(
          (candidate) => candidate.index === featuredIndex,
        );
        if (
          featuredCandidate &&
          !selected.some((candidate) => candidate.index === featuredIndex)
        ) {
          while (
            replacementIndex >= 0 &&
            (featuredByMajor.get(code) ?? []).includes(
              selected[replacementIndex].index,
            )
          ) {
            replacementIndex -= 1;
          }
          if (replacementIndex < 0) {
            throw new Error(`Could not include featured ${code} participant.`);
          }
          selected[replacementIndex] = featuredCandidate;
          replacementIndex -= 1;
        }
      }
      selected.sort((left, right) => left.index - right.index);
      return [code, selected] as const;
    }),
  );
  const rplRankOrder = rankOrderByMajor.get("RPL")!;
  const tkjRankOrder = rankOrderByMajor.get("TKJ")!;
  setApplicantRank(rplRankOrder, createRegistrationNumber(128), 12);
  setApplicantRank(rplRankOrder, createRegistrationNumber(132), 41);
  setApplicantRank(rplRankOrder, createRegistrationNumber(130), 60);
  setApplicantRank(tkjRankOrder, createRegistrationNumber(129), 18);
  setApplicantRank(tkjRankOrder, createRegistrationNumber(131), 21);
  const selectedTestParticipants = [...rankOrderByMajor.values()].flat();
  if (selectedTestParticipants.length !== TEST_PARTICIPANT_COUNT) {
    throw new Error("The demo TKA participant distribution is invalid.");
  }

  const scoreByRegistration = new Map<
    string,
    { subjects: [number, number, number, number]; finalScore: number }
  >();
  for (const [, rankOrder] of rankOrderByMajor) {
    rankOrder.forEach((candidate, offset) => {
      const rank = offset + 1;
      const exampleScores = EXAMPLE_SCORES.get(candidate.index);
      const target = roundToThree(rankScore(rank));
      const subjects: [number, number, number, number] = exampleScores ?? [
        roundToThree(target - 1),
        roundToThree(target - 1),
        roundToThree(target + 1),
        roundToThree(target + 1),
      ];
      const finalScore = averageTkaScore(subjects);
      scoreByRegistration.set(candidate.registrationNumber, {
        subjects,
        finalScore,
      });
    });
  }

  const rankedCandidates = selectedTestParticipants.map((candidate) => {
    const score = scoreByRegistration.get(candidate.registrationNumber);
    if (!score) {
      throw new Error(
        `Missing test score for ${candidate.registrationNumber}.`,
      );
    }
    return {
      ...candidate,
      finalScore: score.finalScore,
      mathematicsScore: score.subjects[1],
    };
  });
  for (const [majorCode] of DEMO_MAJOR_DISTRIBUTION) {
    const sorted = rankedCandidates
      .filter((candidate) => candidate.majorCode === majorCode)
      .sort(
        (left, right) =>
          right.finalScore - left.finalScore ||
          right.mathematicsScore - left.mathematicsScore ||
          left.registrationAt.getTime() - right.registrationAt.getTime(),
      );
    sorted.forEach((candidate, offset) => {
      const expectedRank = EXAMPLE_RANKS.get(candidate.registrationNumber);
      if (expectedRank !== undefined) {
        const actualRank =
          sorted.findIndex(
            (ranked) =>
              ranked.registrationNumber === candidate.registrationNumber,
          ) + 1;
        if (actualRank !== expectedRank) {
          throw new Error(
            `Rank mismatch for ${candidate.registrationNumber}: expected ${expectedRank}, got ${actualRank}.`,
          );
        }
      }
      if (offset > 0 && candidate.finalScore > sorted[offset - 1].finalScore) {
        throw new Error(`Scores are not ranked consistently for ${majorCode}.`);
      }
    });
  }

  const labNames = [
    "Lab Komputer 2",
    "Lab Komputer 2",
    "Lab Komputer 1",
    "Lab Komputer 3",
    "Lab Komputer 1",
    "Lab Komputer 2",
    "Lab Komputer 3",
    "Lab Komputer 1",
    "Lab Komputer 2",
    "Lab Komputer 3",
  ] as const;
  const testStarts = [
    "01-18T08:00:00",
    "01-18T10:30:00",
    "01-18T08:00:00",
    "01-18T08:00:00",
    "01-18T10:30:00",
    "01-18T13:00:00",
    "01-18T10:30:00",
    "01-18T13:00:00",
    "01-18T15:30:00",
    "01-18T13:00:00",
  ];
  const sessionRows = Array.from({ length: 10 }, (_, offset) => {
    const subject = TEST_SUBJECTS[offset % TEST_SUBJECTS.length];
    const sessionNumber = offset + 1;
    const startsAt = wib(testStarts[offset]);
    const endsAt = new Date(startsAt.getTime() + 120 * 60 * 1000);
    return {
      id: `seed-test-session-${pad(sessionNumber, 2)}`,
      name: `TKA Gelombang 1 · Sesi ${sessionNumber} · ${labNames[offset % labNames.length]}`,
      subject: subject.key,
      questionBankId: `seed-question-bank-${subject.code.toLowerCase()}-published`,
      status: (offset === 0 || offset === 2 ? "OPEN" : "SCHEDULED") as
        "OPEN" | "SCHEDULED",
      roomName: labNames[offset],
      quota: 30,
      startsAt,
      endsAt,
      durationMinutes: 120,
      questionCount: 40,
      shuffleQuestions: false,
      shuffleOptions: false,
      createdAt: wib("01-06T00:00:00"),
      updatedAt: wib("01-18T15:00:00"),
    };
  });
  await prisma.testSession.createMany({
    data: sessionRows,
    skipDuplicates: true,
  });
  for (const session of sessionRows) {
    await prisma.testSession.update({
      where: { id: session.id },
      data: {
        name: session.name,
        status: session.status,
        roomName: session.roomName,
        quota: session.quota,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        durationMinutes: session.durationMinutes,
        shuffleQuestions: session.shuffleQuestions,
        shuffleOptions: session.shuffleOptions,
        updatedAt: session.updatedAt,
      },
    });
  }

  const attempts = [];
  const answersBySubject = new Map<string, SeedAnswer[]>();
  for (const subject of TEST_SUBJECTS) {
    answersBySubject.set(subject.key, []);
  }
  const sessionCandidates = [...rankedCandidates];
  for (const [targetPosition, registrationIndex] of [128, 129, 130].entries()) {
    const currentPosition = sessionCandidates.findIndex(
      (candidate) =>
        candidate.registrationNumber ===
        createRegistrationNumber(registrationIndex),
    );
    if (currentPosition < 0) {
      throw new Error(`Missing sample test candidate ${registrationIndex}.`);
    }
    [sessionCandidates[targetPosition], sessionCandidates[currentPosition]] = [
      sessionCandidates[currentPosition],
      sessionCandidates[targetPosition],
    ];
  }
  const sampleProgress = new Map([
    [128, 28],
    [129, 32],
    [130, 40],
  ]);
  for (const [participantOffset, candidate] of sessionCandidates.entries()) {
    const sessionOffset = Math.floor(participantOffset / 30);
    const session = sessionRows[sessionOffset];
    const score = scoreByRegistration.get(candidate.registrationNumber);
    if (!session || !score) {
      throw new Error(
        `Could not create a test attempt for ${candidate.registrationNumber}.`,
      );
    }
    const startedAt = session.startsAt!;
    const isInProgressSession = sessionOffset === 0;
    const isCompleted =
      !isInProgressSession ||
      candidate.index === 130 ||
      participantOffset === 29;
    const progress = isCompleted
      ? 40
      : (sampleProgress.get(candidate.index) ?? 18 + (participantOffset % 23));
    const submittedAt = isCompleted
      ? new Date(
          startedAt.getTime() + (isInProgressSession ? 40 : 90) * 60 * 1000,
        )
      : null;
    const attemptId = `seed-test-attempt-${pad(candidate.index)}`;
    attempts.push({
      id: attemptId,
      testSessionId: session.id,
      registrationId: candidate.registrationId,
      attemptNumber: 1,
      status: isInProgressSession
        ? isCompleted
          ? ("SUBMITTED" as const)
          : ("IN_PROGRESS" as const)
        : ("GRADED" as const),
      startedAt,
      submittedAt,
      connectionStatus:
        isInProgressSession && !isCompleted
          ? ("ONLINE" as const)
          : ("OFFLINE" as const),
      score: isInProgressSession && !isCompleted ? null : score.finalScore,
      correctCount:
        isInProgressSession && !isCompleted
          ? null
          : Math.round((score.finalScore / 100) * 40),
      createdAt: startedAt,
      updatedAt: submittedAt ?? startedAt,
    });

    let questionProgress = 0;
    for (const [subjectIndex, subject] of TEST_SUBJECTS.entries()) {
      const questionIds = publishedQuestionIdsBySubject.get(subject.key);
      if (!questionIds || questionIds.length < 10) {
        throw new Error(`Missing published questions for ${subject.name}.`);
      }
      const subjectScore = score.subjects[subjectIndex];
      for (let questionOffset = 0; questionOffset < 10; questionOffset += 1) {
        const questionId = questionIds[questionOffset];
        const correctOptionId = correctOptionIdsByQuestion.get(questionId);
        if (!correctOptionId) {
          throw new Error(`Missing correct option for question ${questionId}.`);
        }
        const answered = questionProgress < progress;
        answersBySubject.get(subject.key)!.push({
          id: `${attemptId}-answer-${subject.code.toLowerCase()}-${pad(questionOffset + 1, 2)}`,
          testAttemptId: attemptId,
          questionId,
          selectedOptionId: answered ? correctOptionId : null,
          isCorrect:
            answered && (!isInProgressSession || isCompleted) ? true : null,
          pointsAwarded:
            answered && (!isInProgressSession || isCompleted)
              ? subjectScore / 10
              : null,
          answeredAt: answered ? (submittedAt ?? startedAt) : null,
          createdAt: startedAt,
          updatedAt: submittedAt ?? startedAt,
        });
        questionProgress += 1;
      }
    }
  }
  await prisma.testAttempt.createMany({ data: attempts, skipDuplicates: true });
  for (const attempt of attempts) {
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: {
        testSessionId: attempt.testSessionId,
        status: attempt.status,
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        connectionStatus: attempt.connectionStatus,
        score: attempt.score,
        correctCount: attempt.correctCount,
        updatedAt: attempt.updatedAt,
      },
    });
  }
  for (const answers of answersBySubject.values()) {
    await prisma.answer.createMany({
      data: answers,
      skipDuplicates: true,
    });
  }
  for (const attempt of attempts.filter(
    (row) => row.testSessionId === sessionRows[0].id,
  )) {
    for (const subject of TEST_SUBJECTS) {
      for (let questionOffset = 0; questionOffset < 10; questionOffset += 1) {
        const answer = answersBySubject
          .get(subject.key)!
          .find(
            (row) =>
              row.testAttemptId === attempt.id &&
              row.id.endsWith(`-${pad(questionOffset + 1, 2)}`),
          );
        if (!answer) continue;
        await prisma.answer.update({
          where: { id: answer.id },
          data: {
            selectedOptionId: answer.selectedOptionId,
            isCorrect: answer.isCorrect,
            pointsAwarded: answer.pointsAwarded,
            answeredAt: answer.answeredAt,
            updatedAt: answer.updatedAt,
          },
        });
      }
    }
  }
  await prisma.testSupervisionLog.createMany({
    data: [
      {
        id: `seed-test-log-${year}-session-start`,
        testSessionId: sessionRows[0].id,
        action: "SESSION_STARTED",
        detail: "Sesi 1 Lab Komputer 2 dimulai sesuai jadwal.",
        createdAt: wib("01-18T08:00:00"),
      },
      {
        id: `seed-test-log-${year}-connection-restored`,
        testSessionId: sessionRows[0].id,
        testAttemptId: `seed-test-attempt-${pad(128)}`,
        action: "CONNECTION_RESTORED",
        detail: `Koneksi peserta ${createRegistrationNumber(128)} pulih setelah gangguan singkat.`,
        createdAt: wib("01-18T08:42:00"),
      },
    ],
    skipDuplicates: true,
  });
  const [seededSessions, sessionOneAttempts] = await Promise.all([
    prisma.testSession.findMany({
      where: { id: { startsWith: "seed-test-session-" } },
      select: {
        id: true,
        roomName: true,
        _count: { select: { testSessionAttempts: true } },
      },
    }),
    prisma.testAttempt.findMany({
      where: { testSessionId: sessionRows[0].id },
      select: {
        status: true,
        registration: {
          select: {
            registrationNumber: true,
            applicant: { select: { fullName: true } },
          },
        },
        answers: {
          where: { answeredAt: { not: null } },
          select: { id: true },
        },
      },
    }),
  ]);
  assertCount("Sesi tes", seededSessions.length, 10);
  assertCount(
    "Peserta terjadwal",
    seededSessions.reduce(
      (total, session) => total + session._count.testSessionAttempts,
      0,
    ),
    TEST_PARTICIPANT_COUNT,
  );
  assertCount(
    "Laboratorium tes",
    new Set(seededSessions.map((session) => session.roomName)).size,
    3,
  );
  assertCount(
    "Peserta sedang mengerjakan sesi 1",
    sessionOneAttempts.filter((attempt) => attempt.status === "IN_PROGRESS")
      .length,
    28,
  );
  assertCount(
    "Peserta selesai sesi 1",
    sessionOneAttempts.filter((attempt) => attempt.status === "SUBMITTED")
      .length,
    2,
  );
  assertCount(
    "Peserta belum mulai sesi 1",
    sessionOneAttempts.filter((attempt) => attempt.status === "NOT_STARTED")
      .length,
    0,
  );
  for (const [registrationIndex, expectedProgress] of [
    [128, 28],
    [129, 32],
    [130, 40],
  ] as const) {
    const sample = sessionOneAttempts.find(
      (attempt) =>
        attempt.registration.registrationNumber ===
        createRegistrationNumber(registrationIndex),
    );
    if (!sample || sample.answers.length !== expectedProgress) {
      throw new Error(
        `Test-session progress fixture is invalid for sample ${registrationIndex}.`,
      );
    }
  }

  const publicationId = `seed-publication-${year}-v1`;
  await prisma.publication.createMany({
    data: [
      {
        id: publicationId,
        waveId: wave.id,
        status: "PUBLISHED",
        scheduledAt: wib("01-24T10:00:00"),
        publishedAt: wib("01-24T10:00:00"),
        version: 1,
        authorId: admin.id,
        createdAt: wib("01-24T10:00:00"),
        updatedAt: wib("01-24T10:00:00"),
      },
    ],
    skipDuplicates: true,
  });

  const selectionResults = [];
  for (const [majorCode] of DEMO_MAJOR_DISTRIBUTION) {
    const majorCandidates = rankedCandidates
      .filter((candidate) => candidate.majorCode === majorCode)
      .sort(
        (left, right) =>
          right.finalScore - left.finalScore ||
          right.mathematicsScore - left.mathematicsScore ||
          left.registrationAt.getTime() - right.registrationAt.getTime(),
      );
    for (const [offset, candidate] of majorCandidates.entries()) {
      const rank = offset + 1;
      const status: "FAIL" | "PASS" | "WAITLIST" =
        candidate.finalScore < 70 ? "FAIL" : rank <= 40 ? "PASS" : "WAITLIST";
      selectionResults.push({
        id: `seed-selection-${pad(candidate.index)}`,
        registrationId: candidate.registrationId,
        waveId: wave.id,
        majorId: majorIds.get(majorCode)!,
        status,
        rank,
        finalScore: candidate.finalScore,
        mathematicsScore: candidate.mathematicsScore,
        registeredAt: candidate.registrationAt,
        publicationId,
        publishedAt: wib("01-24T10:00:00"),
        createdAt: wib("01-24T10:00:00"),
        updatedAt: wib("01-24T10:00:00"),
      });
    }
  }
  await prisma.selectionResult.createMany({
    data: selectionResults,
    skipDuplicates: true,
  });
  await prisma.eligibilityAssessment.createMany({
    data: selectionResults.map((result) => ({
      id: `seed-eligibility-${result.registrationId}`,
      registrationId: result.registrationId,
      waveId: result.waveId,
      majorId: result.majorId,
      finalScore: result.finalScore,
      mathematicsScore: result.mathematicsScore ?? 0,
      minimumScore: 70,
      status: result.finalScore >= 70 ? "ELIGIBLE" : "INELIGIBLE",
      calculatedAt: wib("01-24T10:00:00"),
      createdAt: wib("01-24T10:00:00"),
      updatedAt: wib("01-24T10:00:00"),
    })),
    skipDuplicates: true,
  });

  const announcements = [
    {
      id: "seed-announcement-tka",
      title: "Persiapan tes TKA gelombang 1",
      body: `Tes TKA dilaksanakan Senin, 18 Januari ${year} pukul 08.00-10.00 WIB. Peserta Lab Komputer 2 diminta hadir 30 menit sebelum tes dimulai. Bawa kartu tes, alat tulis, dan identitas diri.`,
      status: "PUBLISHED" as const,
      category: "SCHEDULE" as const,
      targetType: "WAVE" as const,
      targetValue: wave.id,
      publishAt: wib("01-15T10:00:00"),
      publishedAt: wib("01-15T10:00:00"),
      createdAt: wib("01-15T10:00:00"),
      updatedAt: wib("01-15T10:00:00"),
    },
    {
      id: "seed-announcement-payment",
      title: "Panduan pembayaran pendaftaran",
      body: "Panduan pembayaran biaya pendaftaran dan tes TKA Gelombang 1.",
      status: "PUBLISHED" as const,
      category: "PAYMENT" as const,
      targetType: "WAVE" as const,
      targetValue: wave.id,
      publishAt: wib("01-13T09:00:00"),
      publishedAt: wib("01-13T09:00:00"),
      createdAt: wib("01-13T09:00:00"),
      updatedAt: wib("01-13T09:00:00"),
    },
    {
      id: "seed-announcement-reenrollment",
      title: "Pengingat daftar ulang",
      body: `Daftar ulang bagi calon siswa yang dinyatakan lulus paling lambat 31 Januari ${year}.`,
      status: "SCHEDULED" as const,
      category: "GENERAL" as const,
      targetType: "WAVE" as const,
      targetValue: wave.id,
      publishAt: wib("01-25T08:00:00"),
      publishedAt: null,
      createdAt: wib("01-16T10:00:00"),
      updatedAt: wib("01-16T10:00:00"),
    },
  ].map((announcement) => ({
    ...announcement,
    waveId: wave.id,
    authorId: admin.id,
  }));
  for (const announcement of announcements) {
    const { id, ...data } = announcement;
    await prisma.announcement.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });
  }
  await prisma.reportExport.createMany({
    data: [
      {
        id: "seed-report-export-selection-pdf",
        requestedById: admin.id,
        reportType: "SELECTION",
        format: "PDF",
        status: "COMPLETED",
        filters: {
          from: `${year}-01-01`,
          to: `${year}-01-24`,
          reportType: "SELECTION",
        },
        completedAt: wib("01-24T10:10:00"),
        createdAt: wib("01-24T10:10:00"),
        updatedAt: wib("01-24T10:10:00"),
      },
      {
        id: "seed-report-export-registration-xlsx",
        requestedById: admin.id,
        reportType: "REGISTRATION",
        format: "XLSX",
        status: "COMPLETED",
        filters: {
          from: `${year}-01-01`,
          to: `${year}-01-24`,
          reportType: "REGISTRATION",
        },
        completedAt: wib("01-23T14:30:00"),
        createdAt: wib("01-23T14:30:00"),
        updatedAt: wib("01-23T14:30:00"),
      },
      {
        id: "seed-report-export-payment-csv",
        requestedById: admin.id,
        reportType: "PAYMENT",
        format: "CSV",
        status: "COMPLETED",
        filters: {
          from: `${year}-01-01`,
          to: `${year}-01-24`,
          reportType: "PAYMENT",
        },
        completedAt: wib("01-23T14:20:00"),
        createdAt: wib("01-23T14:20:00"),
        updatedAt: wib("01-23T14:20:00"),
      },
    ],
    skipDuplicates: true,
  });

  const notificationRows = [];
  const announcementRecipientRows = [];
  const publishedAnnouncements = announcements.slice(0, 2);
  for (const announcement of publishedAnnouncements) {
    for (const candidate of candidates) {
      const readLimit = announcement.id === "seed-announcement-tka" ? 420 : 456;
      const wasRead = candidate.index <= readLimit;
      const notificationId = `seed-notification-${announcement.id}-${pad(candidate.index)}`;
      const readAt = wasRead
        ? new Date(
            announcement.publishedAt!.getTime() +
              (candidate.index === 128 ? 12 : 10 + (candidate.index % 50)) *
                60 *
                1000,
          )
        : null;
      notificationRows.push({
        id: notificationId,
        userId: candidate.userId,
        type: "ANNOUNCEMENT" as const,
        title: announcement.title,
        message: announcement.body,
        href: "/siswa/pengumuman",
        readAt,
        metadata: {
          announcementId: announcement.id,
          registrationNumber: candidate.registrationNumber,
        },
        createdAt: announcement.publishedAt!,
      });
      announcementRecipientRows.push({
        id: `seed-announcement-recipient-${announcement.id}-${pad(candidate.index)}`,
        announcementId: announcement.id,
        userId: candidate.userId,
        notificationId,
        sentAt: announcement.publishedAt!,
        readAt,
        emailStatus: "SKIPPED" as const,
      });
    }
  }
  notificationRows.push({
    id: "seed-notification-rizky-document-revision",
    userId: userId(128),
    type: "DOCUMENT" as const,
    title: "Pas foto perlu revisi",
    message:
      "Latar foto belum sesuai. Unggah ulang pas foto 3x4 dengan latar merah.",
    href: "/siswa/berkas",
    readAt: null,
    metadata: {
      registrationNumber: createRegistrationNumber(128),
      documentType: "PAS_PHOTO",
    },
    createdAt: wib("01-16T10:20:00"),
  });
  for (const index of [140, 141, 142, 143]) {
    const reason =
      index === 140 || index === 141
        ? "PROOF_REJECTED"
        : index === 142
          ? "EXPIRED"
          : "GATEWAY_FAILED";
    const note =
      index === 140
        ? "Nominal pada bukti tidak sesuai tagihan."
        : index === 141
          ? "Nama pemilik rekening tidak sesuai data pendaftar."
          : index === 142
            ? "Batas waktu pembayaran telah berakhir."
            : "Transaksi tidak dapat diproses oleh penyedia pembayaran.";
    notificationRows.push({
      id: `seed-notification-payment-failed-${pad(index)}`,
      userId: userId(index),
      type: "PAYMENT" as const,
      title: "Pembayaran gagal",
      message: `Pembayaran gagal. ${note} Silakan buat pembayaran baru untuk tagihan ini.`,
      href: "/siswa/pembayaran",
      readAt: null,
      metadata: {
        invoiceNumber: createInvoiceNumber(index),
        status: "FAILED",
        reason,
      },
      createdAt: wib("01-16T09:30:00"),
    });
  }
  await prisma.notification.createMany({
    data: notificationRows,
    skipDuplicates: true,
  });
  await prisma.announcementRecipient.createMany({
    data: announcementRecipientRows,
    skipDuplicates: true,
  });

  const rizkyDocumentId = documentIdsByRegistration
    .get(registrationId(128))
    ?.get("PAS_PHOTO");
  const firstPaidCandidate = candidates.find(
    (candidate) => paymentStatuses.get(candidate.index) === "PAID",
  );
  const tkaAnnouncement = announcements[0];
  if (!rizkyDocumentId || !firstPaidCandidate || !tkaAnnouncement) {
    throw new Error("Could not resolve the dashboard activity examples.");
  }
  await prisma.auditLog.createMany({
    data: [
      {
        id: "seed-audit-document-batch",
        action: "CREATE",
        entity: "Document",
        entityId: `seed-document-upload-batch-${year}0116-1028`,
        changes: { activity: "Siswa mengirim 12 berkas baru", count: 12 },
        createdAt: wib("01-16T10:28:00"),
      },
      {
        id: "seed-audit-rizky-photo-rejected",
        actorId: admin.id,
        action: "REJECT",
        entity: "Document",
        entityId: rizkyDocumentId,
        changes: {
          registrationNumber: createRegistrationNumber(128),
          status: "NEEDS_REVISION",
          note: "Latar foto belum sesuai.",
        },
        createdAt: wib("01-16T10:20:00"),
      },
      {
        id: "seed-audit-payment-verified",
        actorId: admin.id,
        action: "VERIFY",
        entity: "Payment",
        entityId: `seed-payment-${pad(firstPaidCandidate.index)}`,
        changes: { status: "PAID", amount: IDR_TOTAL },
        createdAt: wib("01-16T10:15:00"),
      },
      {
        id: "seed-audit-announcement-sent",
        actorId: admin.id,
        action: "PUBLISH",
        entity: "Announcement",
        entityId: tkaAnnouncement.id,
        changes: { title: tkaAnnouncement.title, sent: 480 },
        createdAt: wib("01-16T10:00:00"),
      },
      {
        id: "seed-audit-reconciliation-difference",
        actorId: admin.id,
        action: "VERIFY",
        entity: "BankReconciliation",
        entityId: createReconciliationNumber(1, 16),
        changes: {
          matchedTransactions: PAID_COUNT,
          discrepancyCount: 0,
          discrepancyAmount: 0,
          status: "MATCHED",
        },
        createdAt: wib("01-16T10:30:00"),
      },
    ],
    skipDuplicates: true,
  });

  const seededCounts = await Promise.all([
    prisma.user.count({ where: { id: { startsWith: "seed-student-" } } }),
    prisma.applicant.count({
      where: { id: { startsWith: "seed-applicant-" } },
    }),
    prisma.parentData.count({ where: { id: { startsWith: "seed-parent-" } } }),
    prisma.schoolOrigin.count({
      where: { id: { startsWith: "seed-school-" } },
    }),
    prisma.registration.count({
      where: { id: { startsWith: "seed-registration-" } },
    }),
    prisma.document.count({ where: { id: { startsWith: "seed-document-" } } }),
    prisma.documentReview.count({
      where: { id: { startsWith: "seed-document-review-" } },
    }),
    prisma.invoice.count({ where: { id: { startsWith: "seed-invoice-" } } }),
    prisma.payment.count({ where: { id: { startsWith: "seed-payment-" } } }),
    prisma.questionBank.count({
      where: { id: { startsWith: "seed-question-bank-" } },
    }),
    prisma.question.count({ where: { id: { startsWith: "seed-question-" } } }),
    prisma.questionOption.count({
      where: { id: { startsWith: "seed-question-" } },
    }),
    prisma.testSession.count({
      where: { id: { startsWith: "seed-test-session-" } },
    }),
    prisma.testAttempt.count({
      where: { id: { startsWith: "seed-test-attempt-" } },
    }),
    prisma.answer.count({
      where: { id: { startsWith: "seed-test-attempt-" } },
    }),
    prisma.selectionResult.count({
      where: { id: { startsWith: "seed-selection-" } },
    }),
    prisma.publication.count({ where: { id: publicationId } }),
    prisma.announcement.count({
      where: { id: { startsWith: "seed-announcement-" } },
    }),
    prisma.announcementRecipient.count({
      where: { id: { startsWith: "seed-announcement-recipient-" } },
    }),
    prisma.reportExport.count({
      where: { id: { startsWith: "seed-report-export-" } },
    }),
    prisma.notification.count({
      where: { id: { startsWith: "seed-notification-" } },
    }),
    prisma.auditLog.count({ where: { id: { startsWith: "seed-audit-" } } }),
    prisma.receipt.count({ where: { id: `seed-receipt-${year}-00131` } }),
  ]);
  const expectedSeededCounts = [
    REGISTRATION_COUNT,
    REGISTRATION_COUNT,
    REGISTRATION_COUNT,
    REGISTRATION_COUNT,
    REGISTRATION_COUNT,
    REGISTRATION_COUNT * DOCUMENT_TYPES.length,
    384 * DOCUMENT_TYPES.length,
    REGISTRATION_COUNT,
    REGISTRATION_COUNT,
    8,
    120,
    120 * 4,
    10,
    TEST_PARTICIPANT_COUNT,
    TEST_PARTICIPANT_COUNT * 40,
    TEST_PARTICIPANT_COUNT,
    1,
    3,
    REGISTRATION_COUNT * 2,
    3,
    REGISTRATION_COUNT * 2 + 5,
    5,
    1,
  ];
  const seededLabels = [
    "Siswa",
    "Applicant",
    "ParentData",
    "SchoolOrigin",
    "Registration",
    "Document",
    "DocumentReview",
    "Invoice",
    "Payment",
    "QuestionBank",
    "Question",
    "QuestionOption",
    "TestSession",
    "TestAttempt",
    "Answer",
    "SelectionResult",
    "Publication",
    "Announcement",
    "AnnouncementRecipient",
    "ReportExport",
    "Notification",
    "AuditLog",
    "Receipt",
  ];
  seededCounts.forEach((count, index) =>
    assertCount(seededLabels[index], count, expectedSeededCounts[index]),
  );

  const [verifiedDocumentCount, waitingDocumentCount, revisionDocumentCount] =
    await Promise.all([
      prisma.document.count({
        where: {
          id: { startsWith: "seed-document-" },
          status: "VERIFIED",
        },
      }),
      prisma.document.count({
        where: {
          id: { startsWith: "seed-document-" },
          status: "UNDER_REVIEW",
        },
      }),
      prisma.document.count({
        where: {
          id: { startsWith: "seed-document-" },
          status: "NEEDS_REVISION",
        },
      }),
    ]);
  assertCount("Dokumen terverifikasi", verifiedDocumentCount, 1_896);
  assertCount("Dokumen menunggu", waitingDocumentCount, 480);
  assertCount("Dokumen perlu revisi", revisionDocumentCount, 24);

  const [
    paidInvoiceCount,
    pendingPaymentCount,
    paidPaymentCount,
    evidenceCount,
  ] = await Promise.all([
    prisma.invoice.count({
      where: { id: { startsWith: "seed-invoice-" }, status: "PAID" },
    }),
    prisma.payment.count({
      where: {
        id: { startsWith: "seed-payment-" },
        status: "PENDING",
        failureMessage: { not: null },
      },
    }),
    prisma.payment.count({
      where: { id: { startsWith: "seed-payment-" }, status: "PAID" },
    }),
    prisma.payment.count({
      where: { id: { startsWith: "seed-payment-" }, status: "PENDING" },
    }),
  ]);
  assertCount("Invoice lunas", paidInvoiceCount, PAID_COUNT);
  assertCount(
    "Bukti transfer menunggu",
    pendingPaymentCount,
    PENDING_PAYMENT_COUNT,
  );
  assertCount("Pembayaran lunas", paidPaymentCount, PAID_COUNT);
  assertCount(
    "Pembayaran pending termasuk belum dibayar",
    evidenceCount,
    REGISTRATION_COUNT - PAID_COUNT - FAILED_PAYMENT_COUNT,
  );
  const [failedPaymentSummary, rejectedProofCount] = await Promise.all([
    prisma.payment.aggregate({
      where: { id: { startsWith: "seed-payment-" }, status: "FAILED" },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.count({
      where: {
        id: { startsWith: "seed-payment-" },
        status: "FAILED",
        failedReason: "PROOF_REJECTED",
      },
    }),
  ]);
  assertCount("Pembayaran gagal", failedPaymentSummary._count._all, FAILED_PAYMENT_COUNT);
  assertCount("Nominal pembayaran gagal", failedPaymentSummary._sum.amount ?? 0, 400_000);
  assertCount("Bukti ditolak", rejectedProofCount, 2);

  const publishedBankIds = TEST_SUBJECTS.map(
    (subject) => `seed-question-bank-${subject.code.toLowerCase()}-published`,
  );
  const draftBankIds = TEST_SUBJECTS.map(
    (subject) => `seed-question-bank-${subject.code.toLowerCase()}-draft`,
  );
  const [
    publishedQuestionCount,
    draftQuestionCount,
    publishedReadCount,
    paymentReadCount,
  ] = await Promise.all([
    prisma.question.count({
      where: { questionBankId: { in: publishedBankIds } },
    }),
    prisma.question.count({
      where: { questionBankId: { in: draftBankIds } },
    }),
    prisma.notification.count({
      where: {
        id: { startsWith: "seed-notification-seed-announcement-tka-" },
        readAt: { not: null },
      },
    }),
    prisma.notification.count({
      where: {
        id: { startsWith: "seed-notification-seed-announcement-payment-" },
        readAt: { not: null },
      },
    }),
  ]);
  assertCount("Jumlah soal di bank Aktif", publishedQuestionCount, 100);
  assertCount("Jumlah soal di bank Draf", draftQuestionCount, 20);
  assertCount(
    "Soal berstatus Aktif",
    await prisma.question.count({ where: { status: "PUBLISHED" } }),
    100,
  );
  assertCount(
    "Soal berstatus Draf",
    await prisma.question.count({ where: { status: "DRAFT" } }),
    20,
  );
  assertCount("Pengumuman TKA dibaca", publishedReadCount, 420);
  assertCount("Panduan pembayaran dibaca", paymentReadCount, 456);

  const [paidResultCount, waitlistResultCount, failedResultCount] =
    await Promise.all([
      prisma.selectionResult.count({
        where: { id: { startsWith: "seed-selection-" }, status: "PASS" },
      }),
      prisma.selectionResult.count({
        where: { id: { startsWith: "seed-selection-" }, status: "WAITLIST" },
      }),
      prisma.selectionResult.count({
        where: { id: { startsWith: "seed-selection-" }, status: "FAIL" },
      }),
    ]);
  assertCount("Hasil lulus", paidResultCount, 235);
  assertCount("Hasil cadangan", waitlistResultCount, 40);
  assertCount("Hasil tidak lulus", failedResultCount, 25);
  for (const [majorCode, expected] of TEST_PARTICIPANT_LIMITS) {
    assertCount(
      `Peserta seleksi ${majorCode}`,
      selectionResults.filter(
        (result) => result.majorId === majorIds.get(majorCode),
      ).length,
      expected,
    );
  }
  const [assessmentCount, eligibleAssessmentCount, ineligibleAssessmentCount] =
    await Promise.all([
      prisma.eligibilityAssessment.count({
        where: { id: { startsWith: "seed-eligibility-" } },
      }),
      prisma.eligibilityAssessment.count({
        where: {
          id: { startsWith: "seed-eligibility-" },
          status: "ELIGIBLE",
        },
      }),
      prisma.eligibilityAssessment.count({
        where: {
          id: { startsWith: "seed-eligibility-" },
          status: "INELIGIBLE",
        },
      }),
    ]);
  assertCount("Peserta selesai TKA", assessmentCount, 300);
  assertCount("Peserta memenuhi ambang TKA", eligibleAssessmentCount, 275);
  assertCount("Peserta di bawah ambang TKA", ineligibleAssessmentCount, 25);
  const seededScores = [...scoreByRegistration.values()].map(
    (score) => score.finalScore,
  );
  assertCount(
    "Nilai di bawah 70",
    seededScores.filter((score) => score < 70).length,
    25,
  );
  assertCount(
    "Peserta memenuhi ambang",
    seededScores.filter((score) => score >= 70).length,
    275,
  );

  const exampleResults = await prisma.selectionResult.findMany({
    where: {
      id: {
        in: [
          "seed-selection-00128",
          "seed-selection-00129",
          "seed-selection-00130",
          "seed-selection-00132",
        ],
      },
    },
    select: {
      registrationId: true,
      rank: true,
      status: true,
      finalScore: true,
    },
  });
  const expectedExamples = new Map([
    [registrationId(128), { rank: 12, status: "PASS", score: 88.5 }],
    [registrationId(129), { rank: 18, status: "PASS", score: 86 }],
    [registrationId(130), { rank: 60, status: "FAIL", score: 68 }],
    [registrationId(132), { rank: 41, status: "WAITLIST", score: 74 }],
  ]);
  for (const result of exampleResults) {
    const expected = expectedExamples.get(result.registrationId);
    if (
      !expected ||
      result.rank !== expected.rank ||
      result.status !== expected.status ||
      result.finalScore !== expected.score
    ) {
      throw new Error(
        `The demo selection result is incorrect for ${result.registrationId}.`,
      );
    }
    expectedExamples.delete(result.registrationId);
  }
  if (expectedExamples.size !== 0) {
    throw new Error(
      "One or more required example selection results are missing.",
    );
  }

  console.info("Database seed completed.");
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
