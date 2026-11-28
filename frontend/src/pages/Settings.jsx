import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Briefcase, Building2, Globe, HardDrive, Lock, LogOut, Moon, Phone, Shield, Sun, Upload, User } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Badge from '@/components/common/Badge'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import Input from '@/components/common/Input'
import PageHeader from '@/components/common/PageHeader'
import PasswordStrength from '@/components/common/PasswordStrength'
import Select from '@/components/common/Select'
import Tabs from '@/components/common/Tabs'
import { useAuth } from '@/hooks/useAuth'
import { usePermission } from '@/hooks/usePermission'
import { useTheme } from '@/hooks/useTheme'
import * as authService from '@/services/auth.service'
import * as companyService from '@/services/company.service'
import { setAccessToken } from '@/services/api'
import { ROLE_LABELS } from '@/utils/constants'
import { apiError } from '@/utils/format'

const TIMEZONES = ['UTC', 'Asia/Kolkata', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Tokyo', 'Australia/Sydney']
const SIZES = ['1-10', '11-50', '51-200', '201-500', '500+']

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  jobTitle: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  timezone: z.string().trim().max(60).optional(),
})

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'At least 8 characters')
    .regex(/[A-Z]/, 'Include an uppercase letter')
    .regex(/[a-z]/, 'Include a lowercase letter')
    .regex(/[0-9]/, 'Include a number'),
  confirmPassword: z.string(),
}).refine((d) => d.newPassword === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })

