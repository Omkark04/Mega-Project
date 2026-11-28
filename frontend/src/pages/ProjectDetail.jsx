import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, Calendar, DollarSign, FolderKanban, Info, ListChecks, MessageSquare, Pencil, Plus, Search, Sparkles, Trash2, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Badge, { priorityTone, statusTone } from '@/components/common/Badge'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import PageHeader from '@/components/common/PageHeader'
import Select from '@/components/common/Select'
import Spinner from '@/components/common/Spinner'
import Tabs from '@/components/common/Tabs'
import ProjectFormModal from '@/components/projects/ProjectFormModal'
import ProjectMembersTab from '@/components/projects/ProjectMembersTab'
import { AiProjectSummaryCard, AiTaskGeneratorModal } from '@/components/projects/AiProjectTools'
import ChatWindow from '@/components/chat/ChatWindow'
import KanbanBoard from '@/components/tasks/KanbanBoard'
import TaskDetailDrawer from '@/components/tasks/TaskDetailDrawer'
import TaskFormModal from '@/components/tasks/TaskFormModal'
import { useAuth } from '@/hooks/useAuth'
import { useDebounce } from '@/hooks/useDebounce'
import { useSocket, useSocketEvent } from '@/hooks/useSocket'
import * as projectService from '@/services/project.service'
import * as taskService from '@/services/task.service'
import { describeActivity } from '@/utils/activity'
import { PRIORITIES, ROLES, TASK_COLUMNS } from '@/utils/constants'
import { apiError, formatDate, isOverdue, timeAgo } from '@/utils/format'

