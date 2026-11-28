import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Pencil, Plus, Trash2, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import Button from '@/components/common/Button'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import Select from '@/components/common/Select'
import { SkeletonRows } from '@/components/common/Skeleton'
import { usePermission } from '@/hooks/usePermission'
import * as companyService from '@/services/company.service'
import { apiError } from '@/utils/format'

function DepartmentForm({ open, onClose, department, employees }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({ name: department?.name || '', description: department?.description || '', headId: department?.headId || '' })
  const save = useMutation({
    mutationFn: () => (department
      ? companyService.updateDepartment(department._id, { name: form.name, description: form.description, headId: form.headId || null })
      : companyService.createDepartment({ name: form.name, description: form.description || undefined, headId: form.headId || undefined })),
    onSuccess: () => { toast.success(department ? 'Department updated' : 'Department created'); qc.invalidateQueries({ queryKey: ['departments'] }); onClose() },
    onError: (e) => toast.error(apiError(e)),
  })
  return (
    <Modal open={open} onClose={onClose} title={department ? 'Edit department' : 'New department'}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-4">
        <Input label="Name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Select label="Department head" value={form.headId} onChange={(e) => setForm({ ...form, headId: e.target.value })}>
          <option value="">No head</option>
          {employees.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
        </Select>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>Save</Button>
        </div>
      </form>
    </Modal>
  )
}

export default function DepartmentsTab() {
  const qc = useQueryClient()
  const can = usePermission()
  const canManage = can('department:manage')
  const [editing, setEditing] = useState(null) // null | 'new' | department
  const [deleting, setDeleting] = useState(null)
  const [reassignTo, setReassignTo] = useState('')

  const departments = useQuery({ queryKey: ['departments'], queryFn: companyService.listDepartments })
  const employees = useQuery({ queryKey: ['employees', 'all-active'], queryFn: () => companyService.listEmployees({ limit: 100, isActive: 'true' }), enabled: canManage })

  const remove = useMutation({
    mutationFn: () => companyService.deleteDepartment(deleting._id, { reassignTo: reassignTo || undefined }),
    onSuccess: () => { toast.success('Department deleted'); setDeleting(null); setReassignTo(''); qc.invalidateQueries({ queryKey: ['departments'] }); qc.invalidateQueries({ queryKey: ['employees'] }) },
    onError: (e) => toast.error(apiError(e)),
  })

  const list = departments.data?.data || []
  const others = list.filter((d) => d._id !== deleting?._id)

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end"><Button onClick={() => setEditing('new')}><Plus size={16} /> New department</Button></div>
      )}

      {departments.isLoading ? <SkeletonRows rows={3} /> : list.length === 0 ? (
        <EmptyState icon={Building2} title="No departments yet" description="Group employees into departments like Engineering, Design or HR."
          action={canManage && <Button onClick={() => setEditing('new')}>Create department</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((d, i) => (
            <div key={d._id} style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
              className="group animate-fade-in-up rounded-xl border border-slate-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand-600/5">
              <div className="flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600 transition-transform group-hover:scale-110"><Building2 size={20} /></div>
                {canManage && (
                  <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button onClick={() => setEditing(d)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Edit"><Pencil size={15} /></button>
                    <button onClick={() => setDeleting(d)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-100 hover:text-red-600" title="Delete"><Trash2 size={15} /></button>
                  </div>
                )}
              </div>
              <h3 className="mt-3 font-semibold">{d.name}</h3>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">{d.description || 'No description'}</p>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1"><Users size={14} /> {d.employeeCount} member{d.employeeCount === 1 ? '' : 's'}</span>
                <span>{d.head ? `Head: ${d.head.name}` : 'No head'}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <DepartmentForm key={editing === 'new' ? 'new' : editing._id} open onClose={() => setEditing(null)}
          department={editing === 'new' ? null : editing} employees={employees.data?.data || []} />
      )}

      <ConfirmDialog
        open={!!deleting} onClose={() => { setDeleting(null); setReassignTo('') }} danger confirmLabel="Delete department" loading={remove.isPending}
        title="Delete department?" onConfirm={() => remove.mutate()}
        message={deleting?.employeeCount ? `${deleting.employeeCount} employee(s) belong to "${deleting.name}". Choose where to move them.` : `"${deleting?.name}" will be deleted.`}
      >
        {deleting?.employeeCount > 0 && (
          <div className="mt-4">
            <Select label="Move employees to" value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
              <option value="">Select department</option>
              {others.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
            </Select>
          </div>
        )}
      </ConfirmDialog>
    </div>
  )
}
