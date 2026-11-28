import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import Select from '@/components/common/Select'
import { useAuth } from '@/hooks/useAuth'
import * as companyService from '@/services/company.service'
import * as projectService from '@/services/project.service'
import { PROJECT_STATUSES, ROLES } from '@/utils/constants'
import { apiError } from '@/utils/format'

const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')

export default function ProjectFormModal({ open, onClose, project }) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const isAdmin = user.role === ROLES.COMPANY_ADMIN

  const [form, setForm] = useState({
    name: project?.name || '',
    key: project?.key || '',
    description: project?.description || '',
    managerId: project?.managerId?._id || project?.managerId || user._id,
    departmentId: project?.departmentId?._id || project?.departmentId || '',
    startDate: toDateInput(project?.startDate),
    deadline: toDateInput(project?.deadline),
    budgetAmount: project?.budget?.amount ?? '',
    budgetCurrency: project?.budget?.currency || 'USD',
    status: project?.status || 'planning',
  })

  const departments = useQuery({ queryKey: ['departments'], queryFn: companyService.listDepartments })
  const employees = useQuery({
    queryKey: ['employees', 'managers'],
    queryFn: () => companyService.listEmployees({ limit: 100, isActive: 'true' }),
  })

  const managers = (employees.data?.data || []).filter((u) => [ROLES.COMPANY_ADMIN, ROLES.PROJECT_MANAGER].includes(u.role))
  const depts = departments.data?.data || []

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        description: form.description || undefined,
        departmentId: form.departmentId || (project ? null : undefined),
        startDate: form.startDate || (project ? null : undefined),
        deadline: form.deadline || (project ? null : undefined),
        status: form.status,
        budget: form.budgetAmount !== '' ? { amount: Number(form.budgetAmount), currency: form.budgetCurrency } : undefined,
      }
      if (!project) {
        if (form.key) payload.key = form.key.toUpperCase()
        if (isAdmin && form.managerId) payload.managerId = form.managerId
        return projectService.createProject(payload)
      }
      const res = await projectService.updateProject(project._id, payload)
      const currentMgr = project.managerId?._id || project.managerId
      if (isAdmin && form.managerId && String(form.managerId) !== String(currentMgr)) {
        await projectService.assignManager(project._id, form.managerId)
      }
      return res
    },
    onSuccess: () => {
      toast.success(project ? 'Project updated' : 'Project created')
      qc.invalidateQueries({ queryKey: ['projects'] })
      if (project) qc.invalidateQueries({ queryKey: ['project', project._id] })
      onClose()
    },
    onError: (e) => toast.error(apiError(e)),
  })

  return (
    <Modal open={open} onClose={onClose} title={project ? 'Edit project' : 'Create new project'} maxWidth="max-w-xl">
      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input label="Project name" required minLength={2} placeholder="e.g. E-Commerce Platform"
              value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <Input label="Key (optional)" placeholder="ECOM" maxLength={8} disabled={!!project}
            value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value.toUpperCase() })} />
        </div>

        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-slate-700">Description</span>
          <textarea rows={3} placeholder="Goals, scope and deliverables..."
            className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          {isAdmin && (
            <Select label="Project manager" value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })}>
              {managers.map((m) => <option key={m._id} value={m._id}>{m.name} ({m.role.replace('_', ' ')})</option>)}
            </Select>
          )}
          <Select label="Department" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
            <option value="">All / None</option>
            {depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
          </Select>
          <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Start date" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          <Input label="Deadline" type="date" min={form.startDate || undefined} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input label="Budget (optional)" type="number" min="0" step="100" placeholder="25000"
              value={form.budgetAmount} onChange={(e) => setForm({ ...form, budgetAmount: e.target.value })} />
          </div>
          <Select label="Currency" value={form.budgetCurrency} onChange={(e) => setForm({ ...form, budgetCurrency: e.target.value })}>
            {['USD', 'INR', 'EUR', 'GBP'].map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{project ? 'Save changes' : 'Create project'}</Button>
        </div>
      </form>
    </Modal>
  )
}
