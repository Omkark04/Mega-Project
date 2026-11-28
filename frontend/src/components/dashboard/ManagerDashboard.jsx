import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Calendar, CheckCircle2, Clock, ExternalLink, FolderKanban, Users } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import StatCard from './StatCard'
import Avatar from '@/components/common/Avatar'
import Badge, { priorityTone, statusTone } from '@/components/common/Badge'
import Spinner from '@/components/common/Spinner'
import * as analytics from '@/services/analytics.service'
import { formatDate, isOverdue } from '@/utils/format'

const STATUS_COLORS = ['#94a3b8', '#6366f1', '#f59e0b', '#22c55e']
const PRIORITY_COLORS = { low: '#94a3b8', medium: '#6366f1', high: '#f97316', urgent: '#ef4444' }
const tooltipStyle = { backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '0.75rem', color: 'var(--text)', fontSize: '12px' }

export default function ManagerDashboard() {
  const { data, isLoading } = useQuery({ queryKey: ['analytics', 'manager'], queryFn: analytics.managerOverview })
  if (isLoading) return <Spinner />

  const d = data?.data || {}
  const workload = d.memberWorkload || []
  const deadlines = d.upcomingDeadlines || []
  const projects = d.projects || []

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard index={0} label="My Projects" value={d.totalProjects} icon={FolderKanban} subtitle={`${d.activeProjects || 0} active`} />
        <StatCard index={1} label="Team Members" value={d.teamMembers} icon={Users} iconBg="bg-blue-100 text-blue-700" subtitle="Assigned to your projects" />
        <StatCard index={2} label="Completed Tasks" value={d.completedTasks} icon={CheckCircle2} tone="text-green-600" iconBg="bg-green-100 text-green-700" />
        <StatCard index={3} label="Pending Tasks" value={d.pendingTasks} icon={Clock} iconBg="bg-yellow-100 text-yellow-800" />
        <StatCard index={4} label="Overdue Tasks" value={d.overdueTasks} icon={AlertTriangle} tone="text-red-600" iconBg="bg-red-100 text-red-700" />
      </div>

      {/* Charts row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold">Team Workload</h3>
          <p className="mb-3 text-xs text-slate-500">Completed vs pending tasks per member</p>
          <div className="h-64">
            {workload.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">No members assigned yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workload.slice(0, 8)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#22c55e" />
                  <Bar dataKey="pending" name="Pending" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold">Tasks by Priority</h3>
          <p className="mb-3 text-xs text-slate-500">Urgency across managed projects</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.tasksByPriority || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Tasks" radius={[8, 8, 0, 0]}>
                  {(d.tasksByPriority || []).map((entry, idx) => (
                    <Cell key={idx} fill={PRIORITY_COLORS[entry.priority] || STATUS_COLORS[idx % STATUS_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Managed Projects + Upcoming Deadlines */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Managed Projects</h3>
            <Link to="/projects" className="text-xs font-medium text-brand-600 hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {projects.map((p) => (
              <Link key={p._id} to={`/projects/${p._id}`}
                className="block rounded-xl border border-slate-200 p-3.5 transition hover:border-brand-400/60 hover:bg-slate-50/70">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700">{p.key}</span>
                    <span>{p.name}</span>
                  </div>
                  <Badge tone={statusTone[p.status]}>{p.status?.replace('_', ' ')}</Badge>
                </div>
                <div className="mt-2.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="brand-gradient h-full" style={{ width: `${p.progress || 0}%` }} />
                  </div>
                  <span className="text-xs font-semibold text-brand-600">{p.progress || 0}%</span>
                </div>
              </Link>
            ))}
            {projects.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No projects yet.</p>}
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 font-semibold">Upcoming & Overdue Deadlines</h3>
          <div className="space-y-2.5">
            {deadlines.map((t) => {
              const late = isOverdue(t.dueDate, t.status)
              return (
                <div key={t._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm">
                  <div className="min-w-0">
                    <Link to={`/projects/${t.project?._id}`} className="flex items-center gap-1.5 truncate font-medium hover:text-brand-600">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                        {t.project?.key || 'TSK'}-{t.number}
                      </span>
                      <span className="truncate">{t.title}</span>
                      <ExternalLink size={12} className="shrink-0 text-slate-400" />
                    </Link>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                      <Badge tone={priorityTone[t.priority]}>{t.priority}</Badge>
                      <span className={late ? 'font-semibold text-red-600' : ''}>
                        <Calendar size={11} className="mr-1 inline" />
                        {formatDate(t.dueDate)} {late && '(Overdue)'}
                      </span>
                    </div>
                  </div>
                  <div className="flex -space-x-1.5">
                    {(t.assignees || []).slice(0, 3).map((a) => (
                      <Avatar key={a._id} name={a.name} src={a.profileImage?.url} size={24} />
                    ))}
                  </div>
                </div>
              )
            })}
            {deadlines.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No upcoming deadlines.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
