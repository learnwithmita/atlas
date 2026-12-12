/**
 * Instant loading skeleton for every admin page. Because the admin pages are
 * force-dynamic and re-run their Supabase queries on each visit, this gives an
 * immediate visual response on navigation instead of a frozen page while the
 * data loads.
 */
export default function AdminLoading() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 py-8 animate-pulse">
      <div className="mb-8">
        <div className="h-4 w-20 rounded bg-surface-2" />
        <div className="mt-2 h-8 w-56 rounded-[10px] bg-surface-2" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 rounded-[16px] bg-surface-2" />
        ))}
      </div>
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-20 rounded-[16px] bg-surface-2" />
        ))}
      </div>
    </div>
  );
}
