import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Bell, Calendar, CheckCircle2, Clock, ExternalLink, ListChecks } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import StatCard from './StatCard'
import Badge, { priorityTone } from '@/components/common/Badge'
import Spinner from '@/components/common/Spinner'
import * as analytics from '@/services/analytics.service'
import { formatDate, isOverdue, timeAgo } from '@/utils/format'

const STATUS_COLORS = ['#94a3b8', '#6366f1', '#f59e0b', '#22c55e']
const tooltipStyle = { backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: '0.75rem', color: 'var(--text)', fontSize: '12px' }

export default function EmployeeDashboard() {
  const { data, isLoading } = useQuery({ queryKey: ['analytics', 'me'], queryFn: analytics.myAnalytics })
  if (isLoading) return <Spinner />

  const d = data?.data || {}
  const assignedList = d.myAssignedTasks || []
  const deadlines = d.upcomingDeadlines || []
  const notifications = d.recentNotifications || []
  const statusData = d.tasksByStatus || []

  return (
    <div className="space-y-6">
      {/* 4 Core KPI cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard index={0} label="My Assigned Tasks" value={d.assigned} icon={ListChecks} subtitle={`${d.completionRate || 0}% completion rate`} />
        <StatCard index={1} label="Completed Tasks" value={d.completed} icon={CheckCircle2} tone="text-green-600" iconBg="bg-green-100 text-green-700" />
        <StatCard index={2} label="Pending Tasks" value={d.pending} icon={Clock} iconBg="bg-yellow-100 text-yellow-800" subtitle={`${d.inProgress || 0} in progress`} />
        <StatCard index={3} label="Overdue Tasks" value={d.overdue} icon={AlertTriangle} tone="text-red-600" iconBg="bg-red-100 text-red-700" />
      </div>

      {/* Row 1: My Assigned Tasks + My Tasks by Status Chart */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">My Active Tasks</h3>
              <p className="text-xs text-slate-500">Tasks assigned to you across projects</p>
            </div>
            <Link to="/tasks" className="text-xs font-medium text-brand-600 hover:underline">View all</Link>
          </div>

          <div className="space-y-2.5">
            {assignedList.slice(0, 6).map((t) => {
              const late = isOverdue(t.dueDate, t.status)
              return (
                <div key={t._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm transition hover:bg-slate-50">
                  <div className="min-w-0">
                    <Link to={`/projects/${t.projectId?._id}`} className="flex items-center gap-2 truncate font-medium hover:text-brand-600">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                        {t.projectId?.key || 'TSK'}-{t.number}
                      </span>
                      <span className="truncate">{t.title}</span>
                      <ExternalLink size={12} className="shrink-0 text-slate-400" />
                    </Link>
                    <div className="mt-1 text-xs text-slate-500">
                      Project: {t.projectId?.name || '-'} · Status: <span className="capitalize">{t.status.replace('_', ' ')}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={priorityTone[t.priority]}>{t.priority}</Badge>
                    {t.dueDate && (
                      <span className={`text-xs ${late ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                        {formatDate(t.dueDate)}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
            {assignedList.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-400">You have no pending tasks assigned right now.</p>
            )}
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h3 className="font-semibold">My Tasks by Status</h3>
          <p className="mb-3 text-xs text-slate-500">Progress across Kanban columns</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Tasks" radius={[8, 8, 0, 0]}>
                  {statusData.map((_, i) => (
                    <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Upcoming Deadlines + Recent Notifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold"><Calendar size={17} className="text-brand-600" /> Upcoming Deadlines</h3>
          </div>
          <div className="space-y-2.5">
            {deadlines.map((t) => {
              const late = isOverdue(t.dueDate, t.status)
              return (
                <div key={t._id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                  <div className="min-w-0">
                    <Link to={`/projects/${t.projectId?._id}`} className="truncate font-medium hover:text-brand-600">
                      {t.title}
                    </Link>
                    <div className="text-xs text-slate-500">{t.projectId?.name}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={late ? 'red' : 'blue'}>{late ? 'Overdue' : formatDate(t.dueDate)}</Badge>
                  </div>
                </div>
              )
            })}
            {deadlines.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-400">No upcoming deadlines scheduled.</p>
            )}
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold"><Bell size={17} className="text-brand-600" /> Recent Notifications</h3>
            <Link to="/notifications" className="text-xs font-medium text-brand-600 hover:underline">All notifications</Link>
          </div>
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div key={n._id} className={`rounded-xl border p-3 text-sm ${n.isRead ? 'border-slate-200 bg-white' : 'border-brand-200 bg-brand-50/40'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{n.title}</span>
                  <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                </div>
                {n.body && <p className="mt-0.5 text-xs text-slate-500">{n.body}</p>}
              </div>
            ))}
            {notifications.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-400">No recent notifications.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
