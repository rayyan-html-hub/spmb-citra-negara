export default function PengaturanLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div>
        <div className="h-9 w-72 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-3 h-5 w-[32rem] max-w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-14 animate-pulse rounded-card bg-slate-200" />
      <div className="h-80 animate-pulse rounded-card bg-slate-200" />
    </div>
  );
}
