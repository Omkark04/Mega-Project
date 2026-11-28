import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Lock } from 'lucide-react'
import toast from 'react-hot-toast'
import Input from '@/components/common/Input'
import Button from '@/components/common/Button'
import PasswordStrength, { scorePassword } from '@/components/common/PasswordStrength'
import * as authService from '@/services/auth.service'
import { apiError } from '@/utils/format'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)

  const mismatch = confirm && confirm !== password
  const valid = scorePassword(password) >= 3 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && password === confirm

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await authService.resetPassword({ token: params.get('token'), password })
      toast.success('Password updated. Please sign in.')
      navigate('/login')
    } catch (err) {
      toast.error(apiError(err))
    } finally { setLoading(false) }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Set a new password</h2>
        <p className="text-sm text-slate-500">Use at least 8 characters with upper, lower case and a number.</p>
      </div>
      <div>
        <Input label="New password" type="password" icon={Lock} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <PasswordStrength value={password} />
      </div>
      <Input label="Confirm password" type="password" icon={Lock} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={mismatch ? 'Passwords do not match' : undefined} />
      <Button type="submit" loading={loading} disabled={!valid} className="w-full">Update password</Button>
      <Link to="/login" className="block text-center text-sm text-slate-500 hover:text-slate-800">Back to sign in</Link>
    </form>
  )
}
