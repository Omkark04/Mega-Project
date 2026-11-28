import { forwardRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import clsx from 'clsx'

const Input = forwardRef(function Input({ label, error, hint, icon: Icon, type = 'text', className, ...props }, ref) {
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <label className="block text-sm">
      {label && <span className="mb-1.5 block font-medium text-slate-700">{label}</span>}
      <div className="group relative">
        {Icon && <Icon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-brand-500" />}
        <input
          ref={ref}
          type={isPassword && show ? 'text' : type}
          className={clsx(
            'w-full rounded-lg border bg-white py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400',
            'focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 disabled:opacity-60',
            Icon ? 'pl-9' : 'pl-3', isPassword ? 'pr-10' : 'pr-3',
            error ? 'border-red-400' : 'border-slate-300', className,
          )}
          {...props}
        />
        {isPassword && (
          <button type="button" tabIndex={-1} onClick={() => setShow((s) => !s)} aria-label="Toggle password visibility"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600">
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block animate-fade-in text-xs text-red-600">{error}</span>}
    </label>
  )
})
export default Input
