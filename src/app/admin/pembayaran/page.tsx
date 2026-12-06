import { Suspense } from "react";
import { requireRole } from "@/server/auth/access";
import { getPaymentsPageData } from "@/server/services/payments";
import { PaymentManager } from "./payment-manager";

export default function AdminPembayaranPage() {
  return (
    <Suspense fallback={<PaymentsLoading />}>
      <AdminPaymentsContent />
    </Suspense>
  );
}

async function AdminPaymentsContent() {
  await requireRole("ADMIN");
  const data = await getPaymentsPageData();
  return <PaymentManager data={data} />;
}

function PaymentsLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div>
        <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-3 h-5 w-[32rem] max-w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-16 animate-pulse rounded-card bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="h-36 animate-pulse rounded-card bg-slate-200" key={index} />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-card bg-slate-200" />
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="h-80 animate-pulse rounded-card bg-slate-200" />
        <div className="h-80 animate-pulse rounded-card bg-slate-200" />
      </div>
    </div>
  );
}
