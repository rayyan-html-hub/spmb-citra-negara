import { prisma } from "@/server/db";

export async function listMajors({
  activeOnly = false,
}: { activeOnly?: boolean } = {}) {
  return prisma.major.findMany({
    where: activeOnly ? { isActive: true } : undefined,
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
  });
}

export async function getMajorByCode(code: string) {
  return prisma.major.findUnique({ where: { code } });
}

export async function getMajorQuotaUsage() {
  const [majors, passingResults] = await Promise.all([
    prisma.major.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      select: { id: true, code: true, name: true, quota: true },
    }),
    prisma.selectionResult.findMany({
      where: { status: "PASS", major: { isActive: true } },
      distinct: ["registrationId", "majorId"],
      select: { registrationId: true, majorId: true },
    }),
  ]);
  const registrationsByMajor = new Map<string, Set<string>>();
  for (const result of passingResults) {
    const registrations = registrationsByMajor.get(result.majorId) ?? new Set();
    registrations.add(result.registrationId);
    registrationsByMajor.set(result.majorId, registrations);
  }
  return majors.map((major) => ({
    ...major,
    filled: registrationsByMajor.get(major.id)?.size ?? 0,
  }));
}
