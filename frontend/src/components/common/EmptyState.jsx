export default function EmptyState({ title, description, action, icon: Icon }) {
  return (
    <div className="animate-fade-in-up rounded-2xl border border-dashed border-slate-300 p-10 text-center">
      {Icon && (
        <div className="mx-auto mb-3 flex h-12 w-12 animate-float items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Icon size={22} />
        </div>
      )}
      <h3 className="font-medium text-slate-700">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
