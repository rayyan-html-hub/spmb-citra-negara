export default function LoadingLaporan() {
  return (
    <div aria-busy="true" className="space-y-6 p-1">
      <div>
        <div className="h-9 w-80 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-3 h-5 w-[36rem] max-w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-20 animate-pulse rounded-card bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="h-36 animate-pulse rounded-card bg-slate-200" key={index} />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="h-80 animate-pulse rounded-card bg-slate-200" />
        <div className="h-80 animate-pulse rounded-card bg-slate-200" />
      </div>
      <div className="h-72 animate-pulse rounded-card bg-slate-200" />
    </div>
  );
}
