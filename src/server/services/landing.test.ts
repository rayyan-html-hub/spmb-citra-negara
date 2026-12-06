import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({ prisma: {} }));

import { buildLandingData } from "@/server/services/landing";

function fixture() {
  return {
    majors: Array.from({ length: 6 }, (_, index) => ({
      code: `M${index + 1}`,
      name: `Program ${index + 1}`,
      shortDescription: `Deskripsi ${index + 1}`,
      careerProspects: [],
      learnings: [],
      coreSubjects: [],
      skills: "",
      facilities: "",
      icon: "graduation-cap",
      quota: 40,
    })),
    wave: null,
    settings: [
      { key: "fee_registration", value: "250000" },
      { key: "fee_test", value: "100000" },
      { key: "fee_service", value: "0" },
    ],
    tkaDate: null,
    resultDate: null,
    announcements: [
      {
        id: "published-1",
        title: "Informasi pendaftaran",
        body: "Pengumuman yang telah diterbitkan.",
        status: "PUBLISHED",
        publishedAt: new Date("2027-01-10T09:00:00+07:00"),
      },
      {
        id: "draft-1",
        title: "Draf internal",
        body: "Pengumuman ini belum diterbitkan.",
        status: "DRAFT",
        publishedAt: null,
      },
    ],
  } satisfies Parameters<typeof buildLandingData>[0];
}

describe("landing data service", () => {
  it("uses the active major count and database fee settings", () => {
    const data = buildLandingData(fixture());

    expect(data.majors).toHaveLength(6);
    expect(data.fees).toEqual({
      registrationFee: 250_000,
      testFee: 100_000,
      serviceFee: 0,
      total: 350_000,
    });
  });

  it("recalculates the total when a fee setting changes", () => {
    const source = fixture();
    source.settings = source.settings.map((setting) =>
      setting.key === "fee_test" ? { ...setting, value: "125000" } : setting,
    );

    expect(buildLandingData(source).fees.total).toBe(375_000);
  });

  it("uses configured default fees when database settings are empty", () => {
    const source = fixture();
    source.settings = [];

    expect(buildLandingData(source).fees.total).toBe(350_000);
  });

  it("uses the public schedule placeholder when no dates are configured", () => {
    const data = buildLandingData(fixture());

    expect(data.schedule).toEqual({
      tka: "Jadwal akan diumumkan",
      results: "Jadwal akan diumumkan",
      reenrollment: "Jadwal akan diumumkan",
    });
  });

  it("removes the school-metrics placeholder notice when every metric is configured", () => {
    const source = fixture();
    source.settings.push(
      { key: "school_founded_year", value: "1980" },
      { key: "school_active_students", value: "1200" },
      { key: "school_teacher_count", value: "80" },
      { key: "school_alumni_count", value: "9500" },
    );

    expect(buildLandingData(source).profile.hasPlaceholderMetrics).toBe(false);
  });

  it("returns only published announcements", () => {
    const data = buildLandingData(fixture());

    expect(data.announcements.map(({ id }) => id)).toEqual(["published-1"]);
  });
});
