export default function Spinner({ fullscreen = false }) {
  const spinner = (
    <div className="relative h-10 w-10">
      <div className="absolute inset-0 rounded-full border-4 border-brand-100" />
      <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-brand-600" />
    </div>
  )
  return fullscreen
    ? <div className="flex min-h-screen items-center justify-center bg-slate-50">{spinner}</div>
    : <div className="flex justify-center p-8">{spinner}</div>
}
