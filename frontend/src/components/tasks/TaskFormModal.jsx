import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import Select from '@/components/common/Select'
import * as aiService from '@/services/ai.service'
import * as taskService from '@/services/task.service'
import { PRIORITIES, TASK_COLUMNS } from '@/utils/constants'
import { apiError } from '@/utils/format'

export default function TaskFormModal({ open, onClose, project, initialStatus = 'todo' }) {
  const qc = useQueryClient()
  const members = project?.members || []

  const [form, setForm] = useState({
    title: '',
    description: '',
    status: initialStatus,
    priority: 'medium',
    dueDate: '',
    estimateHours: '',
    labelsText: '',
    assignees: [],
  })

  const toggleAssignee = (uid) =>
    setForm((f) => ({
      ...f,
      assignees: f.assignees.includes(uid) ? f.assignees.filter((x) => x !== uid) : [...f.assignees, uid],
    }))

  const aiDescribe = useMutation({
    mutationFn: () => aiService.generateTaskDescription({ title: form.title, projectId: project._id }),
    onSuccess: (res) => {
      const d = res.data || {}
      const sections = [
        d.description,
        d.requirements?.length ? `\nRequirements:\n- ${d.requirements.join('\n- ')}` : '',
        d.acceptanceCriteria?.length ? `\nAcceptance Criteria:\n- ${d.acceptanceCriteria.join('\n- ')}` : '',
        d.estimatedComplexity ? `\nEstimated Complexity: ${d.estimatedComplexity}` : '',
      ].filter(Boolean).join('\n')
      setForm((f) => ({
        ...f,
        description: sections,
        estimateHours: f.estimateHours === '' && d.estimateHours ? String(d.estimateHours) : f.estimateHours,
      }))
      toast.success('AI generated task description & acceptance criteria')
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const create = useMutation({
    mutationFn: () =>
      taskService.createTask(project._id, {
        title: form.title,
        description: form.description || undefined,
        status: form.status,
        priority: form.priority,
        dueDate: form.dueDate || undefined,
        estimateHours: form.estimateHours !== '' ? Number(form.estimateHours) : undefined,
        labels: form.labelsText.split(',').map((s) => s.trim()).filter(Boolean),
        assignees: form.assignees,
      }),
    onSuccess: () => {
      toast.success('Task created')
      qc.invalidateQueries({ queryKey: ['tasks', project._id] })
      qc.invalidateQueries({ queryKey: ['project', project._id] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      onClose()
    },
    onError: (e) => toast.error(apiError(e)),
  })

  return (
    <Modal open={open} onClose={onClose} title="Create task" maxWidth="max-w-xl">
      <form onSubmit={(e) => { e.preventDefault(); create.mutate() }} className="space-y-4">
        <Input label="Task title" required minLength={2} placeholder="e.g. Build Login UI & Validation"
          value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />

        <label className="block text-sm">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-medium text-slate-700">Description</span>
            <button
              type="button"
              disabled={form.title.trim().length < 2 || aiDescribe.isPending}
              onClick={() => aiDescribe.mutate()}
              className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 transition hover:bg-brand-100 disabled:opacity-50"
            >
              <Sparkles size={12} /> {aiDescribe.isPending ? 'Generating...' : 'AI Generate Description'}
            </button>
          </div>
          <textarea rows={4} placeholder="Requirements, acceptance criteria, notes..."
            className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Column / Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            {TASK_COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </Select>
          <Select label="Priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
          <Input label="Due date" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          <Input label="Estimate (hours)" type="number" min="0" step="0.5" placeholder="8"
            value={form.estimateHours} onChange={(e) => setForm({ ...form, estimateHours: e.target.value })} />
        </div>

        <Input label="Labels (comma separated)" placeholder="frontend, auth, urgent"
          value={form.labelsText} onChange={(e) => setForm({ ...form, labelsText: e.target.value })} />

        {members.length > 0 && (
          <div>
            <div className="mb-1.5 text-sm font-medium text-slate-700">Assign to team members</div>
            <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
              {members.map((m) => {
                const uid = String(m.userId)
                const selected = form.assignees.includes(uid)
                return (
                  <button
                    type="button"
                    key={uid}
                    onClick={() => toggleAssignee(uid)}
                    className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      selected ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Avatar name={m.user?.name} src={m.user?.profileImage?.url} size={18} />
                    <span>{m.user?.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={create.isPending}>Create task</Button>
        </div>
      </form>
    </Modal>
  )
}
