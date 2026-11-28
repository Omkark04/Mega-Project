import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, ListChecks, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import Badge, { priorityTone } from '@/components/common/Badge'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import PageHeader from '@/components/common/PageHeader'
import Select from '@/components/common/Select'
import { SkeletonRows } from '@/components/common/Skeleton'
import TaskDetailDrawer from '@/components/tasks/TaskDetailDrawer'
import { useDebounce } from '@/hooks/useDebounce'
import * as taskService from '@/services/task.service'
import { PRIORITIES, TASK_COLUMNS } from '@/utils/constants'
import { apiError, formatDate, isOverdue } from '@/utils/format'

export default function Tasks() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [activeTask, setActiveTask] = useState(null)
  const q = useDebounce(search)

  const params = {
    q: q || undefined,
    status: status || undefined,
    priority: priority || undefined,
    overdue: onlyOverdue ? 'true' : undefined,
  }
  const { data, isLoading } = useQuery({ queryKey: ['tasks', 'mine', params], queryFn: () => taskService.myTasks(params) })
  const tasks = data?.data || []

  const quickStatus = useMutation({
    mutationFn: ({ id, nextStatus }) => taskService.updateTask(id, { status: nextStatus }),
    onSuccess: () => {
      toast.success('Status updated')
      qc.invalidateQueries({ queryKey: ['tasks', 'mine'] })
    },
    onError: (e) => toast.error(apiError(e)),
  })

  return (
    <>
      <PageHeader title="My Tasks" subtitle="All tasks assigned to you across active projects" />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Input icon={Search} placeholder="Search my tasks..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {TASK_COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </Select>
        <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <input type="checkbox" checked={onlyOverdue} onChange={(e) => setOnlyOverdue(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600" />
          <span>Overdue only</span>
        </label>
      </div>

      {isLoading ? (
        <SkeletonRows rows={4} />
      ) : tasks.length === 0 ? (
        <EmptyState icon={ListChecks} title="No assigned tasks" description="Tasks assigned to you in any project will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Due date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tasks.map((t, i) => {
                const overdue = isOverdue(t.dueDate, t.status)
                return (
                  <tr key={t._id} style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}
                    className="animate-fade-in-up transition hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button onClick={() => setActiveTask(t)} className="text-left font-medium hover:text-brand-600">
                        <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                          {t.projectId?.key || 'TSK'}-{t.number}
                        </span>
                        {t.title}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      {t.projectId?._id ? (
                        <Link to={`/projects/${t.projectId._id}`} className="inline-flex items-center gap-1 text-slate-600 hover:text-brand-600">
                          {t.projectId.name} <ExternalLink size={13} />
                        </Link>
                      ) : '-'}
                    </td>
                    <td className="px-4 py-3"><Badge tone={priorityTone[t.priority]}>{t.priority}</Badge></td>
                    <td className="px-4 py-3">
                      <Select className="!py-1.5" value={t.status} onChange={(e) => quickStatus.mutate({ id: t._id, nextStatus: e.target.value })}>
                        {TASK_COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                      </Select>
                    </td>
                    <td className={`px-4 py-3 ${overdue ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                      {formatDate(t.dueDate)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <TaskDetailDrawer
        taskId={activeTask?._id}
        project={activeTask?.projectId}
        canManage={false}
        onClose={() => setActiveTask(null)}
      />
    </>
  )
}
