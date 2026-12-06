import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany, findUnique } = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@/server/db", () => ({
  prisma: {
    major: { findMany, findUnique },
    selectionResult: { findMany },
  },
}));

import {
  getMajorByCode,
  getMajorQuotaUsage,
  listMajors,
} from "@/server/services/majors";

describe("major data service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses configured display order and filters inactive majors when requested", async () => {
    findMany.mockResolvedValue([]);

    await listMajors({ activeOnly: true });

    expect(findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    });
  });

  it("looks up a major by its unique code", async () => {
    findUnique.mockResolvedValue({ code: "PH" });

    await expect(getMajorByCode("PH")).resolves.toEqual({ code: "PH" });
    expect(findUnique).toHaveBeenCalledWith({ where: { code: "PH" } });
  });

  it("counts unique passing registrations per active major", async () => {
    findMany
      .mockResolvedValueOnce([
        { id: "major-rpl", code: "RPL", name: "RPL", quota: 40 },
        { id: "major-tkj", code: "TKJ", name: "TKJ", quota: 40 },
      ])
      .mockResolvedValueOnce([
        { registrationId: "registration-1", majorId: "major-rpl" },
        { registrationId: "registration-1", majorId: "major-rpl" },
        { registrationId: "registration-2", majorId: "major-rpl" },
      ]);

    await expect(getMajorQuotaUsage()).resolves.toEqual([
      { id: "major-rpl", code: "RPL", name: "RPL", quota: 40, filled: 2 },
      { id: "major-tkj", code: "TKJ", name: "TKJ", quota: 40, filled: 0 },
    ]);
    expect(findMany).toHaveBeenNthCalledWith(2, {
      where: { status: "PASS", major: { isActive: true } },
      distinct: ["registrationId", "majorId"],
      select: { registrationId: true, majorId: true },
    });
  });
});