const workspaceSchema = z.object({
  name: z.string().trim().min(2, 'Company name is required').max(120),
  industry: z.string().trim().max(80).optional(),
  website: z.string().trim().max(200).refine((v) => !v || /^https?:\/\//i.test(v), 'Must start with http:// or https://').optional(),
  size: z.string().optional(),
  timezone: z.string().optional(),
  employeeCanEditTasks: z.boolean().optional(),
})

function ProfileTab() {
  const { user, refreshProfile } = useAuth()
  const { theme, toggle } = useTheme()
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name || '', jobTitle: user.jobTitle || '', phone: user.phone || '', timezone: user.timezone || 'UTC' },
  })

  const onSubmit = async (values) => {
    try {
      await authService.updateMe(values)
      await refreshProfile()
      toast.success('Profile updated')
    } catch (e) {
      toast.error(apiError(e))
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-4 pb-2">
            <Avatar name={user.name} src={user.profileImage?.url} size={56} />
            <div>
              <div className="text-lg font-semibold">{user.name}</div>
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                <span>{user.email}</span>
                <Badge tone="blue">{ROLE_LABELS[user.role]}</Badge>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Full name" icon={User} error={errors.name?.message} {...register('name')} />
            <Input label="Job title" icon={Briefcase} placeholder="e.g. Senior Frontend Engineer" error={errors.jobTitle?.message} {...register('jobTitle')} />
            <Input label="Phone" icon={Phone} placeholder="+91 98765 43210" error={errors.phone?.message} {...register('phone')} />
            <Select label="Timezone" error={errors.timezone?.message} {...register('timezone')}>
              {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </Select>
          </div>
          <div className="flex justify-end pt-2">
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>Save changes</Button>
          </div>
        </form>
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-semibold">Appearance</h3>
          <p className="mt-1 text-sm text-slate-500">Light theme is default. Switch anytime.</p>
          <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              {theme === 'dark' ? <Moon size={18} className="text-brand-500" /> : <Sun size={18} className="text-amber-500" />}
              <span>{theme === 'dark' ? 'Dark theme' : 'Light theme'}</span>
            </div>
            <Button variant="secondary" size="sm" onClick={toggle}>
              Switch to {theme === 'dark' ? 'Light' : 'Dark'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function SecurityTab() {
  const { logout, refreshProfile } = useAuth()
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false)
  const [loggingOutAll, setLoggingOutAll] = useState(false)
  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const onSubmit = async ({ currentPassword, newPassword }) => {
    try {
      const res = await authService.changePassword({ currentPassword, newPassword })
      if (res.data?.accessToken) setAccessToken(res.data.accessToken)
      await refreshProfile()
      reset()
      toast.success('Password changed. Other sessions were signed out.')
    } catch (e) {
      toast.error(apiError(e))
    }
  }

  const handleLogoutAll = async () => {
    setLoggingOutAll(true)
    try {
      await authService.logoutAll()
      toast.success('Signed out of all devices')
      await logout()
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setLoggingOutAll(false)
      setConfirmLogoutAll(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2">
        <div>
          <h3 className="text-lg font-semibold">Change password</h3>
          <p className="text-sm text-slate-500">Changing your password immediately signs out all other active sessions.</p>
        </div>
        <Input label="Current password" type="password" icon={Lock} autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
        <div>
          <Input label="New password" type="password" icon={Lock} autoComplete="new-password" error={errors.newPassword?.message} {...register('newPassword')} />
          <PasswordStrength value={watch('newPassword')} />
        </div>
        <Input label="Confirm new password" type="password" icon={Lock} autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <div className="flex justify-end pt-2">
          <Button type="submit" loading={isSubmitting}>Update password</Button>
        </div>
      </form>

      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 font-semibold"><Shield size={18} className="text-brand-600" /> Active sessions</div>
          <p className="mt-1 text-sm text-slate-500">Sign out from every browser and device where your account is currently logged in.</p>
          <Button variant="danger" size="sm" className="mt-4 w-full" onClick={() => setConfirmLogoutAll(true)}>
            <LogOut size={15} /> Sign out all devices
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogoutAll} onClose={() => setConfirmLogoutAll(false)} danger confirmLabel="Sign out everywhere" loading={loggingOutAll}
        title="Sign out of all devices?" onConfirm={handleLogoutAll}
        message="All active sessions (including this browser) will be revoked immediately and you will need to sign in again."
      />
    </div>
  )
}

function WorkspaceTab() {
  const qc = useQueryClient()
  const { company, setCompany, refreshProfile } = useAuth()
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)

  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(workspaceSchema),
    defaultValues: {
      name: company?.name || '',
      industry: company?.industry || '',
      website: company?.website || '',
      size: company?.size || '',
      timezone: company?.timezone || 'UTC',
      employeeCanEditTasks: !!company?.settings?.employeeCanEditTasks,
    },
  })

  const update = useMutation({
    mutationFn: ({ employeeCanEditTasks, ...rest }) =>
      companyService.updateCompany({ ...rest, settings: { employeeCanEditTasks } }),
    onSuccess: (res) => {
      setCompany(res.data)
      qc.invalidateQueries({ queryKey: ['company-activity'] })
      toast.success('Workspace updated')
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const onLogoChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    setProgress(0)
    try {
      const res = await companyService.uploadLogo(file, setProgress)
      setCompany(res.data)
      await refreshProfile()
      toast.success('Workspace logo updated')
    } catch (err) {
      toast.error(apiError(err, 'Could not upload logo'))
    } finally {
      setUploading(false)
    }
  }

  const used = company?.storage?.usedBytes || 0
  const quota = company?.storage?.quotaBytes || 5 * 1024 * 1024 * 1024
  const pct = Math.min(100, Math.round((used / quota) * 100))
  const fmtBytes = (b) => (b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`)

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form onSubmit={handleSubmit((v) => update.mutate(v))} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2">
        <div>
          <h3 className="text-lg font-semibold">Workspace details</h3>
          <p className="text-sm text-slate-500">Slug: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{company?.slug}</code></p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Company name" icon={Building2} error={errors.name?.message} {...register('name')} />
          <Input label="Industry" placeholder="e.g. Software & SaaS" error={errors.industry?.message} {...register('industry')} />
          <Input label="Website" icon={Globe} placeholder="https://acme.com" error={errors.website?.message} {...register('website')} />
          <Select label="Company size" error={errors.size?.message} {...register('size')}>
            <option value="">Select size</option>
            {SIZES.map((s) => <option key={s} value={s}>{s} employees</option>)}
          </Select>
          <Select label="Default timezone" error={errors.timezone?.message} {...register('timezone')}>
            {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
          </Select>
        </div>

        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" {...register('employeeCanEditTasks')} />
          <div>
            <div className="font-medium">Allow employees to edit task fields</div>
            <div className="text-xs text-slate-500">When off, employees can only move tasks across columns, complete subtasks and comment.</div>
          </div>
        </label>

        <div className="flex justify-end pt-2">
          <Button type="submit" loading={isSubmitting || update.isPending} disabled={!isDirty}>Save workspace</Button>
        </div>
      </form>

      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-semibold">Company logo</h3>
          <p className="mt-1 text-xs text-slate-500">PNG, JPG or WebP up to 2 MB (stored in Cloudflare R2).</p>
          <div className="mt-4 flex items-center gap-4">
            {company?.logo?.url
              ? <img src={company.logo.url} alt="" className="h-14 w-14 rounded-xl border border-slate-200 object-cover" />
              : <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-xl text-xl font-bold text-white">{(company?.name || 'W')[0].toUpperCase()}</div>}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50">
              <Upload size={14} /> {uploading ? `Uploading ${progress}%` : 'Upload logo'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploading} onChange={onLogoChange} />
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-semibold"><HardDrive size={16} className="text-brand-600" /> Storage</span>
            <Badge tone="blue">{company?.plan || 'free'} plan</Badge>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand-600 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-500">
            <span>{fmtBytes(used)} used</span>
            <span>{(quota / (1024 * 1024 * 1024)).toFixed(0)} GB quota</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Settings() {
  const can = usePermission()
  const tabs = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'security', label: 'Security', icon: Lock },
    ...(can('workspace:manage') ? [{ id: 'workspace', label: 'Workspace', icon: Building2 }] : []),
  ]
  const [tab, setTab] = useState('profile')

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your profile, security and workspace preferences" />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div key={tab} className="animate-fade-in-up">
        {tab === 'profile' && <ProfileTab />}
        {tab === 'security' && <SecurityTab />}
        {tab === 'workspace' && <WorkspaceTab />}
      </div>
    </>
  )
}
