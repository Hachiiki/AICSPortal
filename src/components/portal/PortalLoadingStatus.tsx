export function PortalLoadingStatus() {
  return (
    <main className="min-h-dvh p-4 sm:p-8" role="status">
      <span className="sr-only">Loading your portal</span>
      <div aria-hidden="true" className="mx-auto max-w-6xl space-y-4 motion-safe:animate-pulse">
        <div className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800" />
        <div className="h-40 rounded-xl bg-slate-100 dark:bg-slate-800" />
      </div>
    </main>
  )
}
