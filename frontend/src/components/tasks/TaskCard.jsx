import { Calendar, CheckSquare, MessageSquare, Paperclip } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Badge, { priorityTone } from '@/components/common/Badge'
import { formatDate, isOverdue } from '@/utils/format'

export default function TaskCard({ task, projectKey, onClick }) {
  const overdue = isOverdue(task.dueDate, task.status)
  const check = task.checklistCount || { total: 0, done: 0 }
  const assignees = task.assignees || []
  const keyLabel = (projectKey || task.projectId?.key) && task.number ? `${projectKey || task.projectId?.key}-${task.number}` : null

  return (
    <div
      onClick={() => onClick?.(task)}
      className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-brand-400/60 hover:shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {keyLabel && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">{keyLabel}</span>}
          <Badge tone={priorityTone[task.priority]}>{task.priority}</Badge>
        </div>
        {task.dueDate && (
          <span className={`inline-flex items-center gap-1 text-xs ${overdue ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
            <Calendar size={12} /> {formatDate(task.dueDate)}
          </span>
        )}
      </div>

      <div className="mt-2 text-sm font-medium leading-snug text-slate-900 transition-colors group-hover:text-brand-600">
        {task.title}
      </div>

      {task.labels?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.slice(0, 3).map((l) => (
            <span key={l} className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-medium text-brand-700">{l}</span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          {check.total > 0 && (
            <span className={`inline-flex items-center gap-1 ${check.done === check.total ? 'font-medium text-green-600' : ''}`}>
              <CheckSquare size={13} /> {check.done}/{check.total}
            </span>
          )}
          {task.commentCount > 0 && (
            <span className="inline-flex items-center gap-1"><MessageSquare size={13} /> {task.commentCount}</span>
          )}
          {task.attachmentCount > 0 && (
            <span className="inline-flex items-center gap-1"><Paperclip size={13} /> {task.attachmentCount}</span>
          )}
        </div>

        <div className="flex -space-x-1.5">
          {assignees.slice(0, 3).map((a) => (
            <div key={a._id} title={a.name} className="rounded-full ring-2 ring-white">
              <Avatar name={a.name} src={a.profileImage?.url} size={22} />
            </div>
          ))}
          {assignees.length > 3 && (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold ring-2 ring-white">
              +{assignees.length - 3}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
