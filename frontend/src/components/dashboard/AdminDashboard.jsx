import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Building2, CheckCircle2, Clock, FolderKanban, TrendingUp, Users } from 'lucide-react'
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
import Avatar from '@/components/common/Avatar'
import Badge from '@/components/common/Badge'
import Spinner from '@/components/common/Spinner'
import * as analytics from '@/services/analytics.service'

const STATUS_COLORS = ['#94a3b8', '#6366f1', '#f59e0b', '#22c55e', '#64748b']
const PRIORITY_COLORS = { low: '#94a3b8', medium: '#6366f1', high: '#f97316', urgent: '#ef4444' }

const tooltipStyle = {
  backgroundColor: 'var(--surface)',
  borderColor: 'var(--border)',
  borderRadius: '0.75rem',
  color: 'var(--text)',
  fontSize: '12px',
}

export default function AdminDashboard() {
  const overviewQ = useQuery({ queryKey: ['analytics', 'overview'], queryFn: analytics.companyOverview })
  const byStatusQ = useQuery({ queryKey: ['analytics', 'projects-by-status'], queryFn: analytics.projectsByStatus })
  const byPriorityQ = useQuery({ queryKey: ['analytics', 'tasks-by-priority'], queryFn: analytics.tasksByPriority })
  const productivityQ = useQuery({ queryKey: ['analytics', 'employee-productivity'], queryFn: () => analytics.employeeProductivity({ limit: 8 }) })
  const monthlyQ = useQuery({ queryKey: ['analytics', 'monthly-completion'], queryFn: () => analytics.monthlyCompletion({ months: 6 }) })
  const deptQ = useQuery({ queryKey: ['analytics', 'department-performance'], queryFn: analytics.departmentPerformance })

  if (overviewQ.isLoading) return <Spinner />
  const o = overviewQ.data?.data || {}
  const statusData = byStatusQ.data?.data || []
  const priorityData = byPriorityQ.data?.data || []
  const productivityData = productivityQ.data?.data || []
  const monthlyData = monthlyQ.data?.data || []
  const deptData = deptQ.data?.data || []

  return (
    <div className="space-y-6">
      {/* 5 Core KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard index={0} label="Total Employees" value={o.totalEmployees} icon={Users} subtitle="Active team members" />
        <StatCard index={1} label="Active Projects" value={o.activeProjects} icon={FolderKanban} iconBg="bg-blue-100 text-blue-700" subtitle="In progress right now" />
        <StatCard index={2} label="Completed Projects" value={o.completedProjects} icon={CheckCircle2} tone="text-green-600" iconBg="bg-green-100 text-green-700" subtitle={`${o.completionRate || 0}% task completion`} />
        <StatCard index={3} label="Pending Tasks" value={o.pendingTasks} icon={Clock} iconBg="bg-yellow-100 text-yellow-800" subtitle={`${o.completedTasks || 0} completed`} />
        <StatCard index={4} label="Overdue Tasks" value={o.overdueTasks} icon={AlertTriangle} tone="text-red-600" iconBg="bg-red-100 text-red-700" subtitle="Requires attention" />
      </div>

      {/* Row 1: Projects by Status + Tasks by Priority */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Projects by Status</h3>
              <p className="text-xs text-slate-500">Distribution of projects across lifecycle stages</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusData} dataKey="count" nameKey="label" innerRadius={52} outerRadius={85} paddingAngle={3} label>
                  {statusData.map((_, i) => (
                    <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px', textTransform: 'capitalize' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3">
            <h3 className="font-semibold">Tasks by Priority</h3>
            <p className="text-xs text-slate-500">Breakdown of tasks by urgency level</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Tasks" radius={[8, 8, 0, 0]}>
                  {priorityData.map((entry) => (
                    <Cell key={entry.priority} fill={PRIORITY_COLORS[entry.priority] || '#6366f1'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Monthly Project & Task Completion + Department Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Monthly Project & Task Completion</h3>
              <p className="text-xs text-slate-500">6-month delivery velocity trend</p>
            </div>
            <TrendingUp size={18} className="text-brand-600" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData}>
                <defs>
                  <linearGradient id="tasksGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="projGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area type="monotone" dataKey="tasksCompleted" name="Tasks Completed" stroke="#6366f1" strokeWidth={2} fill="url(#tasksGrad)" />
                <Area type="monotone" dataKey="projectsCompleted" name="Projects Completed" stroke="#22c55e" strokeWidth={2} fill="url(#projGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Department Performance</h3>
              <p className="text-xs text-slate-500">Completed vs pending & overdue tasks per department</p>
            </div>
            <Building2 size={18} className="text-brand-600" />
          </div>
          <div className="h-64">
            {deptData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Create departments and assign tasks to see department metrics.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="department" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#22c55e" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="pending" name="Pending" stackId="a" fill="#6366f1" />
                  <Bar dataKey="overdue" name="Overdue" fill="#ef4444" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: Employee Productivity Chart + Leaderboard Table */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <div className="mb-3">
            <h3 className="font-semibold">Employee Productivity</h3>
            <p className="text-xs text-slate-500">Tasks completed vs in progress across top contributors</p>
          </div>
          <div className="h-72">
            {productivityData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Assign tasks to employees to track productivity.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productivityData} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="completed" name="Completed" fill="#22c55e" radius={[0, 6, 6, 0]} />
                  <Bar dataKey="pending" name="Pending" fill="#6366f1" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h3 className="font-semibold">Team Leaderboard</h3>
          <p className="mb-3 text-xs text-slate-500">Completion rate by team member</p>
          <div className="space-y-3">
            {productivityData.slice(0, 6).map((emp) => (
              <div key={emp.userId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-2.5 text-sm">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={emp.name} src={emp.profileImage?.url} size={32} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{emp.name}</div>
                    <div className="truncate text-xs text-slate-500">{emp.department || emp.jobTitle || 'Team Member'}</div>
                  </div>
                </div>
                <div className="text-right">
                  <Badge tone={emp.completionRate >= 70 ? 'green' : emp.completionRate >= 40 ? 'blue' : 'yellow'}>
                    {emp.completionRate}%
                  </Badge>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {emp.completed}/{emp.assigned} done
                  </div>
                </div>
              </div>
            ))}
            {productivityData.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-400">No assigned tasks yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
