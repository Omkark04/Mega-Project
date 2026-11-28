import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from 'react-router-dom'
import { Briefcase, Lock, Mail, MailCheck, User } from 'lucide-react'
import toast from 'react-hot-toast'
import Input from '@/components/common/Input'
import Button from '@/components/common/Button'
import PasswordStrength from '@/components/common/PasswordStrength'
import * as authService from '@/services/auth.service'
import { apiError } from '@/utils/format'

const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  companyName: z.string().min(2, 'Company name is required'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters')
    .regex(/[A-Z]/, 'Include an uppercase letter')
    .regex(/[a-z]/, 'Include a lowercase letter')
    .regex(/[0-9]/, 'Include a number'),
})

export default function Register() {
  const [result, setResult] = useState(null)
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) })

  const onSubmit = async (values) => {
    try {
      const res = await authService.register(values)
      setResult(res.data)
    } catch (err) {
      toast.error(apiError(err, 'Registration failed'))
    }
  }

  if (result) {
    return (
      <div className="animate-scale-in py-4 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 animate-float items-center justify-center rounded-full bg-green-100 text-green-600"><MailCheck size={26} /></div>
        <h2 className="text-xl font-semibold">{result.emailVerificationRequired ? 'Check your email' : 'Workspace created'}</h2>
        <p className="mt-2 text-sm text-slate-500">
          {result.emailVerificationRequired ? 'We sent a verification link to activate your account.' : 'You can sign in now.'}
        </p>
        <Link to="/login" className="mt-5 inline-block font-medium text-brand-600 hover:underline">Go to sign in</Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Create your workspace</h2>
        <p className="text-sm text-slate-500">Set up your company in under a minute</p>
      </div>
      <Input label="Your name" icon={User} autoComplete="name" error={errors.name?.message} {...register('name')} />
      <Input label="Company name" icon={Briefcase} autoComplete="organization" error={errors.companyName?.message} {...register('companyName')} />
      <Input label="Work email" type="email" icon={Mail} autoComplete="email" error={errors.email?.message} {...register('email')} />
      <div>
        <Input label="Password" type="password" icon={Lock} autoComplete="new-password" error={errors.password?.message} {...register('password')} />
        <PasswordStrength value={watch('password')} />
      </div>
      <Button type="submit" loading={isSubmitting} className="w-full">Create workspace</Button>
      <p className="text-center text-sm text-slate-500">Already have an account? <Link to="/login" className="font-medium text-brand-600 hover:underline">Sign in</Link></p>
    </form>
  )
}
