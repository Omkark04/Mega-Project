export default function StatCard({ label, value, subtitle, icon: Icon, tone = 'text-slate-900', iconBg = 'bg-brand-50 text-brand-600', index = 0 }) {
  return (
    <div
      style={{ animationDelay: `${index * 45}ms` }}
      className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand-600/5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
          <div className={`mt-1.5 text-3xl font-bold tracking-tight ${tone}`}>{value ?? 0}</div>
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
            <Icon size={20} />
          </div>
        )}
      </div>
      {subtitle && <div className="mt-2 text-xs text-slate-500">{subtitle}</div>}
    </div>
  )
}
