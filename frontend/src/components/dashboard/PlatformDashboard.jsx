import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Building2, ExternalLink, FolderKanban, HardDrive, ListChecks, Shield, TrendingUp, Users } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import StatCard from './StatCard'
import Badge from '@/components/common/Badge'
import Spinner from '@/components/common/Spinner'
import * as adminService from '@/services/admin.service'
import { formatDate } from '@/utils/format'

const COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444']
const tooltipStyle = {
  backgroundColor: 'var(--surface)',
  borderColor: 'var(--border)',
  borderRadius: '0.75rem',
  color: 'var(--text)',
  fontSize: '12px',
}

const fmtStorage = (b = 0) =>
  b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`

export default function PlatformDashboard() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'stats'], queryFn: adminService.platformStats })
  if (isLoading) return <Spinner />
  const d = data?.data || {}

  return (
    <div className="space-y-6">
      {/* 5 Platform KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          index={0}
          label="Tenant Companies"
          value={d.totalCompanies}
          icon={Building2}
          subtitle={`${d.activeCompanies || 0} active · ${d.suspendedCompanies || 0} suspended`}
        />
        <StatCard
          index={1}
          label="Platform Users"
          value={d.activeUsers}
          icon={Users}
          iconBg="bg-blue-100 text-blue-700"
          subtitle={`${d.totalUsers || 0} total accounts`}
        />
        <StatCard
          index={2}
          label="Total Projects"
          value={d.totalProjects}
          icon={FolderKanban}
          iconBg="bg-green-100 text-green-700"
          subtitle="Across all workspaces"
        />
        <StatCard
          index={3}
          label="Total Tasks"
          value={d.totalTasks}
          icon={ListChecks}
          iconBg="bg-yellow-100 text-yellow-800"
          subtitle="Tracked platform-wide"
        />
        <StatCard
          index={4}
          label="R2 Storage Used"
          value={fmtStorage(d.storageUsedBytes)}
          icon={HardDrive}
          subtitle="Cloudflare R2 buckets"
        />
      </div>

      {/* Row 1: Platform Growth Trend + Companies by Plan */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Monthly Tenant & User Growth</h3>
              <p className="text-xs text-slate-500">New company workspaces and user registrations over 6 months</p>
            </div>
            <TrendingUp size={18} className="text-brand-600" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.monthlyGrowth || []}>
                <defs>
                  <linearGradient id="usersGrowthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="compGrowthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area type="monotone" dataKey="newUsers" name="New Users" stroke="#6366f1" strokeWidth={2} fill="url(#usersGrowthGrad)" />
                <Area type="monotone" dataKey="newCompanies" name="New Companies" stroke="#22c55e" strokeWidth={2} fill="url(#compGrowthGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3">
            <h3 className="font-semibold">Workspaces by Subscription Plan</h3>
            <p className="text-xs text-slate-500">Free vs Pro vs Enterprise tier distribution</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={d.companiesByPlan || []} dataKey="count" nameKey="label" innerRadius={52} outerRadius={85} paddingAngle={3} label>
                  {(d.companiesByPlan || []).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Users by Role + Recent Companies */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h3 className="font-semibold">Users by Role</h3>
          <p className="mb-3 text-xs text-slate-500">RBAC role distribution across all tenants</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.usersByRole || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Users" radius={[8, 8, 0, 0]}>
                  {(d.usersByRole || []).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 font-semibold">
                <Shield size={17} className="text-brand-600" /> Recently Onboarded Companies
              </h3>
              <p className="text-xs text-slate-500">Quick overview of latest workspaces</p>
            </div>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-700"
            >
              Manage all companies <ExternalLink size={12} />
            </Link>
          </div>

          <div className="divide-y divide-slate-200">
            {(d.recentCompanies || []).map((c) => (
              <div key={c._id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="truncate">{c.name}</span>
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">{c.slug}</code>
                  </div>
                  <div className="text-xs text-slate-500">
                    Owner: {c.owner?.name || '-'} ({c.owner?.email || '-'}) · Created {formatDate(c.createdAt)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone="blue">{c.plan || 'free'}</Badge>
                  <Badge tone={c.status === 'active' ? 'green' : 'red'}>{c.status}</Badge>
                </div>
              </div>
            ))}
            {(d.recentCompanies || []).length === 0 && (
              <p className="py-8 text-center text-xs text-slate-400">No tenant workspaces registered yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
