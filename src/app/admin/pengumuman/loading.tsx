export default function LoadingPengumuman() {
  return (
    <div aria-busy="true" className="space-y-6 p-1">
      <div>
        <div className="h-9 w-72 animate-pulse rounded-lg bg-slate-200" />
        <div className="mt-3 h-5 w-[32rem] max-w-full animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-[34rem] animate-pulse rounded-card bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="h-36 animate-pulse rounded-card bg-slate-200" key={index} />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-card bg-slate-200" />
    </div>
  );
}
