import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FolderKanban,
  Globe,
  HardDrive,
  ListChecks,
  Lock,
  Mail,
  Plus,
  Search,
  Trash2,
  User,
  Users,
} from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Badge from '@/components/common/Badge'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import PageHeader from '@/components/common/PageHeader'
import PasswordStrength from '@/components/common/PasswordStrength'
import Select from '@/components/common/Select'
import { SkeletonRows } from '@/components/common/Skeleton'
import Spinner from '@/components/common/Spinner'
import StatCard from '@/components/dashboard/StatCard'
import { useDebounce } from '@/hooks/useDebounce'
import * as adminService from '@/services/admin.service'
import { ROLE_LABELS } from '@/utils/constants'
import { apiError, formatDate } from '@/utils/format'

const LIMIT = 12
const SIZES = ['1-10', '11-50', '51-200', '201-500', '500+']
const fmtBytes = (b = 0) =>
  b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`

function CreateCompanyModal({ open, onClose, onCreated }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({
    companyName: '',
    industry: '',
    website: '',
    size: '11-50',
    plan: 'pro',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
    adminJobTitle: 'Founder & CEO',
  })

  const create = useMutation({
    mutationFn: () =>
      adminService.createCompany({
        ...form,
        industry: form.industry || undefined,
        website: form.website || undefined,
        size: form.size || undefined,
        adminJobTitle: form.adminJobTitle || undefined,
      }),
    onSuccess: (res) => {
      toast.success(`Workspace "${res.data?.name}" and Company Admin created`)
      qc.invalidateQueries({ queryKey: ['admin'] })
      qc.invalidateQueries({ queryKey: ['analytics', 'platform'] })
      onCreated?.(res.data)
      onClose()
    },
    onError: (e) => toast.error(apiError(e, 'Could not create company')),
  })

  const validPassword =
    form.adminPassword.length >= 8 &&
    /[A-Z]/.test(form.adminPassword) &&
    /[a-z]/.test(form.adminPassword) &&
    /[0-9]/.test(form.adminPassword)

  const canSubmit =
    form.companyName.trim().length >= 2 &&
    form.adminName.trim().length >= 2 &&
    /\S+@\S+\.\S+/.test(form.adminEmail) &&
    validPassword

  return (
    <Modal open={open} onClose={onClose} title="Provision New Company Workspace" maxWidth="max-w-xl">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          create.mutate()
        }}
        className="space-y-4"
      >
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            1. Company Workspace Details
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Company name"
              icon={Building2}
              required
              placeholder="e.g. Apex Digital Pvt Ltd"
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            />
            <Input
              label="Industry"
              placeholder="e.g. Software & SaaS"
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
            />
            <Input
              label="Website (optional)"
              icon={Globe}
              placeholder="https://apexdigital.io"
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Select
                label="Size"
                value={form.size}
                onChange={(e) => setForm({ ...form, size: e.target.value })}
              >
                {SIZES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
              <Select
                label="Plan"
                value={form.plan}
                onChange={(e) => setForm({ ...form, plan: e.target.value })}
              >
                <option value="free">Free</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </Select>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            2. Initial Company Admin Account (Owner)
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Admin full name"
              icon={User}
              required
              placeholder="e.g. Rohan Kulkarni"
              value={form.adminName}
              onChange={(e) => setForm({ ...form, adminName: e.target.value })}
            />
            <Input
              label="Job title"
              icon={Briefcase}
              placeholder="Founder & CEO"
              value={form.adminJobTitle}
              onChange={(e) => setForm({ ...form, adminJobTitle: e.target.value })}
            />
            <Input
              label="Admin work email"
              type="email"
              icon={Mail}
              required
              placeholder="admin@apexdigital.io"
              value={form.adminEmail}
              onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
            />
            <div>
              <Input
                label="Initial password"
                type="password"
                icon={Lock}
                required
                placeholder="Min 8 chars, A-Z, 0-9"
                value={form.adminPassword}
                onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
              />
              <PasswordStrength value={form.adminPassword} />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            This account is created as a verified <strong>Company Admin</strong> and can sign in immediately to invite employees and create projects.
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!canSubmit} loading={create.isPending}>
            <Plus size={16} /> Create Company & Admin
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function CompanyDetailModal({ companyId, onClose }) {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'company', companyId],
    queryFn: () => adminService.getCompany(companyId),
    enabled: !!companyId,
  })
  const c = data?.data

  return (
    <Modal open={!!companyId} onClose={onClose} title={c?.name || 'Workspace Details'} maxWidth="max-w-2xl">
      {isLoading || !c ? (
        <Spinner />
      ) : (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <span>{c.name}</span>
                <code className="rounded bg-white px-2 py-0.5 text-xs text-slate-600">{c.slug}</code>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Owner: {c.owner?.name} ({c.owner?.email}) · Industry: {c.industry || '-'} · Size: {c.size || '-'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="blue">{c.plan}</Badge>
              <Badge tone={c.status === 'active' ? 'green' : 'red'}>{c.status}</Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Employees</div>
              <div className="mt-1 text-xl font-bold">{c.employees?.length || 0}</div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Departments</div>
              <div className="mt-1 text-xl font-bold">{c.departmentCount || 0}</div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Active Projects</div>
              <div className="mt-1 text-xl font-bold">{c.projectsByStatus?.active || 0}</div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <div className="text-xs text-slate-500">R2 Storage</div>
              <div className="mt-1 text-xl font-bold">{fmtBytes(c.storage?.usedBytes)}</div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Workspace Directory ({c.employees?.length || 0})
            </h4>
            <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {(c.employees || []).map((u) => (
                <div key={u._id} className="flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <div className="font-medium">{u.name}</div>
                    <div className="text-xs text-slate-500">{u.email} {u.jobTitle ? `· ${u.jobTitle}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="blue">{ROLE_LABELS[u.role]}</Badge>
                    <Badge tone={u.isActive ? 'green' : 'gray'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

export default function Admin() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [plan, setPlan] = useState('')
  const [page, setPage] = useState(1)
  const [openCreate, setOpenCreate] = useState(false)
  const [inspectId, setInspectId] = useState(null)
  const [confirmToggle, setConfirmToggle] = useState(null) // company
  const [confirmDelete, setConfirmDelete] = useState(null) // company
  const q = useDebounce(search)

  const params = {
    page,
    limit: LIMIT,
    q: q || undefined,
    status: status || undefined,
    plan: plan || undefined,
  }

  const statsQ = useQuery({ queryKey: ['admin', 'stats'], queryFn: adminService.platformStats })
  const companiesQ = useQuery({
    queryKey: ['admin', 'companies', params],
    queryFn: () => adminService.listCompanies(params),
    placeholderData: keepPreviousData,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin'] })
    qc.invalidateQueries({ queryKey: ['analytics', 'platform'] })
  }

  const updateStatus = useMutation({
    mutationFn: ({ id, ...body }) => adminService.setCompanyStatus(id, body),
    onSuccess: (_, vars) => {
      toast.success(vars.status ? `Company ${vars.status === 'suspended' ? 'suspended' : 'reactivated'}` : 'Plan updated')
      setConfirmToggle(null)
      invalidate()
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const removeCompany = useMutation({
    mutationFn: (id) => adminService.deleteCompany(id),
    onSuccess: () => {
      toast.success('Company workspace deleted')
      setConfirmDelete(null)
      invalidate()
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const stats = statsQ.data?.data || {}
  const rows = companiesQ.data?.data || []
  const total = companiesQ.data?.meta?.total || 0
  const pages = Math.max(1, Math.ceil(total / LIMIT))

  return (
    <>
      <PageHeader
        title="Platform Administration"
        subtitle="Manage tenant companies, subscription plans, workspace status and platform usage"
        actions={
          <Button onClick={() => setOpenCreate(true)}>
            <Plus size={16} /> New Company
          </Button>
        }
      />

      {/* Platform KPI Strip */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard index={0} label="Companies" value={stats.totalCompanies} icon={Building2} subtitle={`${stats.activeCompanies || 0} active · ${stats.suspendedCompanies || 0} suspended`} />
        <StatCard index={1} label="Active Users" value={stats.activeUsers} icon={Users} iconBg="bg-blue-100 text-blue-700" subtitle={`${stats.totalUsers || 0} total`} />
        <StatCard index={2} label="Projects" value={stats.totalProjects} icon={FolderKanban} iconBg="bg-green-100 text-green-700" />
        <StatCard index={3} label="Tasks" value={stats.totalTasks} icon={ListChecks} iconBg="bg-yellow-100 text-yellow-800" />
        <StatCard index={4} label="R2 Storage" value={fmtBytes(stats.storageUsedBytes)} icon={HardDrive} />
      </div>

      {/* Filters */}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Input
          icon={Search}
          placeholder="Search company name, slug or industry..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
        />
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </Select>
        <Select value={plan} onChange={(e) => { setPlan(e.target.value); setPage(1) }}>
          <option value="">All plans</option>
          <option value="free">Free</option>
          <option value="pro">Pro</option>
          <option value="enterprise">Enterprise</option>
        </Select>
      </div>

      {companiesQ.isLoading ? (
        <SkeletonRows rows={5} />
      ) : companiesQ.isError ? (
        <EmptyState
          icon={Building2}
          title="Backend server needs a restart to load the new Platform API"
          description={
            apiError(companiesQ.error) +
            ' — Press Ctrl+C in your backend terminal and run "npm run dev" (or "npm run start"), then click Retry.'
          }
          action={<Button onClick={() => invalidate()}>Retry</Button>}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No companies found"
          description="Provision a new tenant workspace or adjust your search filters."
          action={
            <Button onClick={() => setOpenCreate(true)}>
              <Plus size={16} /> Provision First Company
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Usage (Users / Projects / Tasks)</th>
                <th className="px-4 py-3">Storage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((c, i) => {
                const u = c.usage || {}
                const isSuspended = c.status === 'suspended'
                return (
                  <tr
                    key={c._id}
                    style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}
                    className="animate-fade-in-up transition hover:bg-slate-50"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {c.logo?.url ? (
                          <img src={c.logo.url} alt="" className="h-9 w-9 rounded-lg object-cover" />
                        ) : (
                          <div className="brand-gradient flex h-9 w-9 items-center justify-center rounded-lg font-bold text-white">
                            {(c.name || 'W')[0].toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold">{c.name}</div>
                          <div className="text-xs text-slate-500">
                            <code>{c.slug}</code> · Created {formatDate(c.createdAt)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {c.owner ? (
                        <div className="flex items-center gap-2">
                          <Avatar name={c.owner.name} src={c.owner.profileImage?.url} size={26} />
                          <div>
                            <div className="font-medium">{c.owner.name}</div>
                            <div className="text-xs text-slate-500">{c.owner.email}</div>
                          </div>
                        </div>
                      ) : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <Select
                        className="!py-1"
                        value={c.plan || 'free'}
                        onChange={(e) => updateStatus.mutate({ id: c._id, plan: e.target.value })}
                      >
                        <option value="free">Free</option>
                        <option value="pro">Pro</option>
                        <option value="enterprise">Enterprise</option>
                      </Select>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="font-medium">{u.employees || 0}</span> users ·{' '}
                      <span className="font-medium">{u.projects || 0}</span> projects ·{' '}
                      <span className="font-medium">{u.tasks || 0}</span> tasks
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{fmtBytes(c.storage?.usedBytes)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={isSuspended ? 'red' : 'green'}>{c.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setInspectId(c._id)}
                          title="Inspect workspace"
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-brand-600"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          onClick={() => setConfirmToggle(c)}
                          title={isSuspended ? 'Reactivate company' : 'Suspend company'}
                          className={`rounded-lg p-2 transition ${
                            isSuspended
                              ? 'text-green-600 hover:bg-green-100'
                              : 'text-amber-600 hover:bg-yellow-100'
                          }`}
                        >
                          {isSuspended ? <CheckCircle2 size={16} /> : <Ban size={16} />}
                        </button>
                        <button
                          onClick={() => setConfirmDelete(c)}
                          title="Delete company"
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-red-100 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > LIMIT && (
        <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
          <span>{total} companies</span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft size={14} /> Prev
            </Button>
            <span>Page {page} of {pages}</span>
            <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      )}

      {openCreate && (
        <CreateCompanyModal
          open
          onClose={() => setOpenCreate(false)}
          onCreated={(c) => setInspectId(c?._id)}
        />
      )}

      <CompanyDetailModal companyId={inspectId} onClose={() => setInspectId(null)} />

      <ConfirmDialog
        open={!!confirmToggle}
        onClose={() => setConfirmToggle(null)}
        danger={confirmToggle?.status === 'active'}
        loading={updateStatus.isPending}
        title={confirmToggle?.status === 'active' ? 'Suspend company workspace?' : 'Reactivate company workspace?'}
        confirmLabel={confirmToggle?.status === 'active' ? 'Suspend workspace' : 'Reactivate workspace'}
        message={
          confirmToggle?.status === 'active'
            ? `All users in "${confirmToggle?.name}" will immediately have their sessions revoked and be blocked from signing in until reactivated.`
            : `Users in "${confirmToggle?.name}" will be able to sign in and access their workspace again.`
        }
        onConfirm={() =>
          updateStatus.mutate({
            id: confirmToggle._id,
            status: confirmToggle.status === 'active' ? 'suspended' : 'active',
          })
        }
      />

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        danger
        loading={removeCompany.isPending}
        title="Delete company workspace?"
        confirmLabel="Delete company"
        message={`"${confirmDelete?.name}" will be soft-deleted and all employee accounts deactivated immediately.`}
        onConfirm={() => removeCompany.mutate(confirmDelete._id)}
      />
    </>
  )
}
