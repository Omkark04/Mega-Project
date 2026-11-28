import { Link } from 'react-router-dom'

export default function Forbidden() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-3xl font-bold">403</h1>
      <p className="mt-2 text-slate-500">You do not have access to this page.</p>
      <Link to="/dashboard" className="mt-4 inline-block text-brand-600">Back to dashboard</Link>
    </div>
  )
}
