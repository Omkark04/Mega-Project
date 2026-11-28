import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Search, Trash2, UserPlus, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Badge from '@/components/common/Badge'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import Select from '@/components/common/Select'
import { SkeletonRows } from '@/components/common/Skeleton'
import { InviteModal } from './InvitationsTab'
import { useAuth } from '@/hooks/useAuth'
import { useDebounce } from '@/hooks/useDebounce'
import { usePermission } from '@/hooks/usePermission'
import * as companyService from '@/services/company.service'
import { ASSIGNABLE_ROLES } from '@/utils/activity'
import { ROLE_LABELS } from '@/utils/constants'
import { apiError } from '@/utils/format'

const LIMIT = 10
const roleTone = { company_admin: 'red', project_manager: 'blue', employee: 'gray' }

export default function EmployeesTab() {
  const qc = useQueryClient()
  const { user: me, company } = useAuth()
  const can = usePermission()
  const canManage = can('employee:manage')

  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [openAdd, setOpenAdd] = useState(false)
  const [removing, setRemoving] = useState(null)
  const q = useDebounce(search)

  const params = { page, limit: LIMIT, q: q || undefined, role: role || undefined, departmentId: departmentId || undefined, isActive: status || undefined }
  const employees = useQuery({ queryKey: ['employees', params], queryFn: () => companyService.listEmployees(params), placeholderData: keepPreviousData })
  const departments = useQuery({ queryKey: ['departments'], queryFn: companyService.listDepartments })

  const invalidate = () => { qc.invalidateQueries({ queryKey: ['employees'] }); qc.invalidateQueries({ queryKey: ['departments'] }) }
  const update = useMutation({
    mutationFn: ({ id, ...body }) => companyService.updateEmployee(id, body),
    onSuccess: () => { toast.success('Employee updated'); invalidate() },
    onError: (e) => toast.error(apiError(e)),
  })
  const remove = useMutation({
    mutationFn: (id) => companyService.removeEmployee(id),
    onSuccess: () => { toast.success('Employee removed'); setRemoving(null); invalidate() },
    onError: (e) => toast.error(apiError(e)),
  })

  const rows = employees.data?.data || []
  const total = employees.data?.meta?.total || 0
  const pages = Math.max(1, Math.ceil(total / LIMIT))
  const depts = departments.data?.data || []
  const reset = (fn) => (e) => { fn(e.target.value); setPage(1) }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input icon={Search} placeholder="Search name, email, title" value={search} onChange={reset(setSearch)} />
          <Select value={role} onChange={reset(setRole)}>
            <option value="">All roles</option>
            {ASSIGNABLE_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
          <Select value={departmentId} onChange={reset(setDepartmentId)}>
            <option value="">All departments</option>
            {depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
          </Select>
          {canManage && (
            <Select value={status} onChange={reset(setStatus)}>
              <option value="">Any status</option>
              <option value="true">Active</option>
              <option value="false">Deactivated</option>
            </Select>
          )}
        </div>
        {canManage && (
          <Button onClick={() => setOpenAdd(true)}>
            <UserPlus size={16} /> Add Employee
          </Button>
        )}
      </div>

      {employees.isLoading ? <SkeletonRows /> : rows.length === 0 ? (
        <EmptyState icon={Users} title="No employees found" description="Try different filters or invite people to your workspace." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Employee</th><th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Department</th><th className="px-4 py-3">Status</th>
                {canManage && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((u, i) => {
                const isSelf = u._id === me._id
                const isOwner = company?.ownerId === u._id
                const locked = isSelf || isOwner
                return (
                  <tr key={u._id} className="animate-fade-in-up transition-colors hover:bg-slate-50" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} src={u.profileImage?.url} />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{u.name} {isSelf && <span className="text-xs text-slate-400">(you)</span>}</div>
                          <div className="truncate text-xs text-slate-500">{u.email}{u.jobTitle ? ` - ${u.jobTitle}` : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {canManage && !locked ? (
                        <Select aria-label="Role" className="!py-1.5" value={u.role} onChange={(e) => update.mutate({ id: u._id, role: e.target.value })}>
                          {ASSIGNABLE_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </Select>
                      ) : <Badge tone={roleTone[u.role]}>{isOwner ? 'Owner' : ROLE_LABELS[u.role]}</Badge>}
                    </td>
                    <td className="px-4 py-3">
                      {canManage ? (
                        <Select aria-label="Department" className="!py-1.5" value={u.departmentId?._id || ''} onChange={(e) => update.mutate({ id: u._id, departmentId: e.target.value })}>
                          <option value="">None</option>
                          {depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                        </Select>
                      ) : <span className="text-slate-600">{u.departmentId?.name || '-'}</span>}
                    </td>
                    <td className="px-4 py-3">
                      {canManage && !locked ? (
                        <button onClick={() => update.mutate({ id: u._id, isActive: !u.isActive })} title="Toggle status"
                          className={`relative h-6 w-11 rounded-full transition-colors ${u.isActive ? 'bg-green-500' : 'bg-slate-300'}`}>
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${u.isActive ? 'left-[22px]' : 'left-0.5'}`} />
                        </button>
                      ) : <Badge tone={u.isActive ? 'green' : 'gray'}>{u.isActive ? 'Active' : 'Deactivated'}</Badge>}
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-right">
                        {!locked && (
                          <button onClick={() => setRemoving(u)} title="Remove" className="rounded-lg p-2 text-slate-400 transition hover:bg-red-100 hover:text-red-600 active:scale-90">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > LIMIT && (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>{total} employees</span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} /> Prev</Button>
            <span>Page {page} of {pages}</span>
            <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight size={14} /></Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!removing} onClose={() => setRemoving(null)} danger confirmLabel="Remove employee" loading={remove.isPending}
        title="Remove employee?" onConfirm={() => remove.mutate(removing._id)}
        message={`${removing?.name || 'This employee'} will lose access immediately and be unassigned from tasks and projects. Their past messages and comments stay.`}
      />

      {openAdd && <InviteModal open onClose={() => setOpenAdd(false)} departments={depts} />}
    </div>
  )
}
