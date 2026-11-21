"use client";

import { AdminRouteError } from "@/components/layout/admin-route-error";

export default function LaporanError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <AdminRouteError reset={reset} />;
}
