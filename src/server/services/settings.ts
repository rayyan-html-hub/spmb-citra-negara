import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Prisma } from "@/generated/prisma/client";
import { academicYear as defaultAcademicYear } from "@/config/site";
import { prisma } from "@/server/db";
import {
  canDeactivateAdmin,
  canDeactivateMajor,
  canSetMajorQuota,
  isUniqueMajorCode,
  type MajorInput,
  type ProfileInput,
  type WaveScheduleInput,
} from "@/server/services/settings-rules";
import {
  feeSettingKeys,
  type FeeSettingsInput,
} from "@/server/services/payment-rules";
import { getFeeSettings } from "@/server/services/payments";

export class SettingsRuleError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "SettingsRuleError";
  }
}

const settingMetadata: Record<
  string,
  { type: "STRING" | "JSON"; description: string }
> = {
  academic_year: { type: "STRING", description: "Tahun ajaran aktif" },
  schedule_tka: { type: "STRING", description: "Jadwal tes TKA" },
  schedule_results: {
    type: "STRING",
    description: "Jadwal pengumuman hasil seleksi",
  },
  schedule_reenrollment: { type: "STRING", description: "Jadwal daftar ulang" },
  school_name: { type: "STRING", description: "Nama sekolah" },
  school_accreditation: { type: "STRING", description: "Akreditasi sekolah" },
  school_founded_year: { type: "STRING", description: "Tahun berdiri sekolah" },
  school_active_students: { type: "STRING", description: "Jumlah siswa aktif" },
  school_teacher_count: {
    type: "STRING",
    description: "Jumlah guru dan pendidik",
  },
  school_alumni_count: { type: "STRING", description: "Jumlah alumni" },
  school_description: {
    type: "STRING",
    description: "Ringkasan profil sekolah",
  },
  school_vision: { type: "STRING", description: "Visi sekolah" },
  school_missions: { type: "JSON", description: "Butir misi sekolah" },
  school_values: { type: "JSON", description: "Nilai sekolah" },
  school_telephone: { type: "STRING", description: "Telepon sekolah" },
  school_whatsapp: { type: "STRING", description: "WhatsApp sekolah" },
  school_email: { type: "STRING", description: "Email sekolah" },
  school_address: { type: "STRING", description: "Alamat sekolah" },
  school_service_hours: { type: "STRING", description: "Jam layanan sekolah" },
};

