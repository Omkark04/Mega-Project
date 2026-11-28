import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Plus, Sparkles, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import Badge, { priorityTone } from '@/components/common/Badge'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import Select from '@/components/common/Select'
import * as aiService from '@/services/ai.service'
import * as taskService from '@/services/task.service'
import { PRIORITIES } from '@/utils/constants'
import { apiError } from '@/utils/format'

export function AiTaskGeneratorModal({ open, onClose, project }) {
  const qc = useQueryClient()
  const [prompt, setPrompt] = useState('')
  const [draftTasks, setDraftTasks] = useState([])
  const [source, setSource] = useState(null)

  const generate = useMutation({
    mutationFn: () => aiService.generateTasks({ projectId: project._id, prompt }),
    onSuccess: (res) => {
      setDraftTasks(res.data?.tasks || [])
      setSource(res.data?.source || 'ai')
      toast.success(`Generated ${res.data?.tasks?.length || 0} draft tasks for review`)
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const bulkSave = useMutation({
    mutationFn: () => taskService.bulkCreateTasks(project._id, draftTasks),
    onSuccess: (res) => {
      toast.success(`Created ${res.data?.length || draftTasks.length} tasks on the board`)
      qc.invalidateQueries({ queryKey: ['tasks', project._id] })
      qc.invalidateQueries({ queryKey: ['project', project._id] })
      qc.invalidateQueries({ queryKey: ['projects'] })
      onClose()
    },
    onError: (e) => toast.error(apiError(e)),
  })

  const updateRow = (idx, patch) =>
    setDraftTasks((list) => list.map((t, i) => (i === idx ? { ...t, ...patch } : t)))

  const removeRow = (idx) =>
    setDraftTasks((list) => list.filter((_, i) => i !== idx))

  return (
    <Modal open={open} onClose={onClose} title="AI Task Generator" maxWidth="max-w-2xl">
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Describe what you want to build
          </label>
          <div className="flex gap-2">
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='e.g. "Create an e-commerce website with authentication and payment gateway"'
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
            />
            <Button
              onClick={() => generate.mutate()}
              disabled={prompt.trim().length < 5}
              loading={generate.isPending}
            >
              <Sparkles size={15} /> Generate
            </Button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            AI generates a structured draft below. Review, edit or remove items before adding them to your Kanban board.
          </p>
        </div>

        {draftTasks.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{draftTasks.length} proposed tasks ({source === 'gemini' ? 'Google Gemini' : 'Smart Engineering Template'})</span>
              <button
                type="button"
                onClick={() =>
                  setDraftTasks((d) => [...d, { title: 'New task', description: '', priority: 'medium', estimateHours: 4 }])
                }
                className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
              >
                <Plus size={13} /> Add row
              </button>
            </div>

            <div className="max-h-80 space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 p-3">
              {draftTasks.map((t, idx) => (
                <div key={idx} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400">#{idx + 1}</span>
                    <div className="flex-1">
                      <Input
                        value={t.title}
                        onChange={(e) => updateRow(idx, { title: e.target.value })}
                        className="!py-1.5"
                      />
                    </div>
                    <Select
                      value={t.priority}
                      onChange={(e) => updateRow(idx, { priority: e.target.value })}
                      className="!py-1.5 w-28"
                    >
                      {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                    </Select>
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-100 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <input
                    value={t.description || ''}
                    onChange={(e) => updateRow(idx, { description: e.target.value })}
                    placeholder="Task description..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 outline-none focus:border-brand-500"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
              <Button onClick={() => bulkSave.mutate()} loading={bulkSave.isPending}>
                <CheckCircle2 size={16} /> Confirm & Create {draftTasks.length} Tasks
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

export function AiProjectSummaryCard({ projectId }) {
  const [summary, setSummary] = useState(null)
  const analyze = useMutation({
    mutationFn: () => aiService.projectSummary(projectId),
    onSuccess: (res) => setSummary(res.data),
    onError: (e) => toast.error(apiError(e)),
  })

  return (
    <div className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50/70 to-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm">
            <Sparkles size={17} />
          </div>
          <div>
            <h3 className="font-semibold">AI Project Executive Summary</h3>
            <p className="text-xs text-slate-500">Analyze task completion, overdue bottlenecks and risk recommendations</p>
          </div>
        </div>
        <Button size="sm" onClick={() => analyze.mutate()} loading={analyze.isPending}>
          <Sparkles size={14} /> {summary ? 'Refresh AI Analysis' : 'Generate AI Summary'}
        </Button>
      </div>

      {summary && (
        <div className="mt-4 animate-fade-in-up space-y-4 border-t border-brand-100 pt-4 text-sm">
          <p className="font-medium text-slate-800">{summary.executiveSummary}</p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-xs text-slate-500">Overall Progress</div>
              <div className="mt-0.5 text-xl font-bold text-brand-600">{summary.overallProgress}%</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-xs text-slate-500">Completed</div>
              <div className="mt-0.5 text-xl font-bold text-green-600">{summary.completedTasks} Tasks</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-xs text-slate-500">Pending</div>
              <div className="mt-0.5 text-xl font-bold">{summary.pendingTasks} Tasks</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-xs text-slate-500">Overdue</div>
              <div className="mt-0.5 text-xl font-bold text-red-600">{summary.overdueTasks} Tasks</div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-amber-200 bg-yellow-100/60 p-3.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-yellow-800">
                <AlertTriangle size={14} /> Potential Risks
              </div>
              <ul className="list-disc space-y-1 pl-4 text-xs text-yellow-900">
                {(summary.potentialRisks || []).map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>

            <div className="rounded-xl border border-green-200 bg-green-100/50 p-3.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-green-800">
                <CheckCircle2 size={14} /> Recommendations
              </div>
              <ul className="list-disc space-y-1 pl-4 text-xs text-green-900">
                {(summary.recommendations || []).map((rec, i) => <li key={i}>{rec}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
