export default function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`relative overflow-hidden rounded-md bg-slate-200 ${className}`}><div className="shimmer absolute inset-0" /></div>
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
    </div>
  )
}
