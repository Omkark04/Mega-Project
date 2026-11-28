import { initials } from '@/utils/format'

export default function Avatar({ name, src, size = 32 }) {
  const style = { width: size, height: size }
  return src
    ? <img src={src} alt={name} style={style} className="rounded-full object-cover" />
    : <div style={style} className="flex items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{initials(name)}</div>
}
