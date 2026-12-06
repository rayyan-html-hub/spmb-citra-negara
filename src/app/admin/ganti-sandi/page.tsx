import { redirect } from "next/navigation";
import { AdminAuthLayout } from "@/components/admin-auth/admin-auth-layout";
import { FirstAdminPasswordForm } from "@/app/admin/pengaturan/settings-manager";
import { requireRole } from "@/server/auth/access";

export default async function GantiSandiAdminPage() {
  const access = await requireRole("ADMIN", { allowPasswordChange: true });
  if (!access.user.forcePasswordChange) redirect("/admin/dashboard");

  return (
    <AdminAuthLayout>
      <FirstAdminPasswordForm />
    </AdminAuthLayout>
  );
}
