import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Crown, Trash2, UserPlus, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Badge from '@/components/common/Badge'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import Select from '@/components/common/Select'
import * as companyService from '@/services/company.service'
import * as projectService from '@/services/project.service'
import { ROLE_LABELS } from '@/utils/constants'
import { apiError, formatDate } from '@/utils/format'

export default function ProjectMembersTab({ project, canManage }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [form, setForm] = useState({ userId: '', projectRole: '' })

  const members = project.members || []
  const memberIds = new Set(members.map((m) => String(m.userId)))
  const managerId = String(project.managerId?._id || project.managerId || '')

  const employees = useQuery({
    queryKey: ['employees', 'active-directory'],
    queryFn: () => companyService.listEmployees({ limit: 100, isActive: 'true' }),
    enabled: canManage && open,
  })
  const available = (employees.data?.data || []).filter((u) => !memberIds.has(String(u._id)))

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['project', project._id] })
    qc.invalidateQueries({ queryKey: ['projects'] })
  }

  const add = useMutation({
    mutationFn: () => projectService.addMember(project._id, { userId: form.userId, projectRole: form.projectRole || undefined }),
    onSuccess: () => { toast.success('Member added'); setOpen(false); setForm({ userId: '', projectRole: '' }); invalidate() },
    onError: (e) => toast.error(apiError(e)),
  })

  const remove = useMutation({
    mutationFn: (userId) => projectService.removeMember(project._id, userId),
    onSuccess: () => { toast.success('Member removed'); setRemoving(null); invalidate() },
    onError: (e) => toast.error(apiError(e)),
  })

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button onClick={() => setOpen(true)}><UserPlus size={16} /> Add team member</Button>
        </div>
      )}

      {members.length === 0 ? (
        <EmptyState icon={Users} title="No team members yet" description="Add developers, designers and QA members to collaborate on this project." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m, i) => {
            const u = m.user || {}
            const isMgr = String(m.userId) === managerId
            return (
              <div key={m._id || m.userId} style={{ animationDelay: `${Math.min(i, 9) * 40}ms` }}
                className="flex animate-fade-in-up items-center justify-between rounded-xl border border-slate-200 bg-white p-4 transition hover:shadow-md">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={u.name} src={u.profileImage?.url} size={40} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate font-medium">
                      <span className="truncate">{u.name}</span>
                      {isMgr && <Crown size={14} className="shrink-0 text-amber-500" title="Project Manager" />}
                    </div>
                    <div className="truncate text-xs text-slate-500">{m.projectRole || u.jobTitle || ROLE_LABELS[u.role]}</div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <Badge tone={isMgr ? 'blue' : 'gray'}>{isMgr ? 'Manager' : ROLE_LABELS[u.role] || 'Member'}</Badge>
                      <span>Joined {formatDate(m.joinedAt)}</span>
                    </div>
                  </div>
                </div>
                {canManage && !isMgr && (
                  <button onClick={() => setRemoving(m)} title="Remove from project"
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-red-100 hover:text-red-600">
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add member to project">
        <form onSubmit={(e) => { e.preventDefault(); add.mutate() }} className="space-y-4">
          <Select label="Employee" required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
            <option value="">Select employee...</option>
            {available.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.jobTitle || ROLE_LABELS[u.role]})</option>)}
          </Select>
          <Input label="Project role / specialty" placeholder="e.g. Frontend Developer, UI/UX Designer"
            value={form.projectRole} onChange={(e) => setForm({ ...form, projectRole: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!form.userId} loading={add.isPending}>Add member</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!removing} onClose={() => setRemoving(null)} danger confirmLabel="Remove member" loading={remove.isPending}
        title="Remove from project?" onConfirm={() => remove.mutate(removing.userId)}
        message={`${removing?.user?.name || 'This member'} will be unassigned from tasks in this project and removed from the project room.`}
      />
    </div>
  )
}
