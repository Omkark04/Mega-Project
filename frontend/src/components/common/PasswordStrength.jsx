const LEVELS = [
  { label: 'Weak', color: 'bg-red-500' },
  { label: 'Fair', color: 'bg-orange-500' },
  { label: 'Good', color: 'bg-yellow-500' },
  { label: 'Strong', color: 'bg-green-500' },
]

export function scorePassword(v = '') {
  let s = 0
  if (v.length >= 8) s += 1
  if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s += 1
  if (/[0-9]/.test(v)) s += 1
  if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) s += 1
  return s
}

export default function PasswordStrength({ value }) {
  if (!value) return null
  const score = scorePassword(value)
  const level = LEVELS[Math.max(0, score - 1)]
  return (
    <div className="mt-2 animate-fade-in">
      <div className="flex gap-1">
        {LEVELS.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${i < score ? level.color : 'bg-slate-200'}`} />
        ))}
      </div>
      <div className="mt-1 text-xs text-slate-500">Strength: {score ? level.label : 'Too short'}</div>
    </div>
  )
}
