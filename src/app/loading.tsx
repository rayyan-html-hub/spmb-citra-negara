export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Sedang memuat informasi"
      className="mx-auto min-h-screen w-full max-w-7xl animate-pulse space-y-6 px-4 py-8 sm:px-6"
    >
      <div className="h-14 rounded-xl bg-slate-200" />
      <div className="grid gap-6 py-10 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="h-8 w-48 rounded-full bg-slate-200" />
          <div className="h-16 max-w-xl rounded-xl bg-slate-200" />
          <div className="h-24 max-w-lg rounded-xl bg-slate-200" />
          <div className="h-12 w-48 rounded-xl bg-slate-200" />
        </div>
        <div className="h-72 rounded-2xl bg-slate-200" />
      </div>
      <p className="text-center text-sm text-muted">Sedang memuat informasi…</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="h-40 rounded-2xl bg-slate-200" key={index} />
        ))}
      </div>
    </main>
  );
}
