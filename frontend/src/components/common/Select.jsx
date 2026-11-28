import { forwardRef } from 'react'
import clsx from 'clsx'

const Select = forwardRef(function Select({ label, error, className, children, ...props }, ref) {
  return (
    <label className="block text-sm">
      {label && <span className="mb-1.5 block font-medium text-slate-700">{label}</span>}
      <select
        ref={ref}
        className={clsx(
          'w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition',
          'focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 disabled:opacity-60',
          error ? 'border-red-400' : 'border-slate-300', className,
        )}
        {...props}
      >
        {children}
      </select>
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  )
})
export default Select
