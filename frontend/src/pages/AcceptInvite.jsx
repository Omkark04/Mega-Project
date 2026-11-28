import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Lock, User, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import Input from '@/components/common/Input'
import Button from '@/components/common/Button'
import Spinner from '@/components/common/Spinner'
import Badge from '@/components/common/Badge'
import PasswordStrength from '@/components/common/PasswordStrength'
import * as authService from '@/services/auth.service'
import { apiError } from '@/utils/format'
import { ROLE_LABELS } from '@/utils/constants'

export default function AcceptInvite() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const navigate = useNavigate()
  const [invite, setInvite] = useState(null)
  const [error, setError] = useState(!token)
  const [form, setForm] = useState({ name: '', password: '' })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!token) return
    authService.getInvite(token).then((r) => {
      setInvite(r.data)
      if (r.data?.name) setForm((f) => ({ ...f, name: f.name || r.data.name }))
    }).catch(() => setError(true))
  }, [token])

  const strong = form.password.length >= 8 && /[A-Z]/.test(form.password) && /[a-z]/.test(form.password) && /[0-9]/.test(form.password)

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await authService.acceptInvite({ token, ...form })
      toast.success('Account created. Please sign in.')
      navigate('/login')
    } catch (err) {
      toast.error(apiError(err))
    } finally { setLoading(false) }
  }

  if (error) {
    return (
      <div className="animate-scale-in py-4 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600"><XCircle size={28} /></div>
        <h2 className="text-xl font-semibold">Invitation unavailable</h2>
        <p className="mt-2 text-sm text-slate-500">This invitation is invalid, expired or has already been used. Ask your admin for a new one.</p>
        <Link to="/login" className="mt-5 inline-block font-medium text-brand-600 hover:underline">Go to sign in</Link>
      </div>
    )
  }
  if (!invite) return <Spinner />
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Join {invite.companyName}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">{invite.email} <Badge tone="blue">{ROLE_LABELS[invite.role]}</Badge></p>
      </div>
      <Input label="Full name" icon={User} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <div>
        <Input label="Create password" type="password" icon={Lock} autoComplete="new-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <PasswordStrength value={form.password} />
      </div>
      <Button type="submit" loading={loading} disabled={!strong || form.name.trim().length < 2} className="w-full">Accept invitation</Button>
    </form>
  )
}
