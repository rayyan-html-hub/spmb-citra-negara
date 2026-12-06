import { describe, expect, it } from "vitest";
import {
  adminInviteSchema,
  canDeactivateAdmin,
  canDeactivateMajor,
  canSetMajorQuota,
  isUniqueMajorCode,
  majorSchema,
  profileSchema,
  waveScheduleSchema,
} from "./settings-rules";

describe("SPMB settings rules", () => {
  it("limits quotas to 1–500 and never below passing students", () => {
    expect(canSetMajorQuota(20, 21)).toBe(false);
    expect(canSetMajorQuota(1, 1)).toBe(true);
    expect(canSetMajorQuota(500, 0)).toBe(true);
    expect(canSetMajorQuota(501, 0)).toBe(false);
  });

  it("validates major code format and uniqueness", () => {
    const validMajor = {
      name: "Rekayasa Perangkat Lunak",
      shortDescription: "Pemrograman",
      description: "Deskripsi jurusan",
      quota: 40,
      learnings: ["Pemrograman"],
      coreSubjects: ["Basis data"],
      careerProspects: ["Programmer"],
      skills: "Logika",
      facilities: "Laboratorium",
      icon: "file-code",
    };
    expect(majorSchema.safeParse({ ...validMajor, code: "A1" }).success).toBe(
      false,
    );
    expect(majorSchema.safeParse({ ...validMajor, code: "MPLB" }).success).toBe(
      true,
    );
    expect(isUniqueMajorCode("RPL", ["TKJ"])).toBe(true);
    expect(isUniqueMajorCode("RPL", ["RPL"])).toBe(false);
    expect(isUniqueMajorCode("RPL", ["RPL"], "RPL")).toBe(true);
    expect(isUniqueMajorCode("BDR", ["TKJ"])).toBe(true);
  });

  it("rejects a closing date before or on the opening date", () => {
    const base = {
      waveId: "wave-1",
      academicYear: "2027/2028",
      tkaDate: "",
      resultDate: "",
      reenrollmentDate: "",
    };
    expect(
      waveScheduleSchema.safeParse({
        ...base,
        startsAt: "2027-01-06",
        endsAt: "2027-01-05",
      }).success,
    ).toBe(false);
    expect(
      waveScheduleSchema.safeParse({
        ...base,
        startsAt: "2027-01-06",
        endsAt: "2027-01-06",
      }).success,
    ).toBe(false);
  });

  it("keeps at least one active major and admin", () => {
    expect(canDeactivateMajor(1)).toBe(false);
    expect(canDeactivateMajor(2)).toBe(true);
    expect(canDeactivateAdmin(1)).toBe(false);
    expect(canDeactivateAdmin(2)).toBe(true);
  });

  it("validates admin and school contact email and telephone", () => {
    const invalidEmail = adminInviteSchema.safeParse({
      name: "Petugas",
      email: "bukan-email",
      title: "Tim Verifikasi",
    });
    expect(invalidEmail.success).toBe(false);
    const normalizedEmail = adminInviteSchema.safeParse({
      name: "Petugas",
      email: "PETUGAS@SEKOLAH.SCH.ID",
      title: "Tim Verifikasi",
    });
    expect(normalizedEmail).toMatchObject({
      success: true,
      data: { email: "petugas@sekolah.sch.id" },
    });
    expect(
      profileSchema.safeParse({
        schoolName: "Sekolah",
        accreditation: "A",
        foundedYear: "1980",
        activeStudents: "100",
        teacherCount: "20",
        alumniCount: "50",
        description: "Profil",
        vision: "Visi",
        missions: ["Misi"],
        values: ["Disiplin"],
        telephone: "abc",
        whatsapp: "08123456789",
        email: "info@example.sch.id",
        address: "Depok",
        serviceHours: "Senin-Jumat",
      }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({
        schoolName: "Sekolah",
        accreditation: "A",
        foundedYear: "1980",
        activeStudents: "100",
        teacherCount: "20",
        alumniCount: "50",
        description: "Profil",
        vision: "Visi",
        missions: ["Misi"],
        values: ["Disiplin"],
        telephone: "(021) 555 1234",
        whatsapp: "+62 812 3456 7890",
        email: "info@example.sch.id",
        address: "Depok",
        serviceHours: "Senin-Jumat",
      }).success,
    ).toBe(true);
  });
});
