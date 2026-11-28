export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex animate-fade-in-up flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}