function inputDate(value: Date | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function dateAtJakartaStart(value: string) {
  return new Date(`${value}T00:00:00+07:00`);
}

function dateAtJakartaEnd(value: string) {
  return new Date(`${value}T23:59:59+07:00`);
}

function asDateSetting(value: string, time = "00:00:00") {
  return value ? new Date(`${value}T${time}+07:00`).toISOString() : "";
}

async function writeSettings(
  transaction: Prisma.TransactionClient,
  actorId: string,
  values: Record<string, string>,
) {
  for (const [key, value] of Object.entries(values)) {
    const metadata = settingMetadata[key];
    if (!metadata)
      throw new SettingsRuleError("Kunci pengaturan tidak dikenali.");
    await transaction.siteSetting.upsert({
      where: { key },
      update: { value, type: metadata.type, updatedById: actorId },
      create: {
        key,
        value,
        type: metadata.type,
        description: metadata.description,
        updatedById: actorId,
      },
    });
  }
}

async function audit(
  transaction: Prisma.TransactionClient,
  actorId: string,
  entity: string,
  entityId: string,
  changes: Prisma.InputJsonValue,
) {
  await transaction.auditLog.create({
    data: { actorId, action: "UPDATE", entity, entityId, changes },
  });
}

export async function getSettingsPageData() {
  const [
    majors,
    registrationCounts,
    passCounts,
    waves,
    settings,
    admins,
    scheduledSessions,
    fees,
  ] = await Promise.all([
    prisma.major.findMany({ orderBy: [{ sortOrder: "asc" }, { code: "asc" }] }),
    prisma.registration.groupBy({
      by: ["primaryMajorId"],
      _count: { _all: true },
    }),
    prisma.selectionResult.groupBy({
      by: ["majorId"],
      where: { status: "PASS" },
      _count: { _all: true },
    }),
    prisma.wave.findMany({ orderBy: { sequence: "asc" } }),
    prisma.siteSetting.findMany({
      where: {
        key: {
          in: [
            ...Object.keys(settingMetadata),
            ...Object.values(feeSettingKeys),
          ],
        },
      },
      select: { key: true, value: true },
    }),
    prisma.user.findMany({
      where: { role: "ADMIN" },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        adminTitle: true,
        isActive: true,
        forcePasswordChange: true,
      },
    }),
    prisma.testSession.findMany({
      where: {
        status: { in: ["SCHEDULED", "OPEN"] },
        startsAt: { not: null },
      },
      orderBy: { startsAt: "asc" },
      select: { id: true, name: true, startsAt: true, endsAt: true },
    }),
    getFeeSettings(),
  ]);

  const registrationByMajor = new Map(
    registrationCounts.map((item) => [item.primaryMajorId, item._count._all]),
  );
  const passingByMajor = new Map(
    passCounts.map((item) => [item.majorId, item._count._all]),
  );
  const majorRows = majors.map((major) => ({
    ...major,
    registrantCount: registrationByMajor.get(major.id) ?? 0,
    passedCount: passingByMajor.get(major.id) ?? 0,
  }));
  const settingMap = Object.fromEntries(
    settings.map(({ key, value }) => [key, value]),
  );
  const activeAdmins = admins.filter(
    (admin) => admin.isActive && !admin.forcePasswordChange,
  ).length;

  return {
    majors: majorRows,
    majorSummary: {
      activeCount: majorRows.filter((major) => major.isActive).length,
      activeQuota: majorRows
        .filter((major) => major.isActive)
        .reduce((total, major) => total + major.quota, 0),
      registrantCount: majorRows.reduce(
        (total, major) => total + major.registrantCount,
        0,
      ),
    },
    waves: waves.map((wave) => ({
      ...wave,
      startsAtInput: inputDate(wave.startsAt),
      endsAtInput: inputDate(wave.endsAt),
    })),
    settings: settingMap,
    admins,
    activeAdminCount: activeAdmins,
    paymentMethods: fees.methods,
    fees,
    scheduledSessions: scheduledSessions.map((session) => ({
      ...session,
      startsAt: session.startsAt?.toISOString() ?? null,
      endsAt: session.endsAt?.toISOString() ?? null,
    })),
  };
}

export type SettingsPageData = Awaited<ReturnType<typeof getSettingsPageData>>;

