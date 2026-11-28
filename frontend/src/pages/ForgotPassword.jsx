import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Mail, MailCheck } from 'lucide-react'
import Input from '@/components/common/Input'
import Button from '@/components/common/Button'
import * as authService from '@/services/auth.service'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try { await authService.forgotPassword(email) } catch { /* generic response either way */ } finally { setLoading(false); setSent(true) }
  }

  if (sent) {
    return (
      <div className="animate-scale-in py-4 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 animate-float items-center justify-center rounded-full bg-brand-50 text-brand-600"><MailCheck size={26} /></div>
        <h2 className="text-xl font-semibold">Check your email</h2>
        <p className="mt-2 text-sm text-slate-500">If an account exists for {email}, a reset link is on its way. It is valid for 30 minutes.</p>
        <Link to="/login" className="mt-5 inline-block font-medium text-brand-600 hover:underline">Back to sign in</Link>
      </div>
    )
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Forgot password?</h2>
        <p className="text-sm text-slate-500">Enter your email and we will send a reset link.</p>
      </div>
      <Input label="Email" type="email" icon={Mail} required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" loading={loading} className="w-full">Send reset link</Button>
      <Link to="/login" className="flex items-center justify-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={14} /> Back to sign in</Link>
    </form>
  )
}
