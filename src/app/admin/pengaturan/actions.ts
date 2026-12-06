"use server";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/server/auth/access";
import { LANDING_CACHE_TAG } from "@/server/services/landing";
import { feeSettingsSchema } from "@/server/services/payment-rules";
import {
  activateWave,
  addWave,
  changeAdminPassword,
  inviteAdmin,
  resendAdminInvitation,
  saveFeeSettings,
  saveMajor,
  saveProfile,
  saveWaveSchedule,
  setAdminActive,
  setMajorActive,
  SettingsRuleError,
  updateAdmin,
} from "@/server/services/settings";
import {
  adminIdSchema,
  adminInviteSchema,
  adminStatusSchema,
  adminUpdateSchema,
  majorSchema,
  passwordChangeSchema,
  profileSchema,
  waveScheduleSchema,
} from "@/server/services/settings-rules";

export type SettingsActionResult =
  | { success: true; message: string; temporaryPassword?: string }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string>;
    };

const majorStatusSchema = z.object({
  majorId: z.string().min(1),
  isActive: z.boolean(),
});
const waveIdSchema = z.object({ waveId: z.string().min(1) });
const newWaveSchema = z
  .object({
    startsAt: z.iso.date("Tanggal mulai harus valid."),
    endsAt: z.iso.date("Tanggal tutup harus valid."),
  })
  .refine((value) => value.endsAt > value.startsAt, {
    message: "Tanggal tutup pendaftaran harus setelah tanggal mulai.",
    path: ["endsAt"],
  });

function revalidateSettings() {
  revalidatePath("/admin/pengaturan");
  revalidateTag(LANDING_CACHE_TAG, "max");
  updateTag(LANDING_CACHE_TAG);
}

function invalidInput(error: z.ZodError): SettingsActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0]?.toString() ?? "_form";
    fieldErrors[field] ??= issue.message;
  }
  return {
    success: false,
    message: error.issues[0]?.message ?? "Data pengaturan tidak valid.",
    fieldErrors,
  };
}

function actionFailure(error: unknown): SettingsActionResult {
  if (error instanceof SettingsRuleError) {
    return {
      success: false,
      message: error.message,
      fieldErrors: error.field ? { [error.field]: error.message } : undefined,
    };
  }
  if (error instanceof Error && "code" in error && error.code === "P2002") {
    return {
      success: false,
      message: "Data sudah digunakan oleh akun atau jurusan lain.",
    };
  }
  if (error instanceof Error && "code" in error && error.code === "P2034") {
    return {
      success: false,
      message: "Data berubah bersamaan. Muat ulang halaman, lalu coba lagi.",
    };
  }
  throw error;
}

export async function saveMajorSettings(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = majorSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await saveMajor(access.user.id, parsed.data);
    revalidateSettings();
    return {
      success: true,
      message: parsed.data.id
        ? `Jurusan ${parsed.data.code} berhasil diperbarui.`
        : `Jurusan ${parsed.data.code} berhasil ditambahkan.`,
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function setMajorStatus(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = majorStatusSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await setMajorActive(
      access.user.id,
      parsed.data.majorId,
      parsed.data.isActive,
    );
    revalidateSettings();
    return {
      success: true,
      message: parsed.data.isActive
        ? "Jurusan diaktifkan dan akan tampil pada landing page."
        : "Jurusan dinonaktifkan. Data pendaftar lama tetap tersimpan.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function saveScheduleSettings(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = waveScheduleSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await saveWaveSchedule(access.user.id, parsed.data);
    revalidateSettings();
    return { success: true, message: "Jadwal gelombang berhasil disimpan." };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function addScheduleWave(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = newWaveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await addWave(access.user.id, parsed.data);
    revalidateSettings();
    return {
      success: true,
      message: "Gelombang baru berhasil ditambahkan sebagai jadwal mendatang.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function setActiveWave(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = waveIdSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await activateWave(access.user.id, parsed.data.waveId);
    revalidateSettings();
    return { success: true, message: "Gelombang aktif berhasil diperbarui." };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function savePaymentSettings(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = feeSettingsSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await saveFeeSettings(access.user.id, parsed.data);
    revalidateSettings();
    revalidatePath("/admin/pembayaran");
    revalidatePath("/siswa/pembayaran");
    return {
      success: true,
      message:
        "Pengaturan biaya dan metode pembayaran berhasil disimpan untuk tagihan baru.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function saveSchoolProfile(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await saveProfile(access.user.id, parsed.data);
    revalidateSettings();
    return {
      success: true,
      message: "Profil sekolah berhasil diperbarui pada landing page.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function inviteCommitteeMember(input: unknown) {
  const access = await requireRole("ADMIN");
  const parsed = adminInviteSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const created = await inviteAdmin(access.user.id, parsed.data);
    revalidateSettings();
    return {
      success: true as const,
      message: `Undangan untuk ${created.email} berhasil dibuat. Simpan password sementara berikut.`,
      temporaryPassword: created.temporaryPassword,
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function editCommitteeMember(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = adminUpdateSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await updateAdmin(access.user.id, parsed.data);
    revalidateSettings();
    return {
      success: true,
      message: "Data dan label jabatan panitia berhasil diperbarui.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function setCommitteeMemberStatus(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN");
  const parsed = adminStatusSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await setAdminActive(access.user.id, parsed.data);
    revalidateSettings();
    return {
      success: true,
      message: parsed.data.isActive
        ? "Akun panitia diaktifkan."
        : "Akun panitia dinonaktifkan.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function resendCommitteeInvitation(input: unknown) {
  const access = await requireRole("ADMIN");
  const parsed = adminIdSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const resent = await resendAdminInvitation(
      access.user.id,
      parsed.data.userId,
    );
    revalidateSettings();
    return {
      success: true as const,
      message: `Password sementara baru untuk ${resent.email} hanya ditampilkan kali ini.`,
      temporaryPassword: resent.temporaryPassword,
    };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function changeFirstAdminPassword(
  input: unknown,
): Promise<SettingsActionResult> {
  const access = await requireRole("ADMIN", { allowPasswordChange: true });
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  if (!access.user.forcePasswordChange) {
    return {
      success: false,
      message: "Penggantian password wajib sudah tidak berlaku.",
    };
  }
  try {
    await changeAdminPassword(
      access.user.id,
      access.session.session.id,
      parsed.data.password,
    );
    revalidatePath("/admin/ganti-sandi");
    return {
      success: true,
      message: "Password berhasil diganti. Anda dapat masuk ke portal admin.",
    };
  } catch (error) {
    return actionFailure(error);
  }
}
