export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-6">
      <div className="animate-pulse space-y-6">
        <div className="h-3 w-32 rounded bg-line/80" />
        <div className="h-10 w-64 max-w-full rounded bg-line/80" />
        <div className="h-4 w-80 max-w-full rounded bg-line/60" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="surface-card h-36 p-5">
              <div className="h-4 w-20 rounded bg-line/70" />
              <div className="mt-6 h-2 w-full rounded bg-line/50" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
