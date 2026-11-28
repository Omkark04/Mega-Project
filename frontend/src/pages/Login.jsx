import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Lock, Mail, MailWarning } from 'lucide-react'
import toast from 'react-hot-toast'
import Input from '@/components/common/Input'
import Button from '@/components/common/Button'
import { useAuth } from '@/hooks/useAuth'
import * as authService from '@/services/auth.service'
import { apiError } from '@/utils/format'

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [unverifiedEmail, setUnverifiedEmail] = useState(null)
  const [resending, setResending] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) })

  const onSubmit = async (values) => {
    setUnverifiedEmail(null)
    try {
      await login(values)
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
    } catch (err) {
      if (err.response?.data?.error?.code === 'EMAIL_NOT_VERIFIED') setUnverifiedEmail(values.email)
      else toast.error(apiError(err, 'Login failed'))
    }
  }

  const resend = async () => {
    setResending(true)
    try {
      await authService.resendVerification(unverifiedEmail)
      toast.success('Verification email sent')
    } catch (err) {
      toast.error(apiError(err))
    } finally { setResending(false) }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
        <p className="text-sm text-slate-500">Sign in to your workspace</p>
      </div>

      {unverifiedEmail && (
        <div className="animate-scale-in rounded-lg border border-amber-300 bg-yellow-100 p-3 text-sm text-yellow-800">
          <div className="flex items-center gap-2 font-medium"><MailWarning size={16} /> Email not verified</div>
          <p className="mt-1">Check your inbox for the verification link.</p>
          <button type="button" onClick={resend} disabled={resending} className="mt-2 font-medium underline disabled:opacity-60">
            {resending ? 'Sending...' : 'Resend verification email'}
          </button>
        </div>
      )}

      <Input label="Email" type="email" icon={Mail} autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register('email')} />
      <Input label="Password" type="password" icon={Lock} autoComplete="current-password" placeholder="Your password" error={errors.password?.message} {...register('password')} />
      <div className="text-right text-sm"><Link to="/forgot-password" className="font-medium text-brand-600 hover:underline">Forgot password?</Link></div>
      <Button type="submit" loading={isSubmitting} className="w-full">Sign in</Button>
      <p className="text-center text-sm text-slate-500">
        New to WorkSync? <Link to="/register" className="font-medium text-brand-600 hover:underline">Create a workspace</Link>
      </p>
    </form>
  )
}
