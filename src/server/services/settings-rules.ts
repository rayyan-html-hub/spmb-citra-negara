import { z } from "zod";
import {
  activePaymentMethods,
  feeSettingsSchema,
} from "@/server/services/payment-rules";

export { feeSettingsSchema };

const text = (label: string, max = 500) =>
  z
    .string()
    .trim()
    .min(1, `${label} wajib diisi.`)
    .max(max, `${label} maksimal ${max} karakter.`);

const optionalDate = z.union([
  z.literal(""),
  z.iso.date("Tanggal harus valid."),
]);

export const majorSchema = z.object({
  id: z.string().trim().min(1).optional(),
  code: z
    .string()
    .trim()
    .regex(/^[A-Z]{2,6}$/, "Kode jurusan harus 2–6 huruf kapital."),
  name: text("Nama jurusan", 120),
  shortDescription: text("Deskripsi singkat", 300),
  description: text("Deskripsi", 2000),
  quota: z
    .number()
    .int()
    .min(1, "Kuota minimal 1 kursi.")
    .max(500, "Kuota maksimal 500 kursi."),
  learnings: z.array(text("Yang dipelajari", 300)).max(12),
  coreSubjects: z.array(text("Mata pelajaran inti", 120)).max(12),
  careerProspects: z.array(text("Prospek karier", 120)).max(12),
  skills: text("Keterampilan", 1000),
  facilities: text("Fasilitas", 1000),
  icon: text("Ikon", 60),
});
export type MajorInput = z.infer<typeof majorSchema>;

export const waveScheduleSchema = z
  .object({
    waveId: z.string().min(1),
    academicYear: z
      .string()
      .regex(/^\d{4}\/\d{4}$/, "Tahun ajaran harus berformat YYYY/YYYY."),
    startsAt: z.iso.date("Tanggal mulai harus valid."),
    endsAt: z.iso.date("Tanggal tutup harus valid."),
    tkaDate: optionalDate,
    resultDate: optionalDate,
    reenrollmentDate: optionalDate,
  })
  .refine((value) => value.endsAt > value.startsAt, {
    message: "Tanggal tutup pendaftaran harus setelah tanggal mulai.",
    path: ["endsAt"],
  });
export type WaveScheduleInput = z.infer<typeof waveScheduleSchema>;

export const profileSchema = z.object({
  schoolName: text("Nama sekolah", 150),
  accreditation: text("Akreditasi", 20),
  foundedYear: z
    .string()
    .trim()
    .regex(/^(|1[89]\d{2}|20\d{2})$/, "Tahun berdiri harus 4 digit."),
  activeStudents: z
    .string()
    .trim()
    .regex(/^\d*$/, "Jumlah siswa harus berupa angka."),
  teacherCount: z
    .string()
    .trim()
    .regex(/^\d*$/, "Jumlah guru harus berupa angka."),
  alumniCount: z
    .string()
    .trim()
    .regex(/^\d*$/, "Jumlah alumni harus berupa angka."),
  description: text("Ringkasan profil", 2000),
  vision: text("Visi", 1000),
  missions: z
    .array(text("Misi", 500))
    .min(1, "Isi minimal satu butir misi.")
    .max(12),
  values: z.array(text("Nilai", 80)).min(1, "Isi minimal satu nilai.").max(12),
  telephone: z
    .string()
    .trim()
    .min(7, "Nomor telepon minimal 7 digit.")
    .max(32)
    .regex(/^[+\d() .-]+$/, "Format telepon tidak valid."),
  whatsapp: z
    .string()
    .trim()
    .min(7, "Nomor WhatsApp minimal 7 digit.")
    .max(32)
    .regex(/^[+\d() .-]+$/, "Format WhatsApp tidak valid."),
  email: z.email("Format email tidak valid.").max(254),
  address: z
    .string()
    .trim()
    .min(1, "Alamat wajib diisi.")
    .max(255, "Alamat maksimal 255 karakter."),
  serviceHours: text("Jam layanan", 120),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const adminInviteSchema = z.object({
  name: text("Nama panitia", 120),
  email: z
    .email("Format email tidak valid.")
    .max(254)
    .transform((email) => email.toLowerCase()),
  title: z.enum(["Admin SPMB", "Tim Verifikasi", "Tim Pembayaran"]),
});
export const adminUpdateSchema = z.object({
  userId: z.string().min(1),
  name: text("Nama panitia", 120),
  title: z.enum(["Admin SPMB", "Tim Verifikasi", "Tim Pembayaran"]),
});
export const adminStatusSchema = z.object({
  userId: z.string().min(1),
  isActive: z.boolean(),
});
export const adminIdSchema = z.object({ userId: z.string().min(1) });

export const passwordChangeSchema = z.object({
  password: z.string().min(12, "Password baru minimal 12 karakter.").max(128),
});

export function isUniqueMajorCode(
  code: string,
  existingCodes: readonly string[],
  currentCode?: string,
) {
  return !existingCodes.some(
    (existing) =>
      existing.toUpperCase() === code.toUpperCase() && existing !== currentCode,
  );
}

export function canSetMajorQuota(quota: number, passedCount: number) {
  return (
    Number.isInteger(quota) &&
    quota >= 1 &&
    quota <= 500 &&
    quota >= passedCount
  );
}

export function canDeactivateMajor(activeCount: number) {
  return activeCount > 1;
}

export function canDeactivateAdmin(activeCount: number) {
  return activeCount > 1;
}

export function hasValidPaymentMethods(methods: readonly string[]) {
  return (
    methods.length > 0 &&
    new Set(methods).size === methods.length &&
    methods.every((method) =>
      (activePaymentMethods as readonly string[]).includes(method),
    )
  );
}
