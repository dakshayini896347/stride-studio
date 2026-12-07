export function ProductCardSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="flex flex-col overflow-hidden rounded-xl border border-surface-border bg-surface animate-pulse"
        >
          <div className="aspect-square bg-surface-subtle" />
          <div className="flex flex-1 flex-col p-4 space-y-2.5">
            <div className="h-3 w-16 rounded bg-surface-alt" />
            <div className="h-4 w-5/6 rounded bg-surface-alt" />
            <div className="h-4 w-2/3 rounded bg-surface-alt" />
            <div className="h-4 w-24 rounded bg-surface-alt pt-1" />
            <div className="mt-auto pt-3 flex gap-2">
              <div className="h-8 flex-1 rounded-lg bg-surface-alt" />
              <div className="h-8 w-9 rounded-lg bg-surface-alt" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
