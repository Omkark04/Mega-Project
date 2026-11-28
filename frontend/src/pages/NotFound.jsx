import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <h1 className="text-4xl font-bold">404</h1>
      <p className="mt-2 text-slate-500">Page not found.</p>
      <Link to="/dashboard" className="mt-4 text-brand-600">Go home</Link>
    </div>
  )
}