export default function ProjectDetail() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user } = useAuth()
  const { socket } = useSocket()

  const [tab, setTab] = useState('board')
  const [search, setSearch] = useState('')
  const [priority, setPriority] = useState('')
  const [assignee, setAssignee] = useState('')
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [createStatus, setCreateStatus] = useState(null) // null | 'todo' | ...
  const [openAiGenerator, setOpenAiGenerator] = useState(false)
  const [activeTaskId, setActiveTaskId] = useState(null)
  const [editingProject, setEditingProject] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const q = useDebounce(search)

  const projectQ = useQuery({ queryKey: ['project', projectId], queryFn: () => projectService.getProject(projectId) })
  const filterParams = {
    q: q || undefined,
    priority: priority || undefined,
    assignee: assignee || undefined,
    overdue: onlyOverdue ? 'true' : undefined,
  }
  const tasksQ = useQuery({ queryKey: ['tasks', projectId, filterParams], queryFn: () => taskService.listTasks(projectId, filterParams) })
  const activityQ = useQuery({
    queryKey: ['project-activity', projectId],
    queryFn: () => projectService.getProjectActivity(projectId),
    enabled: tab === 'activity',
  })

  // Join project socket room for live Kanban sync
  useEffect(() => {
    if (!socket || !projectId) return undefined
    socket.emit('project:join', { projectId })
    return () => { socket.emit('project:leave', { projectId }) }
  }, [socket, projectId])

  const refreshBoard = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['tasks', projectId] })
    qc.invalidateQueries({ queryKey: ['project', projectId] })
  }, [qc, projectId])

  useSocketEvent('task:created', refreshBoard)
  useSocketEvent('task:updated', refreshBoard)
  useSocketEvent('task:moved', refreshBoard)
  useSocketEvent('task:deleted', refreshBoard)
  useSocketEvent('project:updated', refreshBoard)
  useSocketEvent('member:added', refreshBoard)
  useSocketEvent('member:removed', refreshBoard)

  const removeProject = useMutation({
    mutationFn: () => projectService.deleteProject(projectId),
    onSuccess: () => { toast.success('Project archived'); qc.invalidateQueries({ queryKey: ['projects'] }); navigate('/projects') },
    onError: (e) => toast.error(apiError(e)),
  })

  const onMove = async ({ taskId, status, beforeId, afterId }) => {
    const key = ['tasks', projectId, filterParams]
    const previous = qc.getQueryData(key)
    qc.setQueryData(key, (old) =>
      old && ({ ...old, data: old.data.map((t) => (t._id === taskId ? { ...t, status } : t)) }))
    try {
      await taskService.moveTask(taskId, { status, beforeId, afterId })
      qc.invalidateQueries({ queryKey: ['project', projectId] })
    } catch (err) {
      qc.setQueryData(key, previous)
      toast.error(apiError(err, 'Could not move task'))
    }
  }

  if (projectQ.isLoading) return <Spinner />
  const p = projectQ.data?.data
  if (!p) return <EmptyState title="Project not found" />

  const isManager = user.role === ROLES.COMPANY_ADMIN || String(p.managerId?._id || p.managerId) === String(user._id)
  const tasks = tasksQ.data?.data || []
  const counts = p.taskCounts || {}

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">{p.key}</span>
            <span>{p.name}</span>
            <Badge tone={statusTone[p.status]}>{p.status?.replace('_', ' ')}</Badge>
          </span>
        }
        subtitle={p.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isManager && (
              <>
                <Button onClick={() => setCreateStatus('todo')}><Plus size={16} /> New task</Button>
                <Button variant="secondary" onClick={() => setOpenAiGenerator(true)}><Sparkles size={15} className="text-brand-600" /> AI Tasks</Button>
                <Button variant="secondary" onClick={() => setEditingProject(true)}><Pencil size={15} /> Edit</Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 size={16} className="text-red-600" /></Button>
              </>
            )}
          </div>
        }
      />

      {/* Project summary strip */}
      <div className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div>
          <div className="text-xs text-slate-500">Overall progress</div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-lg font-bold text-brand-600">{p.progress || 0}%</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div className="brand-gradient h-full transition-all duration-500" style={{ width: `${p.progress || 0}%` }} />
            </div>
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Project Manager</div>
          <div className="mt-1 flex items-center gap-2 text-sm font-medium">
            {p.manager ? <><Avatar name={p.manager.name} src={p.manager.profileImage?.url} size={22} /> {p.manager.name}</> : 'Unassigned'}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Timeline</div>
          <div className="mt-1 flex items-center gap-1.5 text-sm font-medium">
            <Calendar size={14} className="text-slate-400" />
            <span>{formatDate(p.startDate)} → {formatDate(p.deadline)}</span>
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Tasks</div>
          <div className="mt-1 flex items-center gap-2 text-sm">
            <span className="font-semibold">{counts.completed || 0}/{counts.total || 0} done</span>
            {counts.overdue > 0 && <Badge tone="red">{counts.overdue} overdue</Badge>}
          </div>
        </div>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'board', label: 'Kanban Board', icon: FolderKanban },
          { id: 'list', label: `List (${tasks.length})`, icon: ListChecks },
          { id: 'members', label: `Team (${p.members?.length || 0})`, icon: Users },
          { id: 'chat', label: 'Project Chat', icon: MessageSquare },
          { id: 'overview', label: 'Overview', icon: Info },
          { id: 'activity', label: 'Activity', icon: Activity },
        ]}
      />

      {(tab === 'board' || tab === 'list') && (
        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          <Input icon={Search} placeholder="Filter tasks..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">All priorities</option>
            {PRIORITIES.map((pr) => <option key={pr} value={pr}>{pr}</option>)}
          </Select>
          <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">All assignees</option>
            {(p.members || []).map((m) => <option key={m.userId} value={m.userId}>{m.user?.name}</option>)}
          </Select>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <input type="checkbox" checked={onlyOverdue} onChange={(e) => setOnlyOverdue(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600" />
            <span>Only overdue</span>
          </label>
        </div>
      )}

      {tab === 'board' && (
        tasksQ.isLoading ? <Spinner /> : (
          <KanbanBoard
            tasks={tasks}
            projectKey={p.key}
            onMove={onMove}
            onOpenTask={(t) => setActiveTaskId(t._id)}
            onQuickAdd={(status) => setCreateStatus(status)}
            canCreate={isManager}
          />
        )
      )}

      {tab === 'list' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Key</th><th className="px-4 py-3">Title</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Priority</th><th className="px-4 py-3">Assignees</th><th className="px-4 py-3">Due</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tasks.map((t) => (
                <tr key={t._id} onClick={() => setActiveTaskId(t._id)} className="cursor-pointer transition hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-500">{p.key}-{t.number}</td>
                  <td className="px-4 py-3 font-medium">{t.title}</td>
                  <td className="px-4 py-3 capitalize">{t.status.replace('_', ' ')}</td>
                  <td className="px-4 py-3"><Badge tone={priorityTone[t.priority]}>{t.priority}</Badge></td>
                  <td className="px-4 py-3">
                    <div className="flex -space-x-1.5">
                      {(t.assignees || []).map((a) => <Avatar key={a._id} name={a.name} src={a.profileImage?.url} size={22} />)}
                    </div>
                  </td>
                  <td className={`px-4 py-3 ${isOverdue(t.dueDate, t.status) ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                    {formatDate(t.dueDate)}
                  </td>
                </tr>
              ))}
              {tasks.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No tasks match the current filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'members' && <ProjectMembersTab project={p} canManage={isManager} />}

      {tab === 'chat' && (
        <div className="h-[calc(100vh-18rem)] min-h-[28rem] overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ChatWindow conversationId={p.conversationId} />
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-4">
          {isManager && <AiProjectSummaryCard projectId={p._id} />}
          <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 md:col-span-2">
            <h3 className="font-semibold">About this project</h3>
            <p className="whitespace-pre-wrap text-sm text-slate-600">{p.description || 'No description provided.'}</p>
            <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-4">
              {TASK_COLUMNS.map((c) => {
                const count = tasks.filter((t) => t.status === c.id).length
                return (
                  <div key={c.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">{c.title}</div>
                    <div className="mt-1 text-2xl font-bold">{count}</div>
                  </div>
                )
              })}
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
            <h3 className="font-semibold">Project metadata</h3>
            <div className="flex justify-between border-b border-slate-100 pb-2"><span className="text-slate-500">Department</span><span>{p.departmentId?.name || '-'}</span></div>
            <div className="flex justify-between border-b border-slate-100 pb-2"><span className="text-slate-500">Start date</span><span>{formatDate(p.startDate)}</span></div>
            <div className="flex justify-between border-b border-slate-100 pb-2"><span className="text-slate-500">Deadline</span><span>{formatDate(p.deadline)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Budget</span><span className="inline-flex items-center gap-1"><DollarSign size={14} />{p.budget?.amount ? `${p.budget.amount.toLocaleString()} ${p.budget.currency}` : '-'}</span></div>
          </div>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <ol className="relative space-y-2 border-l border-slate-200 pl-6">
          {(activityQ.data?.data || []).map((a) => (
            <li key={a._id} className="relative py-1.5">
              <span className="absolute -left-[29px] top-3 h-2.5 w-2.5 rounded-full border-2 border-brand-500 bg-white" />
              <div className="flex items-center gap-3">
                <Avatar name={a.actorId?.name || '?'} src={a.actorId?.profileImage?.url} size={26} />
                <div>
                  <div className="text-sm">{describeActivity(a)}</div>
                  <div className="text-xs text-slate-400">{timeAgo(a.createdAt)}</div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {createStatus && (
        <TaskFormModal open onClose={() => setCreateStatus(null)} project={p} initialStatus={createStatus} />
      )}

      {openAiGenerator && (
        <AiTaskGeneratorModal open onClose={() => setOpenAiGenerator(false)} project={p} />
      )}

      {editingProject && (
        <ProjectFormModal open onClose={() => setEditingProject(false)} project={p} />
      )}

      <TaskDetailDrawer
        taskId={activeTaskId}
        project={p}
        canManage={isManager}
        onClose={() => setActiveTaskId(null)}
      />

      <ConfirmDialog
        open={confirmDelete} onClose={() => setConfirmDelete(false)} danger confirmLabel="Archive project" loading={removeProject.isPending}
        title="Archive project?" message={`"${p.name}" and its tasks will be archived.`}
        onConfirm={() => removeProject.mutate()}
      />
    </>
  )
}