export async function saveMajor(actorId: string, input: MajorInput) {
  return prisma.$transaction(
    async (transaction) => {
      const existing = input.id
        ? await transaction.major.findUnique({ where: { id: input.id } })
        : null;
      if (input.id && !existing)
        throw new SettingsRuleError("Jurusan tidak ditemukan.");
      if (existing && existing.code !== input.code) {
        throw new SettingsRuleError(
          "Kode jurusan hanya dapat diubah saat menambah jurusan.",
          "code",
        );
      }

      const codes = (
        await transaction.major.findMany({
          where: input.id ? { id: { not: input.id } } : undefined,
          select: { code: true },
        })
      ).map(({ code }) => code);
      if (!isUniqueMajorCode(input.code, codes)) {
        throw new SettingsRuleError("Kode jurusan sudah digunakan.", "code");
      }
      const passedCount = await transaction.selectionResult.count({
        where: {
          majorId: input.id ? existing?.id : "__new_major__",
          status: "PASS",
        },
      });
      if (!canSetMajorQuota(input.quota, passedCount)) {
        throw new SettingsRuleError(
          `Kuota tidak boleh lebih kecil dari ${passedCount} siswa yang sudah lulus.`,
          "quota",
        );
      }

      const data = {
        code: input.code,
        name: input.name,
        shortDescription: input.shortDescription,
        description: input.description,
        quota: input.quota,
        learnings: input.learnings,
        coreSubjects: input.coreSubjects,
        careerProspects: input.careerProspects,
        skills: input.skills,
        facilities: input.facilities,
        icon: input.icon,
      };
      const major = existing
        ? await transaction.major.update({ where: { id: existing.id }, data })
        : await (async () => {
            const maxSortOrder =
              (
                await transaction.major.aggregate({
                  _max: { sortOrder: true },
                })
              )._max.sortOrder ?? 0;
            return transaction.major.create({
              data: { ...data, sortOrder: maxSortOrder + 1 },
            });
          })();
      await audit(transaction, actorId, "Major", major.id, {
        code: major.code,
        name: major.name,
        quota: major.quota,
        shortDescription: major.shortDescription,
        description: major.description,
      });
      return major.id;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function setMajorActive(
  actorId: string,
  majorId: string,
  isActive: boolean,
) {
  return prisma.$transaction(
    async (transaction) => {
      const major = await transaction.major.findUnique({
        where: { id: majorId },
      });
      if (!major) throw new SettingsRuleError("Jurusan tidak ditemukan.");
      if (major.isActive === isActive) return;
      if (!isActive) {
        const activeCount = await transaction.major.count({
          where: { isActive: true },
        });
        if (!canDeactivateMajor(activeCount)) {
          throw new SettingsRuleError(
            "Minimal satu jurusan harus tetap aktif.",
          );
        }
      }
      await transaction.major.update({
        where: { id: majorId },
        data: { isActive },
      });
      await audit(transaction, actorId, "Major", majorId, {
        code: major.code,
        isActive,
      });
    },
    { isolationLevel: "Serializable" },
  );
}

export async function saveWaveSchedule(
  actorId: string,
  input: WaveScheduleInput,
) {
  const start = dateAtJakartaStart(input.startsAt);
  const end = dateAtJakartaEnd(input.endsAt);
  return prisma.$transaction(
    async (transaction) => {
      const wave = await transaction.wave.findUnique({
        where: { id: input.waveId },
      });
      if (!wave) throw new SettingsRuleError("Gelombang tidak ditemukan.");
      await transaction.wave.update({
        where: { id: wave.id },
        data: { startsAt: start, endsAt: end },
      });
      const scheduleValues = {
        academic_year: input.academicYear,
        schedule_tka: asDateSetting(input.tkaDate),
        schedule_results: asDateSetting(input.resultDate, "10:00:00"),
        schedule_reenrollment: asDateSetting(input.reenrollmentDate),
      };
      await writeSettings(transaction, actorId, scheduleValues);
      await audit(transaction, actorId, "Wave", wave.id, {
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        academicYear: input.academicYear,
        tkaDate: scheduleValues.schedule_tka || null,
        resultDate: scheduleValues.schedule_results || null,
        reenrollmentDate: scheduleValues.schedule_reenrollment || null,
      });
    },
    { isolationLevel: "Serializable" },
  );
}

export async function addWave(
  actorId: string,
  input: { startsAt: string; endsAt: string },
) {
  const startsAt = dateAtJakartaStart(input.startsAt);
  const endsAt = dateAtJakartaEnd(input.endsAt);
  if (input.endsAt <= input.startsAt) {
    throw new SettingsRuleError(
      "Tanggal tutup pendaftaran harus setelah tanggal mulai.",
    );
  }
  return prisma.$transaction(async (transaction) => {
    const latest = await transaction.wave.findFirst({
      orderBy: { sequence: "desc" },
    });
    const sequence = (latest?.sequence ?? 0) + 1;
    const wave = await transaction.wave.create({
      data: {
        name: `Gelombang ${sequence}`,
        sequence,
        startsAt,
        endsAt,
        status: "UPCOMING",
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "CREATE",
        entity: "Wave",
        entityId: wave.id,
        changes: {
          name: wave.name,
          sequence,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        },
      },
    });
    return wave.id;
  });
}

export async function activateWave(actorId: string, waveId: string) {
  return prisma.$transaction(
    async (transaction) => {
      const selected = await transaction.wave.findUnique({
        where: { id: waveId },
      });
      if (!selected) throw new SettingsRuleError("Gelombang tidak ditemukan.");
      await transaction.wave.updateMany({
        where: { status: "OPEN", id: { not: selected.id } },
        data: { status: "CLOSED" },
      });
      const wave = await transaction.wave.update({
        where: { id: selected.id },
        data: { status: "OPEN" },
      });
      await audit(transaction, actorId, "Wave", wave.id, {
        status: wave.status,
        name: wave.name,
        activated: true,
      });
    },
    { isolationLevel: "Serializable" },
  );
}

export async function saveProfile(actorId: string, input: ProfileInput) {
  const values = {
    school_name: input.schoolName,
    school_accreditation: input.accreditation,
    school_founded_year: input.foundedYear,
    school_active_students: input.activeStudents,
    school_teacher_count: input.teacherCount,
    school_alumni_count: input.alumniCount,
    school_description: input.description,
    school_vision: input.vision,
    school_missions: JSON.stringify(input.missions),
    school_values: JSON.stringify(input.values),
    school_telephone: input.telephone,
    school_whatsapp: input.whatsapp,
    school_email: input.email,
    school_address: input.address,
    school_service_hours: input.serviceHours,
  };
  await prisma.$transaction(async (transaction) => {
    await writeSettings(transaction, actorId, values);
    await audit(transaction, actorId, "SiteSetting", "school-profile", {
      updatedKeys: Object.keys(values),
    });
  });
}

export async function saveFeeSettings(
  actorId: string,
  input: FeeSettingsInput,
) {
  const values = {
    [feeSettingKeys.registrationFee]: String(input.registrationFee),
    [feeSettingKeys.testFee]: String(input.testFee),
    [feeSettingKeys.serviceFee]: String(input.serviceFee),
    [feeSettingKeys.methods]: JSON.stringify(input.methods),
  };
  await prisma.$transaction(async (transaction) => {
    for (const [key, value] of Object.entries(values)) {
      await transaction.siteSetting.upsert({
        where: { key },
        update: {
          value,
          type: key === feeSettingKeys.methods ? "JSON" : "NUMBER",
          updatedById: actorId,
        },
        create: {
          key,
          value,
          type: key === feeSettingKeys.methods ? "JSON" : "NUMBER",
          description:
            key === feeSettingKeys.registrationFee
              ? "Biaya pendaftaran (Rp)"
              : key === feeSettingKeys.testFee
                ? "Biaya tes TKA (Rp)"
                : key === feeSettingKeys.serviceFee
                  ? "Biaya layanan (Rp)"
                  : "Metode pembayaran aktif",
          updatedById: actorId,
        },
      });
    }
    await audit(transaction, actorId, "SiteSetting", "payment-fees", {
      ...input,
      appliesTo: "tagihan baru",
    });
  });
}

function temporaryPassword() {
  return randomBytes(18).toString("base64url");
}

export async function inviteAdmin(
  actorId: string,
  input: { name: string; email: string; title: string },
) {
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const created = await prisma.$transaction(async (transaction) => {
    const duplicate = await transaction.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (duplicate) throw new SettingsRuleError("Email sudah terdaftar.");
    const user = await transaction.user.create({
      data: {
        name: input.name,
        email: input.email,
        role: "ADMIN",
        adminTitle: input.title,
        forcePasswordChange: true,
      },
      select: { id: true, email: true },
    });
    await transaction.account.create({
      data: {
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: passwordHash,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "CREATE",
        entity: "User",
        entityId: user.id,
        changes: {
          title: input.title,
          role: "ADMIN",
          invitationCreated: true,
        },
      },
    });
    return user;
  });
  return { ...created, temporaryPassword: password };
}

export async function updateAdmin(
  actorId: string,
  input: { userId: string; name: string; title: string },
) {
  await prisma.$transaction(async (transaction) => {
    const admin = await transaction.user.findFirst({
      where: { id: input.userId, role: "ADMIN" },
    });
    if (!admin) throw new SettingsRuleError("Akun panitia tidak ditemukan.");
    await transaction.user.update({
      where: { id: admin.id },
      data: { name: input.name, adminTitle: input.title },
    });
    await audit(transaction, actorId, "User", admin.id, {
      title: input.title,
    });
  });
}

export async function setAdminActive(
  actorId: string,
  input: { userId: string; isActive: boolean },
) {
  await prisma.$transaction(
    async (transaction) => {
      const admin = await transaction.user.findFirst({
        where: { id: input.userId, role: "ADMIN" },
      });
      if (!admin) throw new SettingsRuleError("Akun panitia tidak ditemukan.");
      if (actorId === admin.id && !input.isActive) {
        throw new SettingsRuleError(
          "Anda tidak dapat menonaktifkan akun sendiri.",
        );
      }
      if (admin.isActive === input.isActive) return;
      if (!input.isActive) {
        const activeCount = await transaction.user.count({
          where: {
            role: "ADMIN",
            isActive: true,
            forcePasswordChange: false,
          },
        });
        if (!canDeactivateAdmin(activeCount)) {
          throw new SettingsRuleError(
            "Minimal satu admin aktif harus tersisa.",
          );
        }
      }
      await transaction.user.update({
        where: { id: admin.id },
        data: { isActive: input.isActive },
      });
      await audit(transaction, actorId, "User", admin.id, {
        isActive: input.isActive,
      });
    },
    { isolationLevel: "Serializable" },
  );
}

export async function resendAdminInvitation(actorId: string, userId: string) {
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const user = await prisma.$transaction(async (transaction) => {
    const admin = await transaction.user.findFirst({
      where: { id: userId, role: "ADMIN" },
      select: {
        id: true,
        email: true,
        isActive: true,
        forcePasswordChange: true,
      },
    });
    if (!admin) throw new SettingsRuleError("Akun panitia tidak ditemukan.");
    if (!admin.forcePasswordChange || !admin.isActive) {
      throw new SettingsRuleError(
        "Undangan ini tidak lagi aktif untuk dikirim ulang.",
      );
    }
    const account = await transaction.account.findFirst({
      where: { userId: admin.id, providerId: "credential" },
      select: { id: true },
    });
    if (!account)
      throw new SettingsRuleError("Akun belum memiliki akses password.");
    await transaction.account.update({
      where: { id: account.id },
      data: { password: passwordHash },
    });
    await transaction.user.update({
      where: { id: admin.id },
      data: { forcePasswordChange: true, isActive: true },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "UPDATE",
        entity: "User",
        entityId: admin.id,
        changes: {
          invitationResent: true,
          isActive: true,
          forcePasswordChange: true,
        },
      },
    });
    return admin;
  });
  return { ...user, temporaryPassword: password };
}

export async function changeAdminPassword(
  userId: string,
  currentSessionId: string,
  password: string,
) {
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.findFirst({
      where: { id: userId, role: "ADMIN", isActive: true },
      select: { id: true },
    });
    if (!user) throw new SettingsRuleError("Akun admin tidak aktif.");
    const account = await transaction.account.findFirst({
      where: { userId, providerId: "credential" },
      select: { id: true },
    });
    if (!account)
      throw new SettingsRuleError("Akun belum memiliki akses password.");
    await transaction.account.update({
      where: { id: account.id },
      data: { password: passwordHash },
    });
    await transaction.user.update({
      where: { id: userId },
      data: { forcePasswordChange: false },
    });
    await transaction.session.deleteMany({
      where: { userId, id: { not: currentSessionId } },
    });
    await transaction.auditLog.create({
      data: {
        actorId: userId,
        action: "UPDATE",
        entity: "User",
        entityId: userId,
        changes: { forcePasswordChange: false, passwordChanged: true },
      },
    });
  });
}

export function getAcademicYear(value: string | undefined) {
  return value || defaultAcademicYear;
}

export function dateInput(value: string | undefined) {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : inputDate(parsed);
}
