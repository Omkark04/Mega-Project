import { Link } from 'react-router-dom'
import { Calendar, CheckCircle2, Clock } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Badge, { statusTone } from '@/components/common/Badge'
import { formatDate, isOverdue } from '@/utils/format'

export default function ProjectCard({ project, index = 0 }) {
  const counts = project.taskCounts || {}
  const overdue = isOverdue(project.deadline, project.status)
  const members = project.members || []

  return (
    <Link
      to={`/projects/${project._id}`}
      style={{ animationDelay: `${Math.min(index, 9) * 45}ms` }}
      className="group flex animate-fade-in-up flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-all duration-200 hover:-translate-y-1 hover:border-brand-400/50 hover:shadow-xl hover:shadow-brand-600/5"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-block rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-brand-700">
              {project.key || 'PRJ'}
            </span>
            <h3 className="mt-1.5 truncate text-base font-semibold transition-colors group-hover:text-brand-600">
              {project.name}
            </h3>
          </div>
          <Badge tone={statusTone[project.status]}>{project.status?.replace('_', ' ')}</Badge>
        </div>

        <p className="mt-2 line-clamp-2 min-h-10 text-sm text-slate-500">
          {project.description || 'No description provided.'}
        </p>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">Progress</span>
            <span className="font-semibold text-brand-600">{project.progress || 0}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="brand-gradient h-full rounded-full transition-all duration-500"
              style={{ width: `${project.progress || 0}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 size={14} className="text-green-600" />
            {counts.completed || 0}/{counts.total || 0} tasks
          </span>
          {project.deadline ? (
            <span className={`inline-flex items-center gap-1 ${overdue ? 'font-medium text-red-600' : ''}`}>
              {overdue ? <Clock size={13} /> : <Calendar size={13} />}
              {formatDate(project.deadline)}
            </span>
          ) : (
            <span>No deadline</span>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            {project.manager && (
              <>
                <Avatar name={project.manager.name} src={project.manager.profileImage?.url} size={22} />
                <span className="truncate font-medium">{project.manager.name}</span>
              </>
            )}
          </div>
          {members.length > 0 && (
            <div className="flex -space-x-2">
              {members.slice(0, 4).map((m) => (
                <div key={m._id} title={`${m.name} (${m.projectRole || 'Member'})`} className="rounded-full ring-2 ring-white">
                  <Avatar name={m.name} src={m.profileImage?.url} size={24} />
                </div>
              ))}
              {members.length > 4 && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700 ring-2 ring-white">
                  +{members.length - 4}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  )
}
